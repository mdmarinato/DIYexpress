# Mobile and private browser access

DIYexpress supports the existing desktop workflow and an optional lightweight Rust gateway for a mobile browser/PWA. The same responsive dashboard works over a trusted HTTPS connection; the collector, browser automation and optional local models remain on the host.

![Connected mobile dashboard in a 390-pixel Chromium viewport](screens/mobile-remote.png)

## Local preview (no network exposure)

1. Use a Windows package containing `mobile-gateway/bin/diyexpress-mobile.exe`, or build locally with `cargo build --release --locked --manifest-path mobile-gateway/Cargo.toml`.
2. Close the ordinary desktop launcher before starting a separate mobile host using the same data.
3. Open **start mobile access.cmd** (or `node src/mobile-host.cjs`). Leave the HTTPS origin blank for a loopback-only preview.
4. Open the printed URL and enter the pairing code shown on the host. Do not share this code or a screenshot containing it. The host stays running until Ctrl+C.

## Connect iOS or Android privately

An actual phone must reach a **trusted HTTPS origin**. The gateway deliberately binds only to 127.0.0.1; it never opens a public port or enables a tunnel automatically. Use a private HTTPS reverse proxy that preserves the requested Host and Origin, and configure its exact origin in the launcher. For example, if you already use Tailscale on the host and phone, [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) can provide a private HTTPS route to port 8787; run the documented Serve command yourself and use the HTTPS URL it provides rather than Funnel. You may also use a private HTTPS proxy on your own server or VM.

Run `node src/mobile-host.cjs --origin https://your-private-host.example` (or paste the actual HTTPS origin into the Windows launcher). Visit that URL from the authorized phone browser, pair, and open the dashboard. Safari's Add to Home Screen and Chromium's install option can use the web app manifest where the browser supports it. Normal browser access is available without installation. The [installability requirements](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) require a secure origin.

The host needs Node.js and Google Chrome in an interactive session; the optional Rust gateway is not the marketplace browser. When AliExpress requires operator verification, complete it manually in managed Chrome on the host and then resume from the mobile interface. Do not bypass a marketplace block. A hosted computer can run the same components with authorized graphical access; hosting, privacy networks and domain costs depend on the services chosen.

## Security and performance

- Separate random pairing, cookie and CSRF tokens; host and origin checks, bounded pairing attempts, a narrow API route/method allowlist, and an explicit prohibition on remote host shutdown. Secure HttpOnly host-only cookies in the HTTPS configuration. No upstream Node session token is sent to the browser. No arbitrary remote URLs, file paths or network binding are accepted.
- Mobile status polling slows while idle/backgrounded; catalog data is fetched when its revision changes, not on every progress poll. A transient mobile network interruption reconnects to status only; the app never automatically resubmits a search or other mutation.
- The service worker caches only a generic offline screen, public manifest and icons; personal quote, login, API and dynamic Dashboard responses are not cached by the worker. Existing browser-local inventory/preferences can remain in browser storage, and observed listing photos may load from the marketplace CDN.
- This is a personal workspace, not a multi-user collaboration service. Use one active editing device at a time; the host remains the authoritative local collector and inventory writer. Stop the mobile host to revoke its short-lived session credentials.

## Verify

Run Rust unit tests with `cargo test --locked --manifest-path mobile-gateway/Cargo.toml`, then the Node tests with `DIYEXPRESS_MOBILE_TEST_BIN` set to the compiled binary and `CHROME_PATH` to a Chromium executable. A trusted HTTPS reverse proxy and an actual iOS/Android device still require a real end-to-end test; browser compatibility checks do not imply App Store distribution or marketplace availability. The local build validated Chromium mobile viewport and installed public service-worker assets; Firefox/WebKit engine checks are included in CI because the local cloud environment could not launch Firefox or supply WebKit host dependencies. Camera capture on actual mobile devices is not verified. The existing PNG/JPEG file picker is available.

[Dependency notices](../mobile-gateway/THIRD_PARTY_NOTICES.txt) · [Install](install.md)
