use axum::http::Method;
use diyexpress_mobile::{Config, allowed_command, allowed_route, valid_origin};

#[test]
fn origin_requires_https_or_exact_loopback() {
    assert!(valid_origin("http://127.0.0.1:8787", 8787));
    assert!(valid_origin("https://diy.example.test", 8787));
    assert!(!valid_origin("http://192.168.1.3:8787", 8787));
    assert!(!valid_origin("https://evil.test/path", 8787));
    assert!(!valid_origin("https://user@example.test", 8787));
}

#[test]
fn gateway_has_small_explicit_route_and_action_surface() {
    assert!(allowed_route(&Method::GET, "/api/status"));
    assert!(allowed_route(&Method::GET, "/api/diagnostics"));
    assert!(!allowed_route(&Method::POST, "/api/diagnostics"));
    assert!(allowed_route(&Method::POST, "/api/variant"));
    assert!(!allowed_route(&Method::GET, "/src/app-state.json"));
    assert!(!allowed_route(&Method::GET, "/api/status?extra=1"));
    assert!(!allowed_route(&Method::PUT, "/api/state"));
    assert!(allowed_command(
        br#"{"action":"start","terms":["10k resistor"]}"#
    ));
    assert!(!allowed_command(br#"{"action":"exit"}"#));
    assert!(!allowed_command(br#"{"action":"arbitrary"}"#));
}

#[test]
fn config_rejects_unsafe_origin_and_weak_secrets() {
    let valid = Config::new(
        8787,
        57821,
        "https://diy.example.test",
        "0123456789abcdef0123456789abcdef",
        &"a".repeat(64),
        &"b".repeat(64),
        &"c".repeat(64),
    );
    assert!(valid.is_ok());
    assert!(
        Config::new(
            8787,
            57821,
            "http://10.0.0.1:8787",
            "0123456789abcdef0123456789abcdef",
            &"a".repeat(64),
            &"b".repeat(64),
            &"c".repeat(64)
        )
        .is_err()
    );
    assert!(
        Config::new(
            8787,
            57821,
            "http://127.0.0.1:8787",
            "1234",
            &"a".repeat(64),
            &"b".repeat(64),
            &"c".repeat(64)
        )
        .is_err()
    );
}
