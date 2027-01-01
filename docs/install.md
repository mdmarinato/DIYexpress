# Install and verify

## Windows

### Verify your download

Choose the [Portable EXE](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2-R6-Portable-x64.exe) ([Portable SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/Portable-R6-SHA256.txt)), optional [Windows installer](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2-R6-Setup-x64.exe) ([Setup SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/Setup-R6-SHA256.txt)) or [Full ZIP](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2.zip) ([ZIP SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/SHA256SUMS.txt)). In PowerShell, open the download folder and run the line for your file.

```powershell
Get-FileHash .\DIYexpress-4.0.2-R6-Portable-x64.exe -Algorithm SHA256
Get-FileHash .\DIYexpress-4.0.2-R6-Setup-x64.exe -Algorithm SHA256
Get-FileHash .\DIYexpress-4.0.2.zip -Algorithm SHA256
```

Compare all 64 hexadecimal characters with the corresponding checksum. Stop if they differ. The Windows builds are unsigned. Follow your organization's Windows security policy.

### Windows installer and portable

1. Finish any active quote and choose **Quit** on the **DIYexpress · Windows** tab or tray menu. Closing a browser tab leaves the host running. If an older build is already stuck after Quit, save other work and restart Windows before opening R6. Back up `%LOCALAPPDATA%\DIYexpress\Quote workspace` while it is closed.
2. On Windows 10 or 11 x64, run the portable EXE from a folder you control. Double-click the same EXE to reopen its panel while it is running. For managed shortcuts, run the optional Setup as your normal user. Leave **Start DIYexpress when I sign in to Windows** unchecked for manual startup. Setup never launches the app at the end. Open **DIYexpress** from the desktop or Start menu. The installed program is `%LOCALAPPDATA%\Programs\DIYexpress\DIYexpress.exe`.
3. Use **Start on this PC** and **Open dashboard** or [generate a private QR code](release.md#standalone-windows-launcher). Node.js is bundled. Live quotes need Chrome or Edge. [Assisted checkout review](checkout.md) requires a local PC session. Paired phones and connection tests cannot access the real cart.

**Quit** in the panel or tray and **Exit** on the PC dashboard shut down the host. **Back to start** ends just the session. On a paired phone, **Disconnect** signs out only that phone. Wait for the tray icon to disappear before replacing the EXE.

To update a portable copy, quit and open the newer verified portable. Old installer shortcuts still point to the installed executable. If you use those shortcuts, run the newer verified installer over the existing installation. Setup replaces its program, recreates its shortcuts and asks again about startup. To turn startup off, reinstall with the option unchecked. No background updater, service or scheduled task is installed. Uninstall from **Settings → Apps → DIYexpress → Uninstall**. The installer leaves quote data in the shared portable workspace, including `src\app-state.json` and `src\progress.json`. ZIP installations and optional engines have separate locations.

In R6, **Portable updates → Check and download** checks the official GitHub Latest release. **Check and download automatically on launch** is off by default. Both options download a newer portable only after checking the release metadata and SHA-256 manifest. The launcher verifies the file before saving it under `%LOCALAPPDATA%\DIYexpress\Quote workspace\Updates`. Review the path, quit the current copy and open the new one yourself. This leaves the installed version and shortcuts unchanged.

### Full ZIP

For a clean 4.0.2 trial, use a new folder and follow [Windows phone qualification](mobile-access.md#windows-phone-qualification). Keep existing installations and local data separate. The read-only test is described in [public offers](checkout.md#check-public-offers-without-a-cart).

- Extract all files into a folder, including `src/node_modules`.
- Open `start DIYexpress.cmd`. The collector requires Node.js 20+ and Chrome, but the offline dashboard works without them. It reuses the initial blank tab of its isolated profile rather than creating an extra empty tab.
- The unified launcher opens the desktop on loopback port 8786 and starts the paired loopback Rust gateway on port 8787. Choose the desktop Exit control or Ctrl+C to stop both. The host stays running while the mobile/browser workspace is in use. Search opens a temporary Chrome profile. Local history distinguishes listing price, variant, shipping and delivery; it does not invent prices or availability. Choose an equipment category within the existing selection menu; imported circuits appear under My circuits. Built-in single builds default to isolated-pad universal soldered PCB, with an optional breadboard prototype. Your imported BOM and earlier workbench kit selections remain unchanged. Check the real search progress in the dashboard or terminal: search discovery first, inspection next, with completed counts and failures. The progress bar has no numerical percentage until the inspection queue is known.

### When Chrome asks for help

1. Finish any CAPTCHA or sign-in yourself in the managed Chrome window. Select **Resume** in DIYexpress.
2. If asked about delivery, open the visible shipping control, check the destination country, postal code and BRL, save, then select **Resume** once. If the store hides the saved details, listing research can still continue. Delivery, shipping and tax stay pending without evidence. A manual confirmation alone does not verify the destination.
3. A visible unusual-traffic notice, denial or HTTP 429 stops navigation. Leave the store alone until it permits access again. Choose **Resume after access is restored** and confirm. The collector keeps completed work. A block is not a completed quote.
4. Export **Diagnostics** to inspect progress and the classified stop reason. Review files before sharing. Never send account or verification screenshots.

Brazil is the editable default. Enter an optional eight-digit Brazilian CEP or an international postal code. DIYexpress uses it in memory during the search and can try the visible store controls. Enter it again after a restart if needed. The requested currency is BRL. Foreign prices remain unresolved. No currency conversion is assumed.

Keep `src/app-state.json` and `src/progress.json` private. These files hold local inventory, offer history and progress. Back them up before upgrades. Do not commit them.

### Offline and manual review

- Open Dashboard.html directly to work without the server. Offline inventory stays in browser local storage when available; export CSV to keep a copy. Select Export → PDF / Print in the quick results and choose Save as PDF in the browser print dialog; the report retains the component images, listing/search URLs, counts and indicative totals.
- The desktop [cart and coupon review](checkout.md) requires a manual login. It can add a single verified pack after explicit approval, test pasted codes and compare the active total against your cap. Confirm quantities and seller in the store. The legacy CLI remains in `src/cart.cjs`; it uses the same guarded exact-variant, one-pack, BRL-price review before a single explicitly authorized add. Older plans without a structured variant field are manual-review-only; re-export a checked offer for the exact field. It does not repeat clicks for multiple packs or continue through a marketplace block.

## Linux x64

For a local build from a clean Git checkout, install Node.js 20 or later, Python 3.11 or later, Rust via rustup and a C linker. Run these commands from the repository root. The build uses the Rust toolchain pinned in the gateway directory.

```sh
npm --prefix src ci --ignore-scripts
npm --prefix src run build
(cd mobile-gateway && cargo build --release --locked)
mkdir -p mobile-gateway/bin
cp mobile-gateway/target/release/diyexpress-mobile mobile-gateway/bin/
node src/launcher.cjs --verify
node src/launcher.cjs
```

Open the desktop address printed by the launcher. The paired browser view uses the separate mobile address. Both are loopback-only by default. Exit from the desktop before starting another copy. Install Chrome or Chromium and set `CHROME_PATH` to its absolute path for browser-assisted searches. If using a locally built Linux ZIP, extract the entire archive, restore execute permission with `chmod +x mobile-gateway/bin/diyexpress-mobile` if necessary and run the last two commands inside the extracted folder. The published Windows ZIP uses a different native binary.

## Verify and package

With Node.js 20+, Python 3.11+ and the native gateway built for your platform, run the following from the repository root.

```sh
cd src
npm ci --ignore-scripts
npm run build
npm test
cd ..
python scripts/package.py dist
```

Packaging also requires the native gateway. In `mobile-gateway`, run `cargo build --release --locked` with the pinned toolchain and copy the resulting `target/release/diyexpress-mobile` (with `.exe` on Windows) into `mobile-gateway/bin/` before running the packaging command. Build Windows distributions on Windows. Verify the Linux x64 ZIP against the same clean checkout with `python3 scripts/verify-package.py dist/DIYexpress-4.0.2.zip --platform linux`.

When assembling a Windows archive on a different host, put the verified Windows x64 gateway in `mobile-gateway/bin/diyexpress-mobile.exe` and run `python scripts/package.py dist --platform windows`. Check the result with `python scripts/verify-package.py dist/DIYexpress-4.0.2.zip`.

For real Chromium tests, set CHROME_PATH to its absolute path. On Windows, use PowerShell:

```powershell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
cd src
npm test
```

Related listing prices may be displayed without being included in a complete quote. When no compatible pack estimate is available, use Review price after checking the exact variant, quantity, available stock, and price yourself. Ratings and orders are from visible marketplace evidence only; none guarantees authenticity. The SHA-256 manifest verifies the ZIP bytes, not physical compatibility or pricing. Automated tests did not require real account searches or checkout. If Chrome cannot start, use the offline dashboard and review listings manually. Reinstall dependencies with `npm ci --ignore-scripts` if the directory is incomplete.

### Upgrade from 3.4.x or earlier

The current launcher is `start DIYexpress.cmd` and the offline file is `Dashboard.html`; older published ZIPs used `INICIAR.cmd` and `Painel.html`. If you want to keep previous observations and inventory, copy your previous `src/progresso.json` and `src/estado-local.json` into the new installation’s `src/` folder. They are read only when `progress.json` or `app-state.json`, respectively, is absent. On saving, only the English-named file is written. Existing English-named state takes precedence, and the legacy files are never automatically deleted or overwritten. Neither is part of a published ZIP.

### Upgrade an existing installation in place

1. Stop the running DIYexpress dashboard/server and close its managed Chrome window and installer CMD.
2. Back up the installation folder locally. Extract the complete 4.0.2 ZIP **over the existing folder**, accepting file replacement. The ZIP does not contain `src/progress.json`, `src/app-state.json`, optional engines' node_modules, or the downloaded model; they stay in place.
3. Run the replaced **Install optional tools.cmd**. Existing engines with mismatched pinned versions show [UPDATE]; select 4 to repair/update only missing or mismatched tools. The same verified model revision is reused, so its 157 MB download is not repeated unless assets are missing or invalid. A verified current engine is skipped.
4. Use D to check all tools, then Q to exit. Run the replaced **start DIYexpress.cmd**. If you want a separate clean installation instead, extract to a different directory.

## Optional local tools

The standard Windows entrypoint is `start DIYexpress.cmd`. It does not install or require visual models or the optional MCP SDK.

On Windows, engines live in `%LOCALAPPDATA%\DIYexpress\tools`. On Linux, the location is `$XDG_DATA_HOME/DIYexpress/tools` or `~/.local/share/DIYexpress/tools`. A new ZIP can reuse a compatible installation. To keep engines inside the extracted directory instead, set `DIYEXPRESS_PORTABLE=1` in the environment for both the installer and the launcher. Use option **4** to migrate compatible files from the old folder. The originals remain available. Use **A** to query the npm registry for known advisories in the pinned dependencies. This online check is separate from local verification.

Run `Install optional tools.cmd` to choose local OCR/barcode, experimental CLIP vision, the official MCP SDK adapter, or all three. On opening the installer, status checks identify installed, missing, incomplete and version-mismatched tools. Select D to recheck and save `DIYexpress-optional-diagnostics.json` locally; it includes pinned and installed versions, asset integrity, runtime import status and recent installation step exit codes, never paths, credentials or postal data. After each attempt the menu returns automatically; install remaining tools without reopening the CMD window, retry failed installations, or enter Q to quit. Setup requires internet once for pinned npm packages and verified local model assets, without a paid API account. Vision uses a larger CPU model/runtime and is opt-in. It may be slow or unavailable on less capable machines. Node 22 or 24 LTS is recommended for optional tools and required by the updated local vision engine. ZXing 0.21.3 remains pinned to keep barcode decoding compatible with Node 20/22; the 0.22 and 0.23 releases require Node 24.

If the browser fails before the first query, the dashboard and CMD now report a classified startup stage and connection transport. The collector tries a fresh private Playwright persistent connection first and an isolated CDP fallback for eligible startup errors; policy/access denials are never bypassed. No personal Chrome profile is connected. Export **Diagnostics** for the non-sensitive stage code and source/price report. A successful local startup is not proof that AliExpress will respond.

[Local image inspection](visual-evidence.md) · [Experimental vision](visual-triage.md) · [MCP SDK](mcp-sdk.md) · [KiCad/InvenTree](kicad-inventree-interchange.md).
