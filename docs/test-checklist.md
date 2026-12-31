# DIYexpress 4.0.2 — desktop and private browser verification checklist

## Windows and mobile checks

- Use a clean extracted folder on Windows. Run `"start DIYexpress.cmd" --verify` and [test both paired phones](mobile-access.md#windows-phone-qualification). A browser viewport alone is not device evidence.
- If normal access is available, run the [read-only public check](checkout.md#check-public-offers-without-a-cart). Stop on any login requirement, verification, proxy refusal or store denial. Do not use the cart for this test.
- Compare the ZIP against the release SHA-256. Record only sanitized pass/fail observations. Never share the pairing code, user addresses or account screenshots.

## Partial quotes and package review

- Select the adjustable RC filter, soldered PCB, Brazil and BRL 150. Verify missing prices do not appear as zero or leave a spendable balance.
- On a selected board without a pack count, check the review warning, blank quantity field and absence of cart actions. Confirm the quantity only after checking the listing. Verify that the warning clears for that item.
- Print the seven-part filter to A4 at default scale. Check for a single page with seven part rows, legible links and unresolved status. Check a longer custom list for split or missing rows.
- In the manual offer form, use synthetic merchandise BRL 10, shipping BRL 3, tax BRL 2 and delivered total BRL 11. The form must warn and refuse save; BRL 15 reconciles. If tax is unknown, the supplied total must still cover every known charge. Confirm that no unknown fee becomes an explicit zero.
- In controlled checkout summary fixtures, verify that nested “Free shipping” plus “over BRL 50” stays unresolved, that a total labeled per month is not treated as the delivered order total, and that separate unconditional subtotal/fee rows remain readable. No live checkout is required.
- Compare CSV, diagnostic JSON and print preview. Check that the provisional subtotal, outstanding reviews and unverified delivery are consistent. Never include a postal code in exports.

## 1. Optional tools
1. Close the previous DIYexpress server, its managed Chrome and optional installer. Back up your existing installation folder locally, then extract the complete 4.0 ZIP into that same folder and accept file replacement. A fresh separate folder also works. Node.js 22 or 24 LTS is recommended and required for updated local vision.
2. Open **Install optional tools.cmd**. With no per-user or portable tools the three tools show [MISSING]. In-place upgrades detect old OCR and vision packages as [UPDATE] and an already-current MCP as [OK]. Press **4** once to install or update all remaining tools. The installer downloads pinned packages, reuses any already verified model assets, and downloads missing model files if necessary; it may take several minutes. It returns to the same menu when finished. All three should display [OK].
3. Press **D**. Confirm that `DIYexpress-optional-diagnostics.json` is created alongside the launcher, and shows three ready engines. Close with Q, reopen, and confirm the three [OK] badges persist. Choosing 4 again should skip already verified tools.

## 2. Normal quote and safe partial results
1. Run **start DIYexpress.cmd**. Select **Filter / Loaded RC ladder** or another audio circuit, one unit, soldered PCB, Brazil, optional CEP and a BRL 200.00 budget. Repeat with the breadboard prototype.
2. Click **Find parts & quote**. Optionally open the paired local browser URL printed by the same launcher; the active quote should follow without starting another search. Verify the actual discovery and product progress, separate successful/failed counts, and Chrome's managed connection. If the store requests a country/CEP or CAPTCHA, manually complete the visible request, then Resume; do not bypass it. Check the destination and currency status. A hidden CEP must leave delivery pending and must not trigger repeated destination prompts.
3. Check that exact variant, pack count, actual product link and selected-variant photo are present only where observed. Unconfirmed entries must remain pending; change the budget or use another compatible offer without repeating research.
4. If AliExpress displays unusual traffic or HTTP 429, the collection should stop immediately and save partial results. Do not deliberately induce a block. Wait until the store permits access before selecting **Resume after access is restored**, confirming the prompt. Completed tasks should not be requested again.
5. Export Diagnostics. Check for state, statusSource, errorCode, progress, postalState and browserDiagnostic (no raw CEP). Send the current `DIYexpress-diagnostics.json` for assistance if needed. The optional tool report is separate. Review files before sharing.

## 3. Optional photo check
After the installer reports [OK], choose **Inspect photo** on an observed listing or upload a local PNG/JPEG. Test OCR on a clearly printed marking, and optional class similarity. Never treat the image result as proof of a component's electrical value, authenticity or physical compatibility.

No orders, payments or checkout are required by this checklist.
