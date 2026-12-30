use axum::{
    Router,
    body::{Body, to_bytes},
    extract::{Request, State},
    http::{HeaderMap, Method, StatusCode, Uri, header},
    response::Response,
};
use serde_json::{Value, json};
use std::{
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
const MAX_RESPONSE: usize = 16 * 1024 * 1024;
const MAX_VISUAL: usize = 7 * 1024 * 1024;
const PAIR_PAGE: &str = r##"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#0e1713"><title>DIYexpress · Pair browser</title><style>body{background:#0e1713;color:#f4f6ed;font:16px system-ui;min-height:95vh;display:grid;place-items:center;margin:0;padding:16px;box-sizing:border-box}main{width:min(100%,370px);background:#19231f;border:1px solid #425247;border-radius:16px;padding:24px;box-sizing:border-box}h1{font-size:26px;margin:0;color:#d2ff76}label,input,button{display:block;width:100%;box-sizing:border-box}input,button{font:inherit;margin-top:10px;padding:14px;border-radius:9px;border:1px solid #425247}input{background:#101414;color:white}button{background:#d2ff76;color:#101414;font-weight:700}p{line-height:1.5;color:#b4c4b9}#status{color:#ffc08a}</style></head><body><main><h1>DIYexpress</h1><p>Connect this browser to your private DIYexpress host. Enter the pairing code displayed on the host computer.</p><form id="pair"><label for="code">Pairing code</label><input id="code" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required><button>Connect</button></form><p id="status" role="status"></p></main><script>document.getElementById('pair').onsubmit=async e=>{e.preventDefault();const s=document.getElementById('status');s.textContent='Connecting…';try{const r=await fetch('/pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:document.getElementById('code').value.trim()})});if(!r.ok)throw Error();location.replace('/')}catch{s.textContent='Could not connect. Check your code or wait before retrying.'}}</script></body></html>"##;
#[derive(Clone)]
pub struct Config {
    port: u16,
    upstream: u16,
    origin: String,
    host: String,
    secure: bool,
    pair: String,
    cookie: String,
    csrf: String,
    upstream_token: String,
}
fn hex(s: &str, n: usize) -> bool {
    s.len() == n && s.bytes().all(|x| x.is_ascii_hexdigit())
}
pub fn valid_origin(origin: &str, port: u16) -> bool {
    if origin == format!("http://127.0.0.1:{port}") {
        return true;
    }
    let Ok(uri) = origin.parse::<Uri>() else {
        return false;
    };
    let Some(a) = uri.authority() else {
        return false;
    };
    uri.scheme_str() == Some("https")
        && !a.as_str().contains('@')
        && a.host().len() > 0
        && uri.path() == "/"
        && uri.query().is_none()
        && !origin.ends_with('/')
        && !origin.contains('#')
}
impl Config {
    pub fn new(
        port: u16,
        upstream: u16,
        origin: &str,
        pair: &str,
        cookie: &str,
        csrf: &str,
        upstream_token: &str,
    ) -> Result<Self, &'static str> {
        if port == 0
            || upstream == 0
            || port == upstream
            || !valid_origin(origin, port)
            || !hex(pair, 32)
            || !hex(cookie, 64)
            || !hex(csrf, 64)
            || !hex(upstream_token, 64)
        {
            return Err("Invalid origin, loopback port or pairing configuration.");
        }
        let uri = origin.parse::<Uri>().map_err(|_| "Invalid origin")?;
        let host = uri
            .authority()
            .ok_or("Missing origin authority")?
            .as_str()
            .to_string();
        Ok(Self {
            port,
            upstream,
            origin: origin.into(),
            host,
            secure: origin.starts_with("https://"),
            pair: pair.into(),
            cookie: cookie.into(),
            csrf: csrf.into(),
            upstream_token: upstream_token.into(),
        })
    }
    fn cookie_name(&self) -> &str {
        if self.secure {
            "__Host-diyexpress"
        } else {
            "diyexpress-local"
        }
    }
    fn cookie_header(&self, value: &str, expire: bool) -> String {
        format!(
            "{}={}; Path=/; HttpOnly; SameSite=Strict{}{}",
            self.cookie_name(),
            value,
            if self.secure { "; Secure" } else { "" },
            if expire { "; Max-Age=0" } else { "" }
        )
    }
    fn header_ok(&self, headers: &HeaderMap, post: bool) -> bool {
        let host = headers.get(header::HOST).and_then(|v| v.to_str().ok());
        if !host.is_some_and(|h| h.eq_ignore_ascii_case(&self.host)) {
            return false;
        }
        if headers.get("sec-fetch-site").and_then(|v| v.to_str().ok()) == Some("cross-site") {
            return false;
        }
        let origin = headers.get(header::ORIGIN).and_then(|v| v.to_str().ok());
        if post {
            origin == Some(self.origin.as_str())
        } else {
            origin.is_none() || origin == Some(self.origin.as_str())
        }
    }
}
fn same(a: &str, b: &str) -> bool {
    a.len() == b.len()
        && a.bytes()
            .zip(b.bytes())
            .fold(0u8, |acc, (x, y)| acc | (x ^ y))
            == 0
}
fn signed_in(c: &Config, h: &HeaderMap) -> bool {
    let mut matches = h
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|s| s.trim().split_once('='))
        .filter(|(k, _)| *k == c.cookie_name());
    matches.next().is_some_and(|(_, v)| same(v, &c.cookie)) && matches.next().is_none()
}
const STATIC_PUBLIC: &[&str] = &[
    "/manifest.webmanifest",
    "/sw.js",
    "/mobile-assets/icon-192.png",
    "/mobile-assets/icon-512.png",
    "/mobile-assets/offline.html",
];
pub fn allowed_route(method: &Method, route: &str) -> bool {
    if method == Method::GET || method == Method::HEAD {
        matches!(
            route,
            "/" | "/Dashboard.html"
                | "/api/session"
                | "/api/status"
                | "/api/catalog"
                | "/api/state"
                | "/api/visual-status"
                | "/docs/projects.txt"
                | "/docs/circuits.txt"
                | "/README.md"
                | "/docs/supplier-research.md"
                | "/docs/circuit2dsp-integration.md"
                | "/docs/references/catalog-3.3.md"
                | "/docs/references/SOURCES.md"
                | "/docs/mcp.md"
        ) || STATIC_PUBLIC.contains(&route)
    } else if method == Method::POST {
        matches!(
            route,
            "/api/state" | "/api/command" | "/api/variant" | "/api/visual" | "/gateway/logout"
        )
    } else {
        false
    }
}
pub fn allowed_command(body: &[u8]) -> bool {
    serde_json::from_slice::<Value>(body)
        .ok()
        .and_then(|v| v.get("action").and_then(Value::as_str).map(str::to_owned))
        .is_some_and(|a| {
            matches!(
                a.as_str(),
                "start" | "pause" | "resume" | "retry" | "refresh" | "cancel"
            )
        })
}
struct AppState {
    c: Config,
    client: reqwest::Client,
    attempts: Mutex<(Instant, u8)>,
}
fn response(status: StatusCode, content_type: &str, body: Body) -> Response {
    Response::builder().status(status).header(header::CONTENT_TYPE,content_type).header(header::CACHE_CONTROL,"no-store").header("x-content-type-options","nosniff").header("referrer-policy","no-referrer").header("x-frame-options","DENY").header("content-security-policy","default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'").body(body).unwrap()
}
fn simple(s: StatusCode, msg: &str) -> Response {
    response(
        s,
        "application/json; charset=utf-8",
        Body::from(json!({"error":msg}).to_string()),
    )
}
async fn handle(State(st): State<Arc<AppState>>, req: Request) -> Response {
    let c = &st.c;
    let method = req.method().clone();
    let route = req.uri().path().to_string();
    let post = method == Method::POST;
    if req.uri().query().is_some() || !c.header_ok(req.headers(), post) {
        return simple(StatusCode::FORBIDDEN, "Request rejected.");
    }
    if route == "/pair" && method == Method::GET {
        return response(
            StatusCode::OK,
            "text/html; charset=utf-8",
            Body::from(PAIR_PAGE),
        );
    }
    if route == "/pair" && post {
        if req
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|x| x.to_str().ok())
            != Some("application/json")
        {
            return simple(StatusCode::BAD_REQUEST, "Invalid request.");
        }
        let Ok(body) = to_bytes(req.into_body(), 512).await else {
            return simple(StatusCode::BAD_REQUEST, "Invalid request.");
        };
        {
            let mut attempts = st.attempts.lock().unwrap();
            if attempts.0.elapsed() >= Duration::from_secs(60) {
                *attempts = (Instant::now(), 0)
            }
            if attempts.1 >= 5 {
                return simple(
                    StatusCode::TOO_MANY_REQUESTS,
                    "Wait before retrying pairing.",
                );
            }
            attempts.1 += 1;
        }
        let ok = serde_json::from_slice::<Value>(&body)
            .ok()
            .and_then(|v| v.get("code").and_then(Value::as_str).map(str::to_owned))
            .is_some_and(|v| same(&v.to_ascii_lowercase(), &c.pair));
        if !ok {
            return simple(StatusCode::UNAUTHORIZED, "Invalid pairing code.");
        }
        let mut res = response(
            StatusCode::OK,
            "application/json",
            Body::from("{\"ok\":true}"),
        );
        res.headers_mut().insert(
            header::SET_COOKIE,
            c.cookie_header(&c.cookie, false).parse().unwrap(),
        );
        return res;
    }
    if !allowed_route(&method, &route) {
        return simple(StatusCode::NOT_FOUND, "Route not available.");
    }
    let public = STATIC_PUBLIC.contains(&route.as_str()) && !post;
    if !public && !signed_in(c, req.headers()) {
        if method == Method::GET && matches!(route.as_str(), "/" | "/Dashboard.html") {
            return response(
                StatusCode::OK,
                "text/html; charset=utf-8",
                Body::from(PAIR_PAGE),
            );
        }
        return simple(StatusCode::UNAUTHORIZED, "Pair this browser first.");
    }
    if route == "/api/session" && method == Method::GET {
        return response(
            StatusCode::OK,
            "application/json",
            Body::from(json!({"token":c.csrf,"remote":true}).to_string()),
        );
    }
    if post {
        let auth = req
            .headers()
            .get("x-diyexpress-session")
            .and_then(|v| v.to_str().ok());
        if !auth.is_some_and(|v| same(v, &c.csrf))
            || req
                .headers()
                .get(header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                != Some("application/json")
        {
            return simple(StatusCode::FORBIDDEN, "Invalid session.");
        }
        if route == "/gateway/logout" {
            let mut res = response(
                StatusCode::OK,
                "application/json",
                Body::from("{\"ok\":true}"),
            );
            res.headers_mut().insert(
                header::SET_COOKIE,
                c.cookie_header("", true).parse().unwrap(),
            );
            return res;
        }
    }
    let mut builder = st.client.request(
        method.clone(),
        format!("http://127.0.0.1:{}{}", c.upstream, route),
    );
    if post {
        let limit = match route.as_str() {
            "/api/visual" => MAX_VISUAL,
            "/api/state" => 500_000,
            _ => 16_000,
        };
        let Ok(bytes) = to_bytes(req.into_body(), limit).await else {
            return simple(
                StatusCode::PAYLOAD_TOO_LARGE,
                "Request exceeds the local limit.",
            );
        };
        if route == "/api/command" && !allowed_command(&bytes) {
            return simple(StatusCode::FORBIDDEN, "Command unavailable remotely.");
        }
        builder = builder
            .header(header::ORIGIN, format!("http://127.0.0.1:{}", c.upstream))
            .header("x-diyexpress-session", &c.upstream_token)
            .header(header::CONTENT_TYPE, "application/json")
            .body(bytes);
    }
    let Ok(up) = builder.send().await else {
        return simple(StatusCode::BAD_GATEWAY, "DIYexpress host unavailable.");
    };
    if up.content_length().is_some_and(|n| n > MAX_RESPONSE as u64) {
        return simple(StatusCode::BAD_GATEWAY, "Response exceeds limit.");
    }
    let status = up.status();
    let ct = up
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("application/octet-stream")
        .to_string();
    let csp = up.headers().get("content-security-policy").cloned();
    let Ok(data) = up.bytes().await else {
        return simple(StatusCode::BAD_GATEWAY, "Host response unavailable.");
    };
    if data.len() > MAX_RESPONSE {
        return simple(StatusCode::BAD_GATEWAY, "Response exceeds limit.");
    }
    let mut res = response(status, &ct, Body::from(data));
    if let Some(policy) = csp {
        res.headers_mut().insert("content-security-policy", policy);
    }
    res
}
pub fn router(c: Config) -> Result<Router, reqwest::Error> {
    let client = reqwest::Client::builder()
        .no_proxy()
        .pool_max_idle_per_host(2)
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(80))
        .build()?;
    let state = Arc::new(AppState {
        c,
        client,
        attempts: Mutex::new((Instant::now(), 0)),
    });
    Ok(Router::new().fallback(handle).with_state(state))
}
pub async fn serve(c: Config) -> Result<(), Box<dyn std::error::Error>> {
    let listener = tokio::net::TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, c.port)).await?;
    println!(
        "DIYexpress mobile gateway ready on loopback port {}",
        c.port
    );
    axum::serve(listener, router(c)?)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())
}
