# DIYexpress 4.0.2

**[Portable EXE](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2-R6-Portable-x64.exe)** · **[Windows installer](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2-R6-Setup-x64.exe)** · **[Full ZIP](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2.zip)** · [4.0.2 release notes](https://github.com/mdmarinato/DIYexpress/releases/tag/v4.0.2) · [Setup SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/Setup-R6-SHA256.txt) · [Portable SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/Portable-R6-SHA256.txt)

This release combines the quote, variant, coupon and gateway checkpoints since 4.0.1. It preserves the previous release downloads. Back up the installation before upgrading. Use a new folder for a clean trial.

## Standalone Windows launcher

### Windows R6

- Quit the previous launcher and open the new portable or install Setup. Enter the destination once. After a CAPTCHA, solve it on the PC and choose **Resume** when the store page returns. R6 can recognize the shipping flag, open the postal field beneath the search control, select an exact match and verify a saved selection even when the panel closes. Ambiguous matches need manual review. Stop on a refusal.
- Review missing prices, variants, pack quantities, shipping and tax by part. Compare like-for-like costs. A different SKU cannot supply a missing charge. Delayed fees can update the current quote even if the phone clock differs from the PC. Conditional promotions do not establish free shipping. Use the optional alternate search for unpriced parts.
- Save up to 20 estimates on the host. Check quantities and country before comparing. Postal codes, account details and coupons are excluded. A brief connection loss hides the QR code while the panel checks status again. Optional portable downloads are disabled by default and never launch a file. See [installation](install.md#windows-installer-and-portable).
- [Simulate locally](checkout.md) to leave the store untouched. Assisted review on the PC checks visible items, quantities and variant identifiers where available. A dispatched addition is never automatically repeated. Check the destination, shipping, discounts and final total yourself. Import duty and ICMS can be read separately without counting an aggregate tax twice.
- The optional price reader allows up to five seconds for fonts and layout to settle during a single guarded crop. A controlled slow font load reproduced the prior timeout. OCR remains a listing hint.
- Controlled Chromium tests reproduce a delayed postal result, conflicting SKU charges, clock skew and checkout mismatches. A Portuguese trial covers the quick flow, simulated verification, fees and a mock checkout. Launcher tests cover reconnection and a rejected download with an invalid digest. These checks use synthetic data. They do not establish live availability, actual delivery costs, a particular store layout or physical phone behavior. No live account, cart edit, order or payment was used.

### Windows R5

- Enter the postal code with the initial quote. Resolve any CAPTCHA in the store on your PC. Wait for the page to return, then choose **Resume**. On a recognized shipping panel R5 opens the flag and postal search, fills the code and selects a unique exact suggestion. It rechecks country, BRL and the saved destination. If a manual request remains, verify the destination, save and resume once. Stop on a store refusal.
- The delivery panel shows coverage for merchandise, shipping and taxes. Unknown charges remain pending. **Simulate checkout locally** accepts order-level estimates without opening the store. The PC dashboard also offers [assisted checkout review](checkout.md). Only confirm an addition if you intend to change the real cart. The paired gateway and test workspace cannot perform checkout.
- CSV includes separate shipping and tax columns and any current reconciled review. Diagnostics show postal request status, whether the picker ran after a challenge, field discovery, suggestion outcome, save and verification flags, and fee coverage. The diagnostic records no entered postal code, checkout page, account or coupon.
- Reproduced missing postal input detection and missed suggestions in controlled Chromium pages. Tests cover a delayed exact row, duplicate suggestions, an unlabeled search field beneath a magnifier, a separate product search, visible Brazilian fee labels, stale baskets, a changed subtotal, simulation and CSV. The desktop self-test checks that an unauthenticated request and an empty plan cannot open a cart. Controlled tests do not establish live prices, store layout, actual delivery, or physical phone behavior. No live account, cart change, order or payment was used.

### Windows R4

Use the **portable EXE** for the quote dashboard and private phone access. The optional installer places that same executable on disk and maintains shortcuts. Both share the existing workspace. The original ZIP, earlier Windows builds and published tags remain available.

- **Quit** releases the launcher pipe and closes private access. The desktop waits for the collector's last save before releasing its port. **Exit** in the PC dashboard also shuts down the launcher. **Back to start** keeps the panel open. A second launch asks the first copy to open its panel. [Update instructions](install.md#windows-installer-and-portable) include recovery if the old tray is stuck.
- Circuit-specific resistor and capacitor values now follow the same single-pack estimate rules as standard values. The selected variant must match the requested value. A fixed count must agree in the listing and product headings, with one option group and no competing pack selector. These estimates require review and remain ineligible for checkout or a verified delivered total.
- Reproduced a tray stop with a persistent input pipe and an omitted 22 kΩ estimate using local fixtures. Regression coverage includes split commands, parent exit, incomplete HTTP requests, immediate relaunch, manual shutdown during a check, paired access and rejected pack evidence. The Windows self-test invokes the native Quit menu item without launching a browser. A controlled test cannot establish live availability, delivery or package contents.

### Windows R3

R3 is an additional Windows build for 4.0.2. Quit the previous host from the notification area and run the installer or portable on the same Windows account. The original tag, ZIP and earlier Windows downloads stay available.

- The reader recognizes visible product titles separate from images, accessible labels, short image placeholders and single-product cards. It retains the first visible rows when scrolling replaces them. It still rejects hidden prices and ambiguous product associations. A visible listing amount is separate from a confirmed variant, pack or delivered total. The CSV shows an unverified related price separately and leaves unknown values blank.
- If the first two grids yield no readable products, the batch stops with pending tasks. **Download diagnostics** saves a JSON report. Check the store window on the PC. If access is permitted, **Check related listings** inspects up to one existing lead per missing part, capped at 12 listings. Or paste a full AliExpress product URL. Only the numeric product ID is used. A store refusal stops the run. No checkout is enabled.
- In the JSON, `search.reader.trace` contains query and product counters, attempts, elapsed time, HTTP status when observed, page category, verification counts, visible links, cards, missing titles, price fields, relevant listings and selected products. Grid counts are per-field peaks. Up to 100 queries and 120 product records are retained. `truncated` counts omitted records. `source` distinguishes the current session from a reopened run. The trace only stores allowlisted classifications and counters. It excludes HTML, query text, URLs, credentials, postal codes and raw errors. The existing parts section still lists public product evidence. Review the report before sharing it.
- `search.reader.storage` compares saved searches, product details, failures, search checkpoints and the trace with the running collector at export time. A write error stops collection. A matching file can contain zero offers when no products were read. Download the report before starting another search.

Regression checks cover six controlled layouts, a virtualized grid, the 13-query Drone PCB preset with a reopened workspace, an unreadable grid, CSV and JSON exports, and a simulated disk write failure. A cloud connection to the live search page was unavailable. Controlled prices provide no evidence about current AliExpress offers.

### Windows controls

[Install or update on Windows](install.md#windows-installer-and-portable). Both EXEs use the same program and data folder. Setup adds shortcuts and an uninstaller. Startup at Windows sign-in is optional and unchecked. Quit any older tray host before launching R6.

1. For PC only, select **Start on this PC → Open dashboard**. For mobile, sign in to Tailscale on the PC and each phone on the same private network. Select **Generate QR code** on the home screen or during a quote. This explicitly requests temporary HTTPS access through Tailscale Serve. If prompted, review the Serve permission on Tailscale and try the QR button again. Leave Funnel off. The launcher will not replace existing Serve configurations.
2. Scan the QR on your iPhone or Android and tap **Connect**. Repeat with the second phone. Edit from one device at a time. The code hides after 60 seconds or when the tab is hidden. **Show QR code** reveals it again. The pairing page clears the URL fragment before submission. Keep the QR and scan history private. **Disconnect phones** invalidates the session without closing the PC dashboard. **Quit** ends both.
3. In the dashboard choose the equipment, destination and **Find parts & quote**. Finish any CAPTCHA manually in the store window. After the page returns, select **Resume** in DIYexpress. If prompted for the destination, save it in the store and resume once. A hidden postal code leaves delivery unverified. A refusal stops collection.
4. **Tests and diagnostics** contains isolated PC and phone trials without store access, plus **Check samples** for up to two read-only public listings. A trial has no real prices. The sample check uses a separate browser with a 90-second limit and no automatic retry after a refusal.

The installer is built with [Inno Setup 6](https://jrsoftware.org/isinfo.php) by Jordan Russell and Martijn Laan under the [Inno Setup license](https://github.com/jrsoftware/issrc/blob/main/license.txt). The Windows job checks the installed EXE hash against the portable, registration, both shortcuts, optional startup, replacement of an older fixture payload, offline pairing and uninstall. It checks synthetic saved data and unrelated files after removal. Chromium fixtures exercise QR visibility, route loss and reconnection, a delayed CAPTCHA dismissal, manual destination confirmation and a refusal during recovery. These tests do not establish live store availability or physical device compatibility.

### Earlier downloads

The original Windows 10 and 11 x64 EXE was added to the 4.0.2 release after the ZIP. It comes from [PR #3](https://github.com/mdmarinato/DIYexpress/pull/3), built at [c9b9fd5](https://github.com/mdmarinato/DIYexpress/commit/c9b9fd570e2fb4dff0ede9bbdc7e509e577fc3cc) and verified by [Windows and Linux CI](https://github.com/mdmarinato/DIYexpress/actions/runs/52937179632). The original ZIP and tag still refer to `4c50ae8`.

The Windows build uses the system .NET Framework compiler to embed the verified platform package, Node.js 22.24.0 x64 pinned by SHA-256 and qrcode-generator 2.0.4 (MIT). Both additional license texts are accessible from the control page. The EXE is unsigned. Verify its SHA-256 and follow your Windows security policy. CI exercises the extracted application, local pairing, empty quote and refusal of checkout without Node on PATH. Browser tests cover manual and QR pairing and a simulated store refusal. Physical phones and a real Tailscale session still require device testing.

## Verification and limits

The [build matrix](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml) checks Windows and Linux, real browser engines against controlled pages, optional tools, Rust gateway contracts and extracted ZIPs. The release notes identify the separate ZIP and EXE builds. Check the Windows ZIP against its SHA-256 before extraction.

The [phone test](mobile-access.md#windows-phone-qualification) was exercised with a desktop, touch Chromium and touch WebKit connected together. A loopback TLS test used a temporary certificate and checked secure pairing, wrong-origin rejection, checkout isolation and logout. These results do not verify an actual iPhone, Android handset, USB cable or private network. Use the [device checklist](test-checklist.md) to record those separately.

The public AliExpress listing could not be reached from the test network. HTTP 403 at tunnel setup prevented any seller document from loading. No current price, variant, shipping or tax was confirmed. The [read-only check](checkout.md#check-public-offers-without-a-cart) stops on access denial. No account, live basket change, order or payment was used. The 15 analytical checks cover software and ideal models. SPICE and physical assembly were not run.

## Packaging and launcher diagnostics

Verify the two extracted launcher modes before the browser suite. An early Windows launcher failure during development showed the need for a bounded startup diagnostic. The smoke test identifies the stage without recording raw console output or secret pairing information. The extracted trial exited on Windows before the first desktop URL with code `0xC0000409`. The workspace now reads and writes just five named public assets instead of copying a directory recursively. The packaged test checks all five resources byte for byte through the gateway in a path with spaces and accents. Both diagnostic modes require the complete ZIP and Node.js 20 or later. The normal offline fallback is unchanged.

For maintainers, the optional **Attach tested Windows package** workflow now accepts a successful main run ID and the verified Windows ZIP SHA-256. Dispatch it on main with an empty draft targeting that exact commit. It validates both the artifact and its inner ZIP, then uploads the ZIP and checksum only. Publication remains a separate decision. The prior 4.0.1 build record remains in Git.

## Checkpoint history

The following entries record intermediate test results at each checkpoint. They are not cumulative test counts for the final release.

## Development checkpoints 30 and 31

Before stabilization, candidate archives were checked against Git in draft mode. The Windows and Linux smoke checks run both launcher modes on the extracted build and require the trial dashboard to start without an embedded offer catalog. The previous stable download remains available.

Both touch Chromium and WebKit initially restored a synthetic normal budget in the phone trial because the two launchers share a browser origin. A separate test on an extracted copy also exposed a prior catalog marker in the trial HTML. The trial now builds a clean dashboard, skips browser inventory storage, keeps language changes in the current tab and saves edits to its temporary host only. The marker check and the two browser regressions passed after the fix. Test again with existing local preferences before using a physical phone.

## Development checkpoint 29

Two explicit Windows launcher checks support qualification. The [phone test](mobile-access.md#windows-phone-qualification) runs a temporary workspace with no marketplace reader or checkout capability. The [public offer check](checkout.md#check-public-offers-without-a-cart) only reads catalog listings in an isolated context and reports unknown amounts as null. It is never invoked by the installer, CI or the mobile gateway.

Touch Chromium and WebKit passed pairing, a zero-budget pending quote, reload and disconnect in local browser tests. An extracted Linux ZIP passed the isolated phone test including shared status and logout. Four public inspection tests passed on synthetic pages and data, including restricted requests and a terminal HTTP 403. These tests establish neither physical phone connectivity nor current seller prices.

## Development checkpoint 28

A controlled two-phone Chromium reproduction showed that Disconnect called a nonexistent route and returned HTTP 404. The dashboard now sends its authenticated POST to the gateway logout route. The first phone must return to pairing and lose API access while the second phone and desktop stay connected.

A read-only request for the public WH148 listing stopped before receiving any marketplace document. The network tunnel refused the connection (HTTP 403 during CONNECT). No price, variant or delivery was verified. No cart operation, sign-in, alternate route or challenge handling was attempted. Reproducing the transport error with a synthetic two-term reader exposed four attempts. A refused tunnel now stops the batch after the first attempt, saves progress and requires manual confirmation of restored access. Both failures were reproduced and the two targeted tests passed after correction.

## Development checkpoint 27

Further controlled Chromium checks on checkpoint 26 exposed two false success notices (a question and a negation), a second click after an intervening basket change, and a dashboard ranking that included a cheaper result from a different basket. All four regressions and three related control cases passed after correction. Only affirmative whole success messages can confirm a same-price replacement. All five amounts must match the last settled observation before the next trial. The dashboard keeps the history but ranks only applied attempts with the current reconciled merchandise, shipping and tax basis. Equal amounts alone cannot identify the items, so manual review remains essential.

The local checkpoint 26 run passed 422 of 423 product tests with one Windows-only skip, plus 15 analytical checks. An extracted Linux build was tested in three languages at six viewport widths from 320 to 1366 pixels, with a zero cap and unresolved prices. The seven-part list printed on one A4 page in each language and the CSV omitted the synthetic postal code. The package verifier rejected altered code, an incorrect native binary, a wrong manifest and an unexpected member. Cargo-audit 0.23.0 checked 99 locked dependencies against RustSec with no advisories reported. Final CI and artifact evidence are recorded in [PR 1](https://github.com/mdmarinato/DIYexpress/pull/1). No live shopping, physical electronics or release publication is part of this validation.

## Development checkpoint 26

Linux x64 setup now includes the native gateway build and verification. The matrix checks the platform-specific ZIP against the exact Git checkout and locked runtime files, then extracts and tests the bundled host. This is a development candidate within the existing version line. No release tag or published artifact was changed.

Local Linux verification passed all three locked Rust contracts and all eleven paired gateway and unified runtime tests, including Chromium, Firefox, WebKit, rejected unpaired access, anti-CSRF checks, restricted checkout, occupied ports, gateway failure and shutdown. The optional CPU model matched its pinned SHA-256 hashes, the SDK passed four tests and all four npm audits reported no known vulnerabilities. Browser tests use local fixtures and loopback pairing. A simulated phone viewport does not establish physical device connectivity.

## Development checkpoint 25

The first Linux CI run on the 23-checkpoint handoff reported four failures. The stale coupon fixture is covered in checkpoint 24. The remaining regressions affected visible shipping and tax next to a current price, and metric board dimensions mistaken for installments. The extractor keeps explicitly labelled fees separate from a preceding standalone product price. It only exempts a separate SKU group made entirely of metric dimensions from the installment check. Conflicting prices, unlabeled adjacent monetary amounts and installment text remain unresolved.

Controlled Chromium checks now pass for the nine-part Loaded RC ladder, two ambiguous prices with a separate explicit tax, transparent fields, and the new dimension and fee boundaries. The managed transport startup test now navigates to an intercepted HTTPS fixture, permitting a real navigation test on Chromium installations with top-level data URLs disabled by policy. Local offline file tests use the Playwright Chromium build specified by CI. No browser policy was modified.

## Development checkpoint 24

The desktop coupon trial binds the exact input, nearby native Apply button and container before typing. It rechecks the controls, visible caption and reconciled BRL summary before dispatch. A button that becomes enabled on input is supported. Replaced controls, changed amounts, hidden labels and ambiguous notices stop automation. A cloned banner with the same normalized wording is stale. Two matching samples must agree before continuing.

Seven new controlled Chromium regressions failed on the handoff code. All passed after the fix, including the field, button, container and basket changes. The original stale-banner fixture now supplies a reconciled starting total so that it actually exercises that path. The focused coupon and checkout suite passed 22 tests plus the initially disabled Apply test. Seven fast-check properties passed 10,000 generated cases. No live checkout or real cart was used.

## Development checkpoint 23

The optional coupon list now has one shared dashboard/desktop text boundary: 64 characters per plain code, 4,096 characters per input, and no more than 20 distinct codes in one explicitly confirmed checkout session. Case-insensitive duplicates preserve the first occurrence and do not consume another attempt. Oversized or malformed input is refused before any checkout interaction, not silently truncated into a partial code. The text input and TXT import use the same bound, the AI prompt requests at most twenty codes, and already-recorded attempts stay counted across separate list submissions. Existing exact checkout-route, complete-summary and stop-on-ambiguity safeguards remain in place.

**Local verification:** checkpoint 22 accepted an overlong synthetic coupon; the corrected suite checks all bounds, distinct/case-duplicate order, cumulative session capacity, exact shared browser/Node module and no mock page consultation on oversized input. Full available Node suite: 293/413 passed, 120 optional/browser skipped, zero failures, plus 15 analytical software/model checks and the existing 8,600 generated cases. Repository checks, regenerated dashboard, inline script compilation and deterministic offline build passed. Chromium remains unavailable locally. No actual coupon applied, marketplace, account, cart, order, payment, Windows runtime or physical build was exercised. Published releases remain unchanged.

## Development checkpoint 22

The new upstream property-test framework exposed a separate advanced-review defect: seller verification accepted a delivered amount below the known merchandise subtotal. Seed 20261236 failed immediately and shrank to a one-cent subtotal with an unjustified zero delivered quote. Seller and whole-basket manual review now share a merchandise lower bound, allowing only a valid, explicitly applied additional discount not already counted in the lots. Combined shipping or tax may change at order level, so separate estimated delivery fees are not assumed to be fixed. The existing review interface accepts additional confirmed discount amounts, invalidates stale seller confirmation if its inputs change, refuses misleading within-budget status, and omits a conflicting aggregate amount from exported verified data.

**Local verification:** the generated baseline failure is reproduced and fixed across 1,000 seeded seller/basket cases (8,600 generated cases across all six properties). Focused property/optimizer/actual synthetic dashboard-handler tests: 25 passed; handler tests confirm invalid export is null, explicit additional discount succeeds, and edited seller verification is removed. Full available Node suite: 291/411 passed, 120 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks, regenerated dashboard, inline script compilation and deterministic offline build passed. The controlled real Chromium review fixture now includes the extra-discount boundary, but Chromium is unavailable locally. No live cart/order/payment, account, marketplace or Windows runtime was used. Published releases remain unchanged.

## Development checkpoint 21

The upstream robustness research now adds [fast-check v4.11.1](https://github.com/dubzzz/fast-check/tree/a20ed6ae8f6f66e3ce0ea26d8011705c6d105b12) and locked pure-rand v8.4.2 as **development-only** MIT dependencies. The chosen v4 series preserves the project's Node 20+ support instead of taking a newer major requiring Node 22.12+. Five independently written seeded properties exercise 7,600 generated synthetic cases: exact BRL cents across both locale formats, manual delivered lower bounds using an independent BigInt calculation, unknown and inconsistent checkout fields, changed-basket coupon refusal, and coupon deduplication. Regression tests remain in the suite; the generated tests do not make marketplace or service requests.

**Local verification:** all five new properties passed with fixed seeds; the exact tagged license text hashes match the installed package licenses, and a clean lockfile install with scripts disabled succeeded. Full available Node suite: 288/408 passed, 120 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Production dependency tree remained unchanged; repository checks and deterministic offline build passed. Test dependencies and test source are excluded from the runtime ZIP, with source/license details in [robustness research](quality-research.md). Local Chromium remains unavailable. No actual account, marketplace, checkout, order, payment, Windows runtime or physical build was exercised. Published releases remain unchanged.

## Development checkpoint 20

Country-specific postal syntax now uses a bounded MIT-licensed subset of [validator.js](https://github.com/validatorjs/validator.js/blob/9ff342479591ca5a43cb30000195bcf55c1bbed9/src/lib/isPostalCode.js). The standalone dashboard and Node API share exactly the same code for fourteen country formats; local separator normalization accepts common valid Canadian, US, Japanese and Polish forms. Other countries retain the bounded generic fallback. This is syntax only, not an address lookup or guarantee of deliverability. The original license text is shipped unchanged, with exact source revision and attribution in [robustness research](quality-research.md) and [third-party notices](../THIRD_PARTY_NOTICES.md). The new research also evaluates Playwright, fast-check and Nock; no bypass, hosted scraper or unlicensed source was imported.

**Local verification:** the checkpoint 19 API accepted an alphabetic US postal code. The corrected tests refuse malformed formats, preserve valid and optional cases, verify browser/Node parity and the exact embedded module, and exercise the authenticated local API request refusal using fictional codes. Full available Node suite: 283/403 passed, 120 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks, regenerated dashboard, inline script compilation and deterministic offline build passed. No actual address, live marketplace, account, order, payment, Windows runtime or physical build was used. Published releases remain unchanged.

## Development checkpoint 19

The explicitly confirmed desktop cart-to-review transition now binds one uniquely rendered, safe native checkout-review button. It rejects hidden or transparent controls, hidden textual labels, disabled or form-associated/reset buttons, contradictory visible captions and stale control identity. The exact cart URL and button evidence are rechecked immediately before one authorized review click. The host reports review only after observing a recognized store review route; a delayed or unrecognized transition remains pending/manual rather than retrying. No purchase, payment or order submission action is added.

**Local verification:** the checkpoint 18 desktop host mock clicked an opacity-zero review button and reported review. The corrected synthetic host refuses unsafe controls before any click, requires explicit confirmation, and distinguishes a successful mocked review route from an unchanged cart or payment route. Full available Node suite: 281/401 passed, 120 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A separate controlled Chromium fixture intercepts all navigation and checks form-associated and misleading review buttons; Chromium remains unavailable locally. No live checkout click, marketplace, account, order, payment, Windows runtime or physical build was performed. Published releases remain unchanged.

## Development checkpoint 18

SKU evidence now requires exactly one selected, enabled option per rendered axis. A stale disabled selected marker alongside an enabled marker is contradictory, not confirmation. The single-axis selection remains unresolved if the option structure changes or the selected target disappears during settlement. Both single and independent multi-axis selection bind the actual uniquely revalidated DOM element and exact observed option state before a permitted variant click rather than re-resolving an index. Form-associated or reset SKU buttons are not candidates. Collector revision 9 enables future requested reinspection without erasing history or starting live requests.

**Local verification:** the original checkpoint 17 selection evidence accepted a contradictory disabled selected marker; a separate intermediate reproduction still reported a match when its indexed locator could not bind the intended current node. The corrected synthetic suite refuses contradictory, changed and stale-bound axes, preserves one allowed mock selection, and refuses a transient result on settled readback. Full available Node suite: 280/399 passed, 119 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A controlled Chromium fixture tests form-associated refusal and reverted selection; local Chromium is unavailable. No actual marketplace variant click, account, cart, order, payment, Windows runtime or physical build was exercised. Published releases remain unchanged.

## Development checkpoint 17

Current-price qualification now distinguishes unrelated fee/discount fields (excluded) from ambiguous current-price evidence. A starting, range or installment candidate cannot silently vanish and leave a second amount looking like an exact selected pack price. The explicit-price parser also refuses competing numeric candidates it cannot parse as compatible BRL evidence; equivalent BRL formatting and nonnumeric unavailable markers retain their prior behavior. Ambiguity is recorded with the observed field count and participates in the stability snapshot. A known numeric ambiguity cannot trigger OCR as a workaround. Collector revision 8 enables reinspection on the next requested quote, without erasing history or starting live requests.

**Local verification:** two new regression groups fail against checkpoint 16: a qualified "From" field was dropped leaving a second misleading amount, and an unsupported monthly/foreign numeric field was ignored alongside a parseable BRL price. Both now pass. A complete synthetic product-read fixture confirms null price, recorded ambiguity and zero invocations of the mocked OCR fallback. Full available Node suite: 279/397 passed, 118 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A controlled Chromium fixture confirms a mixed current-price field remains unresolved while equal BRL formatting is retained; Chromium is unavailable locally. No real marketplace page, actual screenshot, account, cart, order, payment, Windows runtime or physical build was used. Published releases remain unchanged.

## Development checkpoint 16

Optional OCR price capture now retains the same bounded nested price qualification context before taking a screenshot. A starting-price, unit, range or installment qualifier outside the numeric node prevents even a display-hint crop. CSS line-through on the visible price or examined price wrapper also prevents capture. The earlier privacy, viewport, overlap, challenge, rendering and size checks remain conservative; OCR is still an optional local price hint, never a verified lot or delivered price.

**Local verification:** checkpoint 15 sent a nested amount with an outer "From" qualifier to the synthetic screenshot and OCR counters and returned an apparent price hint. The corrected serialized gate rejects nested qualifiers and struck prices before either counter is invoked, preserving a simple visible counterpart. Targeted product/OCR suite: 8 passed, 13 browser/optional skips. Full available Node suite: 276/393 passed, 117 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A controlled Chromium case covers nested price wrappers and CSS strike-through, but local Chromium and real optional OCR are unavailable. No actual page pixels, real marketplace data, account, cart, order, payment, Windows runtime or physical build was used. Published releases remain unchanged.

## Development checkpoint 15

The product price reader and shared cart add check now look through bounded nested price wrappers before interpreting the amount. A per-piece qualifier outside the numeric span remains a unit price, not a pack price; starting-price, installment and range qualifications stay unresolved. Explicit lot pricing is retained in product observations, while the assisted add still requires one exact unqualified selected-pack BRL amount. Hidden text, selected SKU and one-pack checks remain in place. Collector revision 7 enables reinspection on the next requested quote without erasing history or starting a live request.

**Local verification:** two synthetic baseline regression groups fail against checkpoint 14: an outer per-piece qualifier became a displayed pack amount and an outer starting-price qualifier permitted a mock add. Both corrected paths now reject the demonstrated range/installment/starting-price cases, retain explicit unit versus lot evidence, and permit the fully rendered valid mock action. Targeted product/cart suite: 11 passed, 10 browser skips. Full available Node suite: 275/391 passed, 116 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. Controlled Chromium cases cover multiple nested wrappers and refusal before any fixture click; local Chromium remains unavailable. No actual marketplace, cart operation, account, order, payment, Windows runtime or physical circuit was exercised. Published releases remain unchanged.

## Development checkpoint 14

Product shipping, tax and delivered-total extraction now uses complete rendered text rather than shortened title attributes. A type-specific enclosing fee wrapper and adjacent visible qualifiers are considered before accepting an amount. Conditional free-shipping offers, estimated or destination-dependent fees, installments, conflicting values and excessively long contexts remain unresolved. Unconditional separately scoped values remain usable, including explicit BRL zero freight. Collector revision 6 makes old product observations eligible for reinspection on a future requested quote; no cache is erased and no automatic marketplace refresh was performed.

**Local verification:** checkpoint 13 returned zero freight from the title attribute "Free shipping" while the rendered text required a minimum purchase. The corrected serialized evaluator refuses this, nested minimum-spend summaries, Portuguese/Spanish qualifiers, adjacent estimated tax and monthly total, ambiguous duplicates and overlong context; separate unconditional rows still reconcile. Full available Node suite: 273/387 passed, 114 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A controlled Chromium fixture is prepared to test actual wrappers and sibling text, but local Chromium remains unavailable. No live marketplace data, account, cart, order, payment, Windows runtime or physical build was exercised. Published releases are unchanged.

## Development checkpoint 13

Catalog normalization, history projections, and the authenticated local manual-variant API now reject delivered amounts lower than known merchandise and charges. For example, BRL 10 merchandise plus BRL 3 freight and BRL 2 tax cannot verify a BRL 11 delivered quote without explicit applied discount evidence. The conflicting observed amount and known lower bound are retained as diagnostic evidence; the verified total is null. Legacy persisted rows are projected safely without erasing or rewriting their historical values. Only an explicitly applied valid manual merchandise discount reduces the floor; an unknown/unapplied discount is never deducted. The dashboard forwards its already-entered tax and discount fields to the local variant API, shows a conflicting observed total as a warning, and does not turn unapplied discounts into applied discounts on reopening. No automatic coupon, order or payment action was added.

**Local verification:** two new regression groups fail on checkpoint 12 (contradictory automatic total accepted and manual API persistence accepted a one-cent contradiction). The corrected suites cover exact boundary, unknown fees vs explicit zero, unit-only price, monetary bound, sticky rejected evidence, manual discount validation, non-applied/invalid discount, history projection, and authenticated loopback API acceptance/rejection without changing the prior record. Targeted 57 passed, 14 browser skips. Full available Node suite: 272/385 passed, 113 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks, regenerated dashboard, inline script compilation and deterministic offline build passed. Local Chromium remains unavailable; no real marketplace transaction, account, order, payment, Windows runtime or physical build was performed. Published releases remain unchanged.

## Development checkpoint 12

Currency conflicts now recognize explicit ISO currency codes from the supported runtime registry (rather than only a short list), recognized non-BRL symbols and language/currency or dedicated currency labels. Ordinary lowercase words are not treated as ISO codes in general delivery text. Any explicit contradiction invalidates prior BRL evidence. A native currency option with a BRL internal value and contradictory visible label cannot be selected; a dedicated saved-panel conflict cannot override current observations, and the chosen BRL currency is rechecked before save. No conversion or inferred exchange rate is introduced.

**Local verification:** checkpoint 11 failed the new explicit CHF currency conflict test; the corrected code rejects CHF, SEK, AED, NZD, KRW, ZAR, a lowercase language/currency header and common foreign symbols, as well as contradictory BRL labels, while retaining valid BRL and ordinary lowercase text. Targeted locale/crawler suite: 36 passed, 25 browser skips. Full available Node suite: 269/382 passed, 113 optional/browser skipped, no failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A controlled Chromium fixture checks refusal to select or save a contradictory native BRL option; local Chromium remains unavailable. No exchange, live delivery setting, account, marketplace, order, payment, Windows runtime or physical build was exercised. Published releases are unchanged.

## Development checkpoint 11

Destination controls and saved-panel readback now require rendered evidence, not merely a Playwright layout-visible control. Transparent or accessibility-hidden controls and buttons with hidden textual labels are ignored. Exact postal/country dropdown choices need rendered, enabled text and a unique match; native selected options cannot be hidden or disabled, and a selected-label wrapper cannot pick an arbitrary value from multiple inputs. Roleless panel and nested-dropdown detection also use rendered visibility. Existing conservative traffic/challenge checks and explicit destination scope are unchanged.

**Local verification:** the checkpoint 10 selector returned an opacity-zero locale control in the synthetic baseline reproduction. The corrected selector/readback rejects hidden controls, hidden button/option text, hidden and disabled native selections, and preserves visible unique exact options. Targeted locale/crawler suite: 35 passed, 24 browser skips. Full available Node suite: 268/380 passed, 112 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A controlled Chromium fixture is prepared for opacity-zero button/option and hidden native selection, but local Chromium remains unavailable. No actual postal input, delivery operation, account, marketplace, order, payment, Windows runtime or physical build was exercised. Published releases remain unchanged.

## Development checkpoint 10

Delivery confirmation now distinguishes a rendered summary from a layout-visible but transparent or accessibility-hidden control. A summary containing hidden textual evidence cannot verify country, currency or postal code. Explicit conflicting country names, recognized non-BRL currency codes, and conflicting Brazilian CEPs remain unresolved; earlier session confirmation or a saved-panel readback cannot override such current conflicts. Postal readback uses one observation rather than matching a separate, potentially changed header; the legacy confirmation also rejects conflicting Brazilian CEPs. The final product delivery recheck invalidates an explicitly conflicting country. The existing exact-country, exact-postal and BRL requirements remain intact.

**Local verification:** two new synthetic regression groups fail against checkpoint 09: transparent summary was accepted as confirmed and explicit multiple country summaries were indistinguishable from an absent country. Both now pass with hidden-child, competing-country/CEP/currency and rendered positive controls; targeted locale/crawler suite passed 34 with 23 browser skips. Full available Node suite: 267/378 passed, 111 optional/browser skipped, no failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A controlled Chromium fixture tests inherited opacity, conflicting country/CEP and no reopening of the conflicting header, but Chromium is unavailable locally. No real delivery information, postal input, account, marketplace, order, payment, Windows runtime or physical build was used; release assets remain unchanged.

## Development checkpoint 09

Search pagination now requires a rendered, unambiguous navigation control. Hidden or transparent links and buttons, hidden textual fragments, disabled controls, contradictory visible button labels, and form-associated/reset buttons cannot advance discovery. A direct Next link is rechecked against the same route/page/query immediately before navigation. A JavaScript-only Next button is revalidated and bound to that native element rather than clicking a live locator index that could resolve to a different node. The existing route bounds, partial checkpoint recovery and marketplace traffic guards remain in place.

**Local verification:** the original checkpoint 08 browser callback explicitly selected a CSS-transparent Next control in the synthetic DOM regression. The corrected callback rejects transparent and accessibility-hidden controls, hidden labels, form-associated/reset/disabled controls, contradictory label and stale descriptors, while retaining a unique safe button or link. Targeted suite: 2 passed, 26 browser skips. Full available Node suite: 265/375 passed, 110 optional/browser skipped, no failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A controlled Chromium fixture is prepared for actual form ownership, inherited opacity and native element handle revalidation, but local Chromium remains unavailable. No marketplace navigation, account, order, payment, Windows runtime or physical build was exercised. Published releases remain unchanged.

## Development checkpoint 08

Search discovery now ranks only rendered listing and card evidence. Transparent or accessibility-hidden product links are excluded; price and quality fields containing hidden text fragments no longer provide discovery hints. Hidden listing photos are omitted, and malformed or credential-bearing/port-modified listing links cannot create a discovery row. A visible card remains a candidate, not a verified quotation; product-level observation is still required.

**Local verification:** the original checkpoint 07 browser callback returned a discovery record for a transparent product link in the synthetic test. The corrected callback refuses hidden links, prices, reviews and photos, retains the visible counterparts, and emits no fabricated amount. Full available Node suite: 264/373 passed, 109 optional/browser skipped, zero failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A controlled real Chromium fixture is prepared to check inherited opacity and hidden ranking text with no live navigation; local Chromium remains unavailable. No real marketplace search or external resource was loaded in this run; no account, order, payment, Windows runtime or physical circuit was exercised. Published releases remain unchanged.

## Development checkpoint 07

The optional price OCR gate now requires rendered target evidence before taking even a bounded element screenshot. A transparent layout box can expose other pixels; an accessibility-hidden target or container with a hidden textual price fragment also remains unresolved. The conservative overlay, private-control, challenge, size and ambiguity checks remain in place. Only the existing allowed local price-crop path is affected; OCR remains a display hint, never a verified pack or delivered price.

**Local verification:** an isolated synthetic regression reproduces the old gate sending a transparent target to a mock screenshot and OCR and returning a BRL hint. The new gate refuses transparent targets, accessibility-hidden targets and hidden child text before either mock is invoked, while a rendered matching mock still produces one bounded hint. The targeted product/OCR suite passed 4 tests, with 9 optional/browser skips. Full available Node suite: 263/371 passed, 108 optional/browser skips, zero failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A new controlled real Chromium fixture covers transparent ancestor, target and child cases; Chromium and optional actual OCR inference remain unavailable locally. No actual page pixels, marketplace, account, order, payment, Windows runtime or physical build was used. Published releases remain unchanged.

## Development checkpoint 06

Product observation applies the same rendered-evidence principle before reporting monetary values or pack/stock evidence. A transparent current-price node, shipping/tax/total node, selected marker or a readable-looking container with a hidden textual descendant no longer produces a confirmed observation. The exact browser callback is independently testable. The collector revision advances to 5 so previous product observations can be revisited on the next requested quote; no cached history is erased and no automatic marketplace refresh was performed.

**Local verification:** the original checkpoint 05 product callback returned the matching BRL price from a CSS-transparent node in an isolated synthetic evaluator test. The corrected callback refuses transparent and hidden-child price, shipping, tax, total, pack count, stock and selected markers, while preserving the fully rendered counterpart. Full available Node suite: 262/369 passed, 107 optional/browser skipped, no failures, plus 15 analytical software/model checks. Repository checks and deterministic offline build passed. A separate real Chromium fixture checks ancestor and descendant opacity with actual DOM; Chromium remains unavailable locally. Search-card speculation and OCR are separate paths, not qualified by this test. No live marketplace refresh, purchase, payment, Windows runtime or physical build was performed. Published releases are unchanged.

## Development checkpoint 05

SKU selection and both assisted-cart add paths now reject DOM controls that have layout boxes but are not rendered to the operator (including opacity-zero ancestors and accessibility-hidden controls). A visible container with hidden textual descendants cannot establish the variant or pack price. The one-pack input and native add button also require rendered evidence. If the browser cannot establish this visibility, the action remains pending; no price is inferred and no cart action is authorized by these checks alone.

**Local verification:** two regression groups fail against checkpoint 04 (a visually hidden matching price permits a mock add, and a transparent selected SKU is treated as evidence). Both pass after the fix, including hidden label text, quantity and button scenarios and the valid visible mock case. Targeted tests: 17 passed, 3 skipped. Full available Node suite: 261/367 passed, 106 optional/browser skips, zero failures, plus 15 analytical software/model checks. Repository checks and offline build passed. A controlled Chromium fixture checks opacity-zero ancestors and accessibility-hidden controls, but the browser remains unavailable locally. This is not general visual verification of arbitrary marketplace markup. No live cart click, account, order, payment, Windows runtime or physical build was exercised. The published release is unchanged.

## Development checkpoint 04

The legacy assisted cart command now uses the same guarded visible evidence check as the desktop review. Previously a matching URL and price alone could permit a click with no observed selected SKU or quantity. New exports contain a separate exact variant field; older display-name-only plans remain readable for manual review but cannot send an add click. A single explicitly authorized pack requires a unique selected SKU matching the structured variant, an observed quantity of one, the exact BRL price, and a unique safe native add button. The evidence is checked again before the click; form-associated/disabled controls, changed selections, duplicate prices, challenges and denials fail closed. The legacy sequence observes marketplace denial responses and does not continue to another listing while a challenge or refusal remains. No payment, order, removal or implicit confirmation path was added.

**Local verification:** two regression groups fail on checkpoint 03's old legacy helper (price-only click and traffic/challenge bypass). Both now pass on isolated mocked evidence, including a single valid mock click and refusal of wrong/missing/changing SKUs, wrong/missing quantity, duplicate/changed price, wrong/disabled/form-associated controls and blocked pages. Targeted cart/checkout suite: 5 passed, 2 browser skips. Full available Node suite: 259/364 passed, 105 optional/browser skipped, zero failures, plus all 15 analytical software/model checks. Repository checks and regenerated offline dashboard passed. Controlled Chromium tests include legacy SKU/quantity and structured JSON export; the browser remains unavailable locally. No live cart, marketplace account, purchase, payment, Windows runtime or physical circuit was exercised. Release assets and gateway remain unchanged.

## Development checkpoint 03

Coupon comparison and final delivered-budget review now use the same exact integer-cent reconciliation rule. An incomplete baseline prevents any coupon field change; no attempt is recorded for that untouched code. After an attempt, neither a success banner nor an apparent saving can classify a result as applied when subtotal, shipping, tax or total is unknown or inconsistent, or when the basket/shipping/tax basis changed. Pending results stop the sequence. A fresh success banner can still confirm a same-price replacement when both summaries reconcile on the same basis; a valid weaker coupon can have a higher total without being mistaken for a different delivery condition. Explicit zero charges are supported. No change to the user's required confirmation, site-block handling, cart mutation, order or payment restrictions.

**Local verification:** the checkpoint 02 decision function reproduces the new regression (fresh success with unknown shipping previously returned applied); both new pure classification tests now pass, including missing tax, inconsistent totals, changed delivery, contradictory notices, same-price confirmation and a weaker valid coupon. The targeted suite passed 8 tests with 7 browser skips. Full available Node suite: 258/362 passed, 104 optional/browser skipped, no failures, plus all 15 analytical software/model checks. Repository checks and offline build passed. Added controlled Chromium tests cover an untouched incomplete baseline and stopping before the next coupon on ambiguous charges; local runnable Chromium remains unavailable. No real account, marketplace, cart operation, coupon application, purchase, payment, Windows runtime or physical circuit was exercised; no release change.

## Development checkpoint 02

Checkout summary evidence now retains the surrounding visible context before accepting nested numeric rows. A promotion such as “Free shipping” in a block followed by “over BRL 50” in another block is not proof of a zero fee, and “Total BRL 10.00” followed by “per month” is not a complete order total. English, Portuguese and Spanish conditional amounts stay unresolved; other separately scoped, unambiguous rows retain their values. Definition-list labels and values are read together once, including nested qualifiers. A conflicting group does not become valid just because another row repeats the same amount. Raw page text remains in the browser, and only the original five integer-cent/null fields are returned.

**Local verification:** three of four new regression groups fail against checkpoint 01's original evaluator; all four pass against this checkpoint using the actual serialized evaluator in an isolated synthetic DOM harness (not browser layout). The targeted checkout suite passed five tests, with five browser tests skipped. The available full Node suite passed 256/359 tests (103 optional/browser skips, no failures), plus all 15 analytical software/model checks. Repository checks and deterministic offline build passed. The additional real Chromium DOM fixtures are available for CI; local Chromium remains unavailable after the earlier official download failure. No real account, marketplace, cart mutation, coupon application, purchase, payment, Windows runtime or physical circuit was tested. The release and gateway remain unchanged.

## Development checkpoint 01

Manual lot estimates no longer accept a delivered total that is lower than the merchandise after explicitly applied discounts plus known shipping and taxes. For example, BRL 10 merchandise + BRL 3 shipping + BRL 2 tax cannot be reported as a verified BRL 11 total. An imported/current manual conflict stays pending at the BRL 15 known lower bound; its contradictory delivered amount is not exported as verified. The manual form rejects the contradiction before saving and the advanced optimizer rejects the inconsistent lot. Explicit zero fees remain valid, missing charges remain unknown, and a higher explicit delivered total may include other unitemized charges. An applied discount requires an explicit integer amount, including an explicit zero; stale shipping discounts do not apply to another destination or repeated-pack estimate.

**Local verification (checkpoint source):** 69 focused quote/optimizer tests passed, including the demonstrated contradictory total, one-cent boundary, incomplete fees, valid applied discounts, explicit zero, malformed amounts and technical monetary bounds. The full available Node suite passed 252/354 tests (102 optional/browser skips, no failures), plus all 15 analytical software/model checks. The controlled dashboard form regression is prepared for Chromium; this cloud environment has no runnable Chromium and its official Playwright download returned HTTP 403. No real marketplace, account, order, payment, physical circuit, Windows installation or DAW behavior was tested. The published 4.0.1 ZIP and tag remain unchanged; a local packaging check reuses only its SHA-256-verified unchanged Windows x64 gateway, not a new gateway build.


# DIYexpress 4.0.1

## Print a shopping list

Choose **Export → PDF / Print**. The compact A4 layout keeps part names, quantities, variants, clickable listing links, prices and outstanding checks together. Longer lists use tighter rows and continue on the next page. Use the dashboard for detailed evidence and the CSV for line data.

## Recheck a partial quote

Close the previous version, make a backup and follow the [upgrade steps](install.md#upgrade-an-existing-installation-in-place). Run **Quote** again for fresh selections. In a cached search a price for a different selection remains a lead. **Review price** lets you enter the checked variant and actual quantity per pack. The app will not fill in a guessed quantity.

For a single required unit, a selected BRL variant with a matching value and consistent fixed count in the listing and heading can contribute a provisional merchandise estimate. A selected board size, wire length and gauge, or solder weight can also support a minimum of one sale unit. These estimates require pack review. They do not establish a unit price, availability, delivery, technical compatibility or eligibility for cart actions. A complete quote with observed packs takes priority. Read the destination warning before relying on delivery costs.

## Verification and limits

- Offline replay of a seven-part PCB filter with a BRL 150 cap retained two priced lines with pack evidence (BRL 31.13) and added two estimates requiring review (BRL 26.59). Three prices, delivery and the remaining balance were unresolved. The replay used private observations outside the package.
- Controlled Chromium pages exercised independent material selectors, a long resistor list, shorthand potentiometers, duplicate labels and incompatible solder paste. The quick view, manual review, diagnostic JSON, CSV and print output were checked locally.
- The locally assembled Windows candidate used the unchanged x64 mobile gateway from the published 4.0.0 ZIP. Local Linux tests cannot validate an installed Windows Chrome session. No live marketplace, account, purchase, physical assembly or checkout was tested for this patch.

## Previous release 4.0.0

## Review a complete purchase

Use **start DIYexpress.cmd**. Choose a device or kit, assembly and budget. The desktop [cart review](checkout.md) supports manual sign-in, explicitly authorized additions and one coupon per line. Check the active delivered total before purchasing. No orders or payments are submitted.

A manual delivery confirmation no longer loops when the store hides the postal code. Unverified delivery remains pending. The collector preserves completed work on store blocks. The quote compares compatible baskets and retains lower-cost options. Desktop and paired browsers share budget changes and results. Optional engines migrate to reusable local storage.

## Verification and limits

- Controlled Chromium pages reproduce the 0/7 failure after a manual challenge, late localized headers, incorrect variants, unavailable products, delayed traffic notices, HTTP 429, recovery and a simulated coupon list. The BRL 250 boundary includes shipping, taxes and the applied discount.
- The 12 presets run in PCB and prototype modes. Simulated Loaded RC Ladder merchandise costs BRL 53 for nine part types under a BRL 200 cap. Delivery is pending. No live AliExpress price, checkout or Windows user account was tested.
- Linux qualification includes native Rust contracts, local OCR and CPU vision, MCP, optional-tool migration, ZIP extraction, paired loopback access and shutdown. The [CI matrix](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml) runs Windows and Linux. Verify the exact Windows artifact with `python scripts/verify-package.py path/to/DIYexpress-4.0.0.zip` at the release commit after installing the locked src dependencies.
- Browser checks use fixtures. A mobile viewport does not establish physical phone connectivity. Bounded search does not guarantee a global optimum. Marketplace changes, locked coupon fields and incomplete summaries may require manual review.

[Install and upgrade](install.md) · [Test checklist](test-checklist.md) · [Recovery](browser-stability.md) · [Changes](../CHANGELOG.md)

---

# DIYexpress 3.9.0

- Single launcher: desktop and local private browser preview share one collector and progress.
- Destination, variant and pack-price evidence: visible controls, exact selections, bounded optional local OCR hints, explicit pending states.
- Stop on access denials, retain partial results and recover only when access is restored.
- No third-party service or product API is required.

## Verification

The Windows package includes the Rust gateway. Windows/Linux CI and controlled browser checks validate software behavior, not live marketplace coverage or actual component authenticity. Real mobile devices require a separately configured trusted private HTTPS connection. Check the paired browser, country and postal status, actual selected variant and pack price before buying.

[Install](install.md) · [Mobile access](mobile-access.md) · [Checklist](test-checklist.md) · [CI](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)

---

# DIYexpress 3.8.0

- Optional private Rust gateway and mobile PWA. The existing desktop launcher remains the default.
- More robust AliExpress locale menu recognition: flag-only header, exact postal suggestion, verified country and BRL, privacy-minimized diagnostics.
- Responsive quick quote, slower idle polling and safe status reconnection; aligned optional installer and terminal.

## Verification

The gateway supports a local browser preview without opening a public port. See [mobile access](mobile-access.md) for pairing and private HTTPS setup. Real iOS/Android over trusted HTTPS and live marketplace availability require separate user-side verification. Controlled tests do not prove live marketplace prices, shipping or product authenticity.

[Build and tests](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml) · [Checklist](test-checklist.md) · [Changelog](../CHANGELOG.md)

---

# DIYexpress 3.7.0

## What's new

- **Safe search recovery:** stop on unusual-traffic warnings or HTTP 429, keep completed results, and resume the pending checkpoint only after store access has returned. Browser sandboxing retained.
- **Optional tools:** persistent installer, automatic status checks and D diagnostic export. Updated OCR and local vision dependencies; existing verified models are reused.
- **Clear diagnostics:** successful and failed tasks, live stop reason and fresh export; no stored postal codes or credentials.
- **Repository:** MIT license, third-party credits, documented in-place upgrades, updated Windows CI and verified ZIP.

## Verification

270 integrated software tests passed on Linux, zero failures and one intentional Windows-only skip; four additional MCP SDK tests and 15 ideal-model checks passed. A clean optional installation and a simulated 3.6-to-3.7 in-place upgrade both passed, including checksum-preserved local state and model reuse. All three optional production audits reported no known vulnerabilities at preparation time. The real 3.6 Windows test completed all 13 audio Drone discovery queries before AliExpress blocked product inspection; a complete delivered quote is not yet established.

[Install and upgrade](install.md) · [Test checklist](test-checklist.md) · [Changelog](../CHANGELOG.md) · [Build and tests](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)

---

# DIYexpress 3.6.0

## Browser startup repair and completed study modules

The prior real Windows Drone audio preset test opened Chrome at about:blank but failed before the first of 13 queries with a generic Chrome error. The screenshot is evidence of a pre-query connection failure, not of an exact hidden cause. This version first establishes a managed private persistent Playwright connection, with the existing isolated CDP startup available as a classified fallback when allowed. The dashboard and terminal report the connection transport, stage and sanitized error code. Existing marketplace access controls remain intact; no personal browser profile or bypass.

- Clearer labels, topology, signal source, active/passive operation, supply and circuit source for all 12 audio equipment presets.
- Optional native local Tesseract OCR, ZXing barcode/QR, and pinned CLIP CPU visual triage. Selected variant photos are loaded only by exact locally observed listing/variant/date; local PNG/JPEG upload is available. Engine output is uncertain evidence, never a physical or authenticity guarantee. Uninstalled engines do not fetch images. Decoded links are not followed.
- Native [KiCad CSV/XML BOM and InvenTree interchange](kicad-inventree-interchange.md), preserving nominal quantities and source metadata; incompatible or unresolved identities remain pending. Four local export mapping CSVs, no remote writes.
- Expanded deterministic agent and [optional official MCP SDK adapter](mcp-sdk.md), modern and legacy stdio. Optional visual lookup requires an explicit flag or live-search opt-in. No arbitrary paths or URLs, purchases, account credentials, paid inference or hidden marketplace APIs.
- `start DIYexpress.cmd` and opt-in `Install optional tools.cmd`; core ZIP remains lightweight. Optional model files and dependent runtimes are downloaded only when selected; after installation, image inference is local. [OCR](visual-evidence.md) and [CLIP](visual-triage.md) document the fixed assets and their limits.
- [Full deep study follow-through](deep-study.md).

## Verification and limitations

Local integrated run: **257 software tests passed**, zero failures; one Windows-installed-Google-Chrome test intentionally skipped on Linux and included in Windows CI. Four additional official SDK subprocess tests passed, plus 15 independent analytical checks. All 12 presets were exercised in both PCB and breadboard modes (24 local dashboard flows); the production managed Chromium path completed the Drone preset's 13 controlled discovery queries. Actual OCR/QR decoding and CLIP CPU inference passed on synthetic images, including offline inference checks.

Controlled Chromium exercises actual managed browser startup, primary/fallback connection, and all 13 Drone audio BOM discovery terms. The 12 selectable equipment presets also pass the actual local dashboard/controlled search entrypoint, with original BOMs retained. Actual local OCR and barcode decoding on synthetic images and CPU CLIP inference were tested; CLIP category similarity can be wrong and must not determine component suitability. No live AliExpress success can be claimed from the cloud: the store previously returned ERR_EMPTY_RESPONSE. The user still needs to retest Windows with their own local Google Chrome and real marketplace photos and prices. No personal photos, diagnostic files, postal data, model binaries or optional npm installations are included in the base ZIP.

---

# DIYexpress 3.5.0

## Evidence-driven research and buying plan

- **Three pages, three champions:** collect visible listing observations from up to three results pages per required part, deduplicate, rank by relevance, nominal and observed quality/price, inspect at most nine finalists. A page may contain fewer suitable offers; no extra pages are silently assumed. On access denied, keep partial observations and stop.
- **Actual variant:** localized SKU groups, exact nominal, pack-only fixed-title controls, dimensions, solder mass and wire gauge/length; ambiguous variants require review. Observe public description, specification pairs, rating, count, seller and selected-variant photo when available. Stock refers only to explicitly observed available packs for the exact selected variant, not sold quantity or a purchase limit.
- **Best build, not cheapest component:** compare total outlay for purchase packs, surplus, compatible nominal requirements and quality evidence. Exclude industrial-size packs, explicit conflicts, insufficient observed inventory or representative poor reviews from automatic recommendations. One distinct reserve is available when eligible, not added to the total. No guaranteed authenticity or physical performance.
- **Adjust the budget:** optional complete BRL ceiling including R$0, blank has no ceiling; per-part ceilings and compatible alternative switching reuse collected offers. If a complete quote cannot fit, retain the most coverage within the cap and report missing parts and the lowest complete estimate found, when available. Unknown delivery is excluded.
- **Simple, graphic results:** quote coverage and budget bars, primary/reserve with whole-pack and per-unit cost, linked photo evidence, listing description and matching options when observed. General photos are labeled; where no exact SKU permalink is observed, use the actual listing and indicated variant rather than inventing a URL.
- **Diagnostics:** privacy-minimized JSON report with search progress, read/selection status, evidence counts, variants, quote diagnostics and missing types. No raw postal code, login, cookies, browsing data or local account records. Review report before sharing.
- **MCP/CLI:** [local agent tools](mcp.md) provide deterministic project BOM, quote, evidence and export, with optional managed live search, status, manual resume and cancel. Legacy MCP stdio; compatible hosts can connect local or hosted LLMs, without requiring a paid provider for the dashboard. No arbitrary file access, orders, cart, payments or CAPTCHA bypass.
- **English project:** filenames, ZIP launcher, dashboard, source, docs and terminal output standardized. EN/PT-BR/ES still selectable in the interface. Previous releases and local data are preserved.

## Verification and boundaries

223 integrated software tests passed in Node.js and Chromium, zero failures or skips; 15 independent analytical checks passed. The controlled full Loaded RC ladder test exercises all nine part types through the localized SKU reader and quote engine. Regression cases cover partial pagination on HTTP 403, non-BRL currency rejection, explicit stock evidence, manual swaps, global and per-part limits, diagnostics exports, MCP transport, and legacy local-state migration.

The real 3.4.1 Windows diagnostic showed all nine queries returning listings, 94 distinct advertisements and 32 readable product prices, but only one of nine part types priced with an unsuitable 5,000-piece capacitor lot. Replaying that private observation through the corrected quote engine provides three provisional estimates, a subtotal of BRL 52.75, and related listings for all nine types; it cannot establish the price of an unselected SKU. The full nine-part Loaded RC ladder flow is also exercised in controlled Chromium fixtures with exact variant choices. A normal cloud request to the live marketplace still returned `net::ERR_EMPTY_RESPONSE`. Actual local marketplace layout, availability, selected-variant prices and delivery must be confirmed through a fresh live run. No real user diagnostic file or private information is in the release. No physical assembly validation or purchase was performed.

See [3.5 sourcing and visual evidence deep study](deep-study.md) for source-backed integration decisions and optional local visual adapters. See [installation](install.md), [local MCP](mcp.md), and [Changelog](../CHANGELOG.md). Extract the complete ZIP and launch **Start DIYexpress.cmd**. Preserve your earlier local state separately; no prior release was overwritten.

---

# DIYexpress 3.4.1

## Live-search and destination hotfix

- Shared path-safe search URL generator for both the crawler and product search links. Decimal specifications stay intact; fraction and separator handling avoids encoded slash in the route. The 6.35 mm mono jack search no longer includes a redundant fractional inch fragment. Resistor searches use 0.25 W instead of 1/4 W.
- Recognize HTTP 404 and AliExpress error-page redirects before looking for country/postal controls or login. A not-found task is counted once and the remaining quote continues; it is not misclassified as human destination verification.
- Brazilian CEP inputs auto-format eight digits with a dash and a numeric keyboard; other destinations keep their international postal text. No raw postal code is persisted or reported.
- Support the visible EN/BRL destination panel, including country and currency selection, exact CEP dropdown suggestion, store-driven state/city completion and Save. Verify saved country, postal code and BRL; do not click mismatched suggestions, guess state/city, or use undocumented endpoint calls. If not confirmed, request manual intervention. Same-session destination proof is invalidated by an explicit contradictory country.

All 3.4.0 equipment, PCB/breadboard, quality comparison, exact SKU and advanced workflows are retained.

## Verification and limits

169 local software tests passed, zero failed or skipped, plus 15 analytical model checks. Real controlled Chromium reproduces the visible destination form, exact suggestion selection, no-selection/no-save on mismatch, roleless menu, manual resume, conflicting country, route 404 handling and automatic CEP mask. A normal cloud request using the corrected public search URL returned `net::ERR_EMPTY_RESPONSE`; successful interaction with the real store and live prices still need verification on the local machine. No user postal code, account details, or private diagnostic files were included.

[Installation instructions](install.md). Extract the complete Windows ZIP into a separate folder, open INICIAR.cmd, and verify SHA256SUMS.txt.

---

# DIYexpress 3.4.0

## Integrated update

- **Physical assembly:** built-in single-equipment quotes default to a soldered universal isolated-pad perfboard, wire and solder. Breadboard prototype remains selectable. The source-traced electronic BOM is unchanged, and previous breadboard stock/kit and imported BOM identities remain intact. [Assembly and compatibility guide](references/assembly-3.4.md).
- **Search intelligence:** precise electronic-part queries and bounded relevance shortlist prioritize target family, nominal value, requested through-hole form and visible quality evidence. Only a uniquely identified compatible visible SKU control is selected; ambiguous or multi-axis variants are left for review. No cart or checkout interaction.
- **Complete quote:** compare exact nominal/physical requirements, coverage, confidence, seller evidence and cost using a bounded deterministic portfolio search. Actual visible product rating, review count and sold/order counts (including explicit lower bounds) and seller metrics are separated. Reviews are not proof of authenticity. Unavailable evidence remains unknown. No assumed combined shipping.
- **Useful pending results:** exact BRL per-lot prices retained as listing evidence; title-derived pack counts with exact variant are provisional only. Real related listing images and URLs, reasons for unresolved price/quantity/specification, and a compact Review price flow provide a manual alternative. Unknown prices never become zero.
- **Destination and browser:** manual intervention alert for unverified country/postal code, in addition to CAPTCHA/login, with same-page resume and no bypass. Reuse isolated browser's initial blank tab.
- **Interface:** aligned header controls on desktop/mobile, translated footer and new app-owned messages, grouped 12 equipment options, English/PT-BR/Spanish, real progress, CSV/printable PDF, advanced kits, inventory and existing integrations retained.

## Verification and limits

Local: 158 software tests passed, zero failures/skips, plus 15 analytical model checks. Coverage includes Chromium desktop/mobile, loopback server, exact controlled SKU selection, ambiguous SKU rejection, destination pause/resume, quality evidence normalization, whole-BOM comparison, old inventory migration, manual price confirmation, categories, languages, CSV and printable PDF. Regression fixtures address observed pricing/lot and destination issues without embedding private operator data. A normal unauthenticated cloud marketplace search returned `net::ERR_EMPTY_RESPONSE`; successful live quoting with current prices and delivery is not claimed. A universal PCB is not a designed/fabricated custom PCB. No physical circuit test or purchase was carried out. Current availability, original manufacturer identity and checkout costs need confirmation.

## Install

[Installation and verification](install.md). Extract the entire Windows ZIP in a new folder; open INICIAR.cmd. Choose equipment and build type, country/postal code, then Find parts & quote. Check SHA256SUMS.txt. No need to install Circuit2DSP; the integration remains roadmap-only.

---

# DIYexpress 3.3.1

## Changes

- Group equipment options in the existing quick and advanced dropdowns: **Synths & oscillators**, **Rhythm & sequencers**, **Effects & mixers**, **Filters & resonators**. Imported custom equipment appears in **My circuits**. All twelve built-in equipment models remain available; canonical IDs, BOMs, quote flow and A–E kits are unchanged.
- Category labels are localized in English, Brazilian Portuguese and Spanish. Advanced search now matches categories as well as equipment names. Language changes, selection, custom imports and saved state preserve the correct equipment.
- The optional AliExpress offer JSON import rejects conflicting URLs, mismatched IDs and unsafe numeric precision. The importer is explicitly AliExpress-only; it does not claim domestic or other marketplace comparisons.

## Verification

120 software tests passed locally in Node.js and Chromium, zero failures/skips, including category coverage, mobile layout, translations, category search, custom import and reload, real loopback quote progress, controlled CAPTCHA and CSV/PDF. The 15 analytical checks also passed. No live price or physical circuit validation was performed in this patch.

[Installation and verification](install.md). Extract the full ZIP, run INICIAR.cmd and use the existing equipment selection menu. Check SHA256SUMS.txt from the same release.

---

# DIYexpress 3.3.0

## Changes

- Real search progress with discovered-query and inspected-listing counts, current task, failures, and a determinate percentage only when the task queue is known. The Windows terminal also reports progress.
- CAPTCHA, login and other human verification pause the crawler and display a persistent, localized Action required notice. Complete the requested verification manually in the store browser, then select Resume; Cancel stops the search. No block or verification bypass.
- Every new one-equipment quote requests a fresh search, with current destination evidence required for observed delivery totals. Multiple packs, delivery changes, or multiple cart lines remain provisional, rather than reusing stale or single-pack checkout totals.
- Compare complete-pack outlay on comparable cost bases, prioritize reviewed/live evidence over provisional imports, show alternative offers and separate merchandise estimates from delivered evidence.
- Three source-traced passive circuit examples added (12 independently selectable equipment entries). Existing A–E workbench and nine experiments unchanged; [catalog sources and physical requirements](references/catalog-3.3.md).
- Export CSV with variant, quantity, seller, confidence, estimate, listing/search and image URLs; save printable PDF using the browser's PDF / Print control. No postal code included.
- English default, Brazilian Portuguese and Spanish selectable; country and optional postal code editable. BRL requested, other currencies not converted.

## Evidence and limits

117 software tests passed locally on Node.js/Chromium Linux (zero failed or skipped), including real browser desktop/mobile, the loopback API, controlled CAPTCHA pause/resume, progress, blocked states, CSV downloads and PDF rendering; 15 analytical software/model checks passed. See [mobile progress](screens/quick-progress.png) and [verification alert](screens/quick-attention.png), both from controlled test fixtures, not real store results. A live unauthenticated marketplace search using the collector's page reader returned `net::ERR_EMPTY_RESPONSE` in the cloud environment; no live price, availability or delivered total was verified. No physical circuit assembly/measurement or order/payment performed. The [Circuit2DSP integration](circuit2dsp-integration.md) remains roadmap-only.

## Install

[Installation and verification](install.md). Extract the complete ZIP, then launch INICIAR.cmd. Verify SHA256SUMS.txt; use Painel.html directly for offline use. Only indicative prices and unverified links are displayed until actual evidence is available.

---

# DIYexpress 3.2.0

## Changes

The default experience is a single-device quote: choose equipment, select the delivery country and optional postal code, then request a quote. Results show required parts and indicative costs without exposing advanced configuration first. Advanced mode retains the full workbench, inventory, custom BOMs, A–E projects, seller comparison and kit optimization.

The standalone offline dashboard remains available. English is the default, with Brazilian Portuguese and Spanish options. The requested display currency remains BRL; other currencies are not silently converted. Destination application is verified through visible marketplace controls, and unresolved settings remain explicit.

## Install and verify

[Installation instructions](install.md). Extract the whole Windows ZIP and run INICIAR.cmd, or open Painel.html for offline use. Select an equipment preset, choose your destination, and request a quote. Review its parts and pending prices; check Advanced mode separately. Compare the ZIP against SHA256SUMS.txt from the same release.

## Evidence and limits

Local verification: 96 software tests passed, zero skipped or failed, plus 15 analytical audio checks. This includes desktop/mobile Chromium, a real loopback server and a controlled seller listing to verify the one-click path. The offline screenshot displays pending prices, not fabricated offers. Controlled listings and screenshots are examples, not live offers or measurements. No automatic checkout, payment, CAPTCHA bypass or fabricated prices. No physical validation. Postal codes are optional and are not persisted.

---

# DIYexpress 3.1.0

Equipment mode for a single audio build. Choose a preset circuit or import the complete Circuit2DSP bill of materials. Enter actual stock, search and quote missing parts, and inspect listings before recording offers. Indicative quotes compare the outlay for complete packs per part type (not a global search over mixed kits). The existing cart optimizer considers reviewed offers and mixed sets. When prices are unavailable, the interface preserves the partial subtotal and never invents a cost. Listing images come from offers; other drawings are illustrations. Imported values require manual review.

English is the default language; Portuguese and Spanish are also available in the interface. Destination country is editable globally (Brazil by default), with optional Brazilian CEP or international postal code. BRL is the requested currency; non-BRL prices remain unresolved, never converted or mislabelled. Destination settings are attempted only through visible marketplace controls, and unconfirmed settings are labelled unresolved.

Local validation: 94 software tests passed (real Chromium, desktop and mobile; zero failures and zero skipped) and 15 analytical checks. No physical validation or live quote in this round.

No automated purchase, payment authorization, block bypassing, invented tax estimate or guarantee of availability. Tests using fictional listings verify the logic, not real offers. Postal codes are optional and never persisted.

---

# DIYexpress 3.0.0

## Changes

Kit workbench with direct component counts, stock, shortages and surplus; configurable budget from R$ 0 up to the technical limit of R$ 10 billion; Brazil/BRL, optional session-only CEP, metrics and history; seller comparison and Circuit2DSP circuit/BOM import.

## Install and verify

[Instructions](install.md). Extract the entire Windows ZIP and run INICIAR.cmd. Without Node.js or Chrome, open Painel.html to work offline. Verify SHA256SUMS.txt from the same version.

## Evidence and limitations

- The v2 history remains in Git and in its public releases.
- A real public browser search for CD40106BE DIP14 on 2026-12-30 returned HTTP 403 (Site Unavailable); no real listing collection occurred in that environment, and no bypass was attempted.
- 82 automated tests passed on Node.js/Chromium Linux, zero failures and zero skipped; 15 analytical software/ideal-model checks passed.
- Software tests use controlled pages and synthetic data, distinct from real offers. Photos only appear when collected from listing sources; illustrative images are identified. Circuit and cart screenshots use synthetic test data, not live offers.
- No actual checkout or physical circuit assembly was performed. No order, payment or cart change was made.
- CEP is optional and not persisted; address controls depend on the store and must be verified.
- Calculation and combination-search limits are technical. If the search is bounded, the dashboard reports that the solution is approximate and does not promise a global optimum.

The repository and releases are public with the owner's authorization. Organization and checks follow the mdmarinato-template standard. Do not publish local state or credentials.
