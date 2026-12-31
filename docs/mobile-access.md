# Mobile and private browser access

DIYexpress uses one host for the desktop dashboard and the lightweight Rust mobile/PWA gateway. Both browsers use the same collector, search progress and local state. The optional local models and marketplace browser remain on the host.

![Connected mobile dashboard in a 390-pixel Chromium viewport](screens/mobile-remote.png)

## Local preview (no network exposure)

1. Open **start DIYexpress.cmd** normally. There is no mandatory setup prompt. On Windows the desktop dashboard opens automatically at `http://127.0.0.1:8786/`.
2. The same CMD starts the included Rust gateway on loopback port 8787 and prints its URL and a fresh pairing code when ready.
3. If you want a local paired-browser preview, open that second URL in a browser and enter the pairing code. Do not share the code or a screenshot containing it. You do not need to pair the ordinary desktop dashboard.

On the first normal start after an in-place upgrade, DIYexpress removes the old **start mobile access.cmd** only if it matches the original 3.8 or 3.9 shortcut byte for byte. Modified scripts, linked files, saved state and optional tools are left in place. Do not start another CMD while one is already running. The exclusive desktop port prevents competing launchers from writing the same state. If the gateway is missing or temporarily unavailable, the desktop workflow remains usable. An unexpected gateway exit after successful startup triggers one reconnect attempt using the same pairing credentials; a second failure is reported in CMD without stopping the collector. Ctrl+C or the desktop Exit action stops both. Remote Logout does not stop the host.

## Connect iOS or Android privately

An actual phone must reach a **trusted HTTPS origin**. The gateway deliberately binds only to 127.0.0.1; it never opens a public port or enables a tunnel automatically. Use a private HTTPS reverse proxy that preserves the requested Host and Origin, and configure its exact origin in the launcher. For example, if you already use Tailscale on the host and phone, [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) can provide a private HTTPS route to port 8787; run the documented Serve command yourself and use the HTTPS URL it provides rather than Funnel. You may also use a private HTTPS proxy on your own server or VM.

After stopping the current host, run `"start DIYexpress.cmd" --origin https://your-private-host.example` from CMD (or `node src/mobile-host.cjs --origin https://your-private-host.example`). You may instead supply the optional `DIYEXPRESS_MOBILE_ORIGIN` environment variable. The port defaults to 8787 and can be changed with `--port` or `DIYEXPRESS_MOBILE_PORT`; keep the desktop port 8786 reserved. Visit the exact trusted HTTPS URL from the authorized phone browser, pair, and open the dashboard. Safari's Add to Home Screen and Chromium's install option can use the web app manifest where the browser supports it. Normal browser access is available without installation. The [installability requirements](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) require a secure origin.

The host needs Node.js and Google Chrome in an interactive session; the optional Rust gateway is not the marketplace browser. When AliExpress requires operator verification, complete it manually in managed Chrome on the host and then resume from the mobile interface. Do not bypass a marketplace block. A hosted computer can run the same components with authorized graphical access; hosting, privacy networks and domain costs depend on the services chosen.

## Security and performance

- Separate random pairing, cookie and CSRF tokens; host and origin checks, bounded pairing attempts, a narrow API route/method allowlist, and an explicit prohibition on remote host shutdown. Secure HttpOnly host-only cookies in the HTTPS configuration. No upstream Node session token is sent to the browser. No arbitrary remote URLs, file paths or network binding are accepted.
- Mobile status polling slows while idle/backgrounded; catalog data is fetched when its revision changes, not on every progress poll. A transient mobile network interruption reconnects to status only; the app never automatically resubmits a search or other mutation.
- The service worker caches only a generic offline screen, public manifest and icons; personal quote, login, API and dynamic Dashboard responses are not cached by the worker. Existing browser-local inventory/preferences can remain in browser storage, and observed listing photos may load from the marketplace CDN.
- This is a personal workspace, not a multi-user collaboration service. Use one active editing device at a time; the host remains the authoritative local collector and inventory writer. Stop the host to revoke its short-lived session credentials.

## Verify

Run Rust unit tests with `cargo test --locked --manifest-path mobile-gateway/Cargo.toml`, then the Node tests with `DIYEXPRESS_MOBILE_TEST_BIN` set to the compiled binary and `CHROME_PATH` to a Chromium executable. A trusted HTTPS reverse proxy and an actual iOS/Android device still require a real end-to-end test; browser compatibility checks do not imply App Store distribution or marketplace availability. The local build validated Chromium mobile viewport and installed public service-worker assets; Firefox/WebKit engine checks are included in CI because the local cloud environment could not launch Firefox or supply WebKit host dependencies. Camera capture on actual mobile devices is not verified. The existing PNG/JPEG file picker is available.

[Dependency notices](../mobile-gateway/THIRD_PARTY_NOTICES.txt) · [Install](install.md)
