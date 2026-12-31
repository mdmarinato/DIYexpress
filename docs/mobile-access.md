# Mobile and private browser access

DIYexpress uses one host for the desktop dashboard and the lightweight Rust mobile/PWA gateway. Both browsers use the same collector, search progress and local state. The optional local models and marketplace browser remain on the host.

![Connected mobile dashboard in a 390-pixel Chromium viewport](screens/mobile-remote.png)

## Local preview (no network exposure)

1. Open **start DIYexpress.cmd** normally. There is no mandatory setup prompt. On Windows the desktop dashboard opens automatically at `http://127.0.0.1:8786/`.
2. The same CMD starts the included Rust gateway on loopback port 8787 and prints its URL and a fresh pairing code when ready.
3. If you want a local paired-browser preview, open that second URL in a browser and enter the pairing code. Do not share the code or a screenshot containing it. You do not need to pair the ordinary desktop dashboard.

On the first normal start after an in-place upgrade, DIYexpress removes the old **start mobile access.cmd** only if it matches the original 3.8 or 3.9 shortcut byte for byte. Modified scripts, linked files, saved state and optional tools are left in place. Do not start another CMD while one is already running. The exclusive desktop port prevents competing launchers from writing the same state. If the gateway is missing or temporarily unavailable, the desktop workflow remains usable. An unexpected gateway exit after successful startup triggers one reconnect attempt using the same pairing credentials; a second failure is reported in CMD without stopping the collector. Ctrl+C or the desktop Exit action stops both. Remote Logout does not stop the host.

## Connect iOS or Android privately

Use a **trusted HTTPS origin** on a private network. The [Android USB test](#android-alone-over-usb) also supports a loopback connection. The gateway deliberately binds only to 127.0.0.1; it never opens a public port or enables a tunnel automatically. Use a private HTTPS reverse proxy that preserves the requested Host and Origin, and configure its exact origin in the launcher. For example, if you already use Tailscale on the host and phone, [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) can provide a private HTTPS route to port 8787; run the documented Serve command yourself and use the HTTPS URL it provides rather than Funnel. You may also use a private HTTPS proxy on your own server or VM.

After stopping the current host, run `"start DIYexpress.cmd" --origin https://your-private-host.example` from CMD (or `node src/mobile-host.cjs --origin https://your-private-host.example`). You may instead supply the optional `DIYEXPRESS_MOBILE_ORIGIN` environment variable. The port defaults to 8787 and can be changed with `--port` or `DIYEXPRESS_MOBILE_PORT`; keep the desktop port 8786 reserved. Visit the exact trusted HTTPS URL from the authorized phone browser, pair, and open the dashboard. Safari's Add to Home Screen and Chromium's install option can use the web app manifest where the browser supports it. Normal browser access is available without installation. The [installability requirements](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) require a secure origin.

The host needs Node.js and Google Chrome in an interactive session; the optional Rust gateway is not the marketplace browser. When AliExpress requires operator verification, complete it manually in managed Chrome on the host and then resume from the mobile interface. Do not bypass a marketplace block. A hosted computer can run the same components with authorized graphical access; hosting, privacy networks and domain costs depend on the services chosen.

## Security and performance

- Separate random pairing, cookie and CSRF tokens; host and origin checks, bounded pairing attempts, a narrow API route/method allowlist, and an explicit prohibition on remote host shutdown. Secure HttpOnly host-only cookies in the HTTPS configuration. No upstream Node session token is sent to the browser. No arbitrary remote URLs, file paths or network binding are accepted.
- Mobile status polling slows while idle/backgrounded; catalog data is fetched when its revision changes, not on every progress poll. A transient mobile network interruption reconnects to status only; the app never automatically resubmits a search or other mutation.
- The service worker caches only a generic offline screen, public manifest and icons; personal quote, login, API and dynamic Dashboard responses are not cached by the worker. Existing browser-local inventory/preferences can remain in browser storage, and observed listing photos may load from the marketplace CDN.
- This is a personal workspace, not a multi-user collaboration service. Use one active editing device at a time; the host remains the authoritative local collector and inventory writer. Stop the host to revoke its short-lived session credentials.

## Windows phone qualification

Run these commands in **Command Prompt** inside a separate extracted 4.0.2 folder. Stop any other DIYexpress host first. The test uses a temporary workspace, the real Rust gateway and an empty local search reader. No marketplace, account, price or real cart is needed. The trial skips your usual browser inventory and saved dashboard catalog. Its language setting is limited to that tab. Choose the language in the dashboard after pairing. Keep the pairing code on the host and use it only on the devices you authorize. Do not include it in a report.

### Android and iPhone on a trusted private network

If the Windows computer and both phones already use the same trusted private network, use its HTTPS reverse proxy. One option is [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) on a network you control. With a current Tailscale client and private HTTPS already enabled, check `tailscale serve status` first. Keep any existing routes intact. If the HTTPS root is unused, an optional foreground command in a separate window is `tailscale serve --https=443 http://127.0.0.1:8787`. Do not enable public Funnel. Replace the example origin below with the exact private HTTPS origin shown by your proxy, without a path.

```bat
"start DIYexpress.cmd" --test-phone --origin https://your-private-host.example
```

Open that HTTPS address in Safari on iPhone and Chrome on Android. Enter the fresh host code in each browser. Only the gateway on 8787 may be forwarded. Never forward 8786. Do not ignore certificate warnings.

### Android alone over USB

With official Android Platform Tools already installed, an authorized personal phone and USB debugging explicitly enabled, [ADB reverse](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server) can connect the phone's own loopback to the Windows gateway without a LAN listener. Check `adb reverse --list` first. Run the following only with one attached device and an unused phone port. The no-rebind flag protects existing mappings.

```bat
adb reverse --no-rebind tcp:8787 tcp:8787
"start DIYexpress.cmd" --test-phone
```

Open `http://127.0.0.1:8787` on Android and pair. This loopback address only reaches the Windows host while that mapping exists. Remove just the mapping you created with `adb reverse --remove tcp:8787` when finished. Restore your usual USB debugging settings.

### Pass criteria

1. The test banner is visible. Select the adjustable RC filter on one device, leave the postal code empty, set a zero budget and quote. A pending amount and no spendable balance are expected because the empty reader returns no offers. Check that the same search status appears on the desktop.
2. Reload the paired page and check that the connection returns. Disconnect one browser. It should ask for the code again while the other phone and desktop remain connected. No cart control should be available.
3. Exit from the desktop. Stop a foreground private proxy you started with Ctrl+C. Report only phone model, OS and browser versions and which checks passed. If the gateway fails, stop there and check the binary, private origin and port.

## Verify

Run Rust unit tests with `cargo test --locked --manifest-path mobile-gateway/Cargo.toml`, then the Node tests with `DIYEXPRESS_MOBILE_TEST_BIN` set to the compiled binary and `CHROME_PATH` to a Chromium executable. A trusted HTTPS reverse proxy and an actual iOS/Android device still require a real end-to-end test; browser compatibility checks do not imply App Store distribution or marketplace availability. Version 4.0.2 was checked locally in Chromium, Firefox and WebKit. Browser viewport and touch emulation cannot verify a physical phone or a particular private network. Camera capture on actual mobile devices is not verified. The existing PNG/JPEG file picker is available.

[Dependency notices](../mobile-gateway/THIRD_PARTY_NOTICES.txt) · [Install](install.md)
