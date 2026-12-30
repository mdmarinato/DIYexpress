# Install and verify

## Windows

- Extract all files into a folder, including `src/node_modules`.
- Open `start DIYexpress.cmd`. The collector requires Node.js 20+ and Chrome, but the offline dashboard works without them. It reuses the initial blank tab of its isolated profile rather than creating an extra empty tab.
- The unified launcher opens the desktop on loopback port 8786 and starts the paired loopback Rust gateway on port 8787. Choose the desktop Exit control or Ctrl+C to stop both. The host stays running while the mobile/browser workspace is in use. Search opens a temporary Chrome profile. Local history distinguishes listing price, variant, shipping and delivery; it does not invent prices or availability. Choose an equipment category within the existing selection menu; imported circuits appear under My circuits. Built-in single builds default to isolated-pad universal soldered PCB, with an optional breadboard prototype. Your imported BOM and earlier workbench kit selections remain unchanged. Check the real search progress in the dashboard or terminal: search discovery first, inspection next, with completed counts and failures. The progress bar has no numerical percentage until the inspection queue is known. When Action required appears, switch to the store Chrome window, manually complete CAPTCHA/login/verification or set the selected country and postal code via the visible Ship to control, then return to DIYexpress and select Resume (or Cancel). If one manual destination attempt remains unresolved, pricing stays provisional. Never leave a verification task unattended. A block is not a completed quote. A visible AliExpress unusual-traffic notice or HTTP 429 immediately stops navigation, preserving previously observed partial results and the work checkpoint; no automatic retries, proxy switching, CAPTCHA bypass or interaction with the notice QR. Wait until the marketplace permits access before choosing Resume after access is restored and explicitly confirming. The checkpoint skips finished tasks. The Diagnostics export requests the latest collector status and includes a classified stop reason.
- No password, cookie, token, address or postal code is included in reports. Brazil is the default destination country, but you may edit the country globally. Brazilian real (BRL) remains the requested display currency; prices in other currencies remain unresolved rather than converted. The optional postal code (eight-digit Brazilian CEP, automatically hyphenated; or safe international postal text) is sent only to the local collector during search to attempt to fill visible marketplace controls. Postal codes are not persisted, sent to GitHub or recorded in reports. For Brazil, the collector enters the digits in the visible CEP menu, selects only the matching suggestion, and saves, letting the store populate state and city when available. BRL is selected through the visible currency control when possible. If the store fails to apply the destination, it is marked unresolved; confirm it in Chrome. Offer and stock state stays in `src/app-state.json`, progress in `src/progress.json`. Back up locally if needed; do not share those files.
- Open Dashboard.html directly to work without the server. Offline inventory stays in browser local storage when available; export CSV to keep a copy. Select Export → PDF / Print in the quick results and choose Save as PDF in the browser print dialog; the report retains the component images, listing/search URLs, counts and indicative totals.
- Assisted review provides links by variant and quantity and asks for the final total. It does not automatically modify the store. Compare values per seller and confirm each quote's items. The legacy CLI remains in `src/cart.cjs`; it does not repeat clicks for multiple packs.

## Verify and package

With Node.js 20+ and Python 3:

```sh
cd src
npm ci --ignore-scripts
npm run build
npm test
cd ..
python scripts/package.py dist
```

For real Chromium tests, set CHROME_PATH to its absolute path. On Windows, use PowerShell:

```powershell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
cd src
npm test
```

Related listing prices may be displayed without being included in a complete quote. When no compatible pack estimate is available, use Review price after checking the exact variant, quantity, available stock, and price yourself. Ratings and orders are from visible marketplace evidence only; none guarantees authenticity. The SHA-256 manifest verifies the ZIP bytes, not physical compatibility or pricing. Automated tests did not require real account searches or checkout. If Chrome cannot start, use the offline dashboard and review listings manually. Reinstall dependencies with `npm ci --ignore-scripts` if the directory is incomplete.

### Upgrade from 3.4.x or earlier

The current launcher is `start DIYexpress.cmd` and the offline file is `Dashboard.html`; older published ZIPs used `INICIAR.cmd` and `Painel.html`. If you want to keep previous observations and inventory, copy your previous `src/progresso.json` and `src/estado-local.json` into the new installation’s `src/` folder. They are read only when `progress.json` or `app-state.json`, respectively, is absent. On saving, only the English-named file is written. Existing English-named state takes precedence, and the legacy files are never automatically deleted or overwritten. Neither is part of a published ZIP.

### Upgrade an existing 3.6 installation in place

1. Stop the running DIYexpress dashboard/server and close its managed Chrome window and installer CMD.
2. Back up the installation folder locally. Extract the complete 3.9.0 ZIP **over the existing folder**, accepting file replacement. The ZIP does not contain `src/progress.json`, `src/app-state.json`, optional engines' node_modules, or the downloaded model; they stay in place.
3. Run the replaced **Install optional tools.cmd**. Existing engines with mismatched pinned versions show [UPDATE]; select 4 to repair/update only missing or mismatched tools. The same verified model revision is reused, so its 157 MB download is not repeated unless assets are missing or invalid. A verified current engine is skipped.
4. Use D to check all tools, then Q to exit. Run the replaced **start DIYexpress.cmd**. If you want a separate clean installation instead, extract to a different directory.

## Optional local tools

The standard Windows entrypoint is `start DIYexpress.cmd`. It does not install or require visual models or the optional MCP SDK.

Run `Install optional tools.cmd` to choose local OCR/barcode, experimental CLIP vision, the official MCP SDK adapter, or all three. On opening the installer, status checks identify installed, missing, incomplete and version-mismatched tools. Select D to recheck and save `DIYexpress-optional-diagnostics.json` locally; it includes pinned and installed versions, asset integrity, runtime import status and recent installation step exit codes, never paths, credentials or postal data. After each attempt the menu returns automatically; install remaining tools without reopening the CMD window, retry failed installations, or enter Q to quit. Setup requires internet once for pinned npm packages and verified local model assets, without a paid API account. Vision uses a larger CPU model/runtime and is opt-in. It may be slow or unavailable on less capable machines. Node 22 or 24 LTS is recommended for optional tools and required by the updated local vision engine. ZXing 0.21.3 remains pinned to keep barcode decoding compatible with Node 20/22; the 0.22 and 0.23 releases require Node 24.

If the browser fails before the first query, the dashboard and CMD now report a classified startup stage and connection transport. The collector tries a fresh private Playwright persistent connection first and an isolated CDP fallback for eligible startup errors; policy/access denials are never bypassed. No personal Chrome profile is connected. Export **Diagnostics** for the non-sensitive stage code and source/price report. A successful local startup is not proof that AliExpress will respond.

[Local image inspection](visual-evidence.md) · [Experimental vision](visual-triage.md) · [MCP SDK](mcp-sdk.md) · [KiCad/InvenTree](kicad-inventree-interchange.md).
