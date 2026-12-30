use diyexpress_mobile::{Config, serve};
fn env(name: &str) -> Result<String, Box<dyn std::error::Error>> {
    std::env::var(name).map_err(|_| format!("Missing host configuration: {name}").into())
}
#[tokio::main(flavor = "multi_thread", worker_threads = 2)]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port = env("DIY_MOBILE_PORT")?.parse()?;
    let upstream = env("DIY_MOBILE_UPSTREAM_PORT")?.parse()?;
    let cfg = Config::new(
        port,
        upstream,
        &env("DIY_MOBILE_ORIGIN")?,
        &env("DIY_MOBILE_PAIR")?,
        &env("DIY_MOBILE_COOKIE")?,
        &env("DIY_MOBILE_CSRF")?,
        &env("DIY_MOBILE_UPSTREAM_TOKEN")?,
    )?;
    serve(cfg).await
}
