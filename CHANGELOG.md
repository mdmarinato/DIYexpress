# Changelog

## 4.0.2

- Windows R6 verifies saved postal choices after manual challenges, keeps shipping and taxes tied to the selected variant and quote, and checks visible basket lines and split Brazilian taxes. Adds per-part review, estimate history, connection recovery and optional verified portable downloads.

- Bind coupon controls, check fresh affirmative notices and stop comparisons when the order changes.
- Keep visible delivery charges separate from product prices. Preserve selected pack evidence, SKU dimensions, country, postal, currency and seller-total checks.
- Stop on refused network tunnels without automatic retries. Preserve progress and leave unsupported amounts pending.
- Fix phone logout. Keep normal inventory, preferences and prior offers separate from the temporary phone test.
- Add an optional read-only check for up to two public catalog listings. Neither diagnostic mode falls back to the normal dashboard if dependencies are missing.
- Keep the gateway private. See [verification and limits](docs/release.md#verification-and-limits) for the physical device and live marketplace status.
- Verify both platform ZIPs against Git and test the bundled runtime in standard and phone-test modes.

## 4.0.1

- Print compact A4 shopping lists with clickable links, an explicit review status and intact part rows. The seven-part filter fits on one page.
- Recognize exact wire gauge and length, solder mass with a selected diameter, and linear B100K shorthand. Keep ambiguous selections out of the quote.
- Separate missing prices, unmatched variants and missing pack quantities. Mark one-sale-unit estimates for manual review and block cart actions until reviewed.
- Keep incomplete totals and remaining budget unknown. Improve printed contrast, CSV warnings and destination diagnostics.

## 4.0.0

- Add desktop cart review with manual login, one confirmed pack at a time, a plain-text coupon prompt and sequential visible-field checks. Compare the reconciled order total plus extras to the budget. No automated orders or payment.
- Fix the repeated destination prompt after CAPTCHA. Resume with pending delivery when the saved summary cannot be verified.
- Retain per-page price and quality candidates, compare complete alternatives and preserve affordable kits under bounded search. Improve SKU, unit-price, stock, specification and selected-photo checks. Keep display-only prices out of cache-only MCP estimates.
- Stop on late traffic blocks, recognize additional localized robot and 404 pages and resume canonical paginated checkpoints. Reject stale workspace writes from a second device.
- Keep one Windows start command. Retire only recognized unmodified mobile shortcuts. Migrate compatible optional tools to per-user storage, with portable mode, versioned checksums and dependency audits.
- Bring kit selection and complete alternative baskets into quick quotes. Keep the existing desktop and paired browser on a shared collector. Improve reconnection and final-budget visibility.

## 3.9.0

- One desktop launcher and private Rust gateway share a single collector, with safe gateway restart and synchronized active quote progress.
- Verified variant/pack evidence is required for automatic quote amounts; listing prices and OCR-only observations stay reviewable and pending.
- More robust country, postal and currency selection through visible controls; pause immediately on explicit marketplace access denial and preserve checkpoint.
- No external product API or paid service required.

## 3.8.0

- Optional, private Rust gateway and installable browser PWA for mobile and desktop; pairing, narrow routes, exact origin checks, public-only offline shell, remote connection recovery and revision-based catalog sync.
- Flag-only AliExpress destination menu, scoped unlabeled CEP dropdown search, exact postal suggestion selection, BRL and saved-country verification, and privacy-minimized locale diagnostic stages.
- Aligned installer status columns, compact terminal status, touch-friendly controls and safe-area spacing.
- Existing desktop entrypoint retained; the Windows package includes the optional gateway.

## 3.7.0

- Stop immediately on AliExpress unusual-traffic dialogs (including visible store-owned frames and HTTP 429); preserve partial listings, completed product checks and a resumable checkpoint. Never retry a block automatically, rotate proxies or scan a verification QR.
- Distinguish successful and failed tasks in live progress; classified stop reasons in CMD, dashboard, MCP and fresh local diagnostics. Resume a blocked checkpoint only after the operator confirms access has returned.
- Enable Chromium sandboxing for visible marketplace sessions and on Windows; retain isolated managed startup and classified fallback.
- Persistent optional tools menu verifies installed versions, model/asset integrity and runtime imports; labels OK, missing, incomplete or update, skips verified installations, supports retry and D to export local debug JSON.
- Update optional OCR to Tesseract.js/core 7.0.0 and visual triage to Transformers.js 4.4.0, Sharp 0.35.6 and ONNX Runtime 1.31.1. Keep the exact pinned model revision. All three optional production dependency audits returned no known advisories at release preparation; local vision requires Node 22+.
- Exercise installation from a clean ZIP, Windows menu/launcher and dependency audits in CI; document in-place upgrades without losing state or unnecessarily downloading the pinned model. Add MIT licensing and consolidated third-party notices without relicensing upstream dependencies. Keep previous releases intact.

## 3.6.0

- Recover managed browser startup using a fresh persistent Playwright connection, then an isolated CDP fallback for eligible startup failures. Never bypass a policy denial; expose safe diagnostic stages/codes.
- Explicit names, topology, supply, signal source and reference for all 12 audio circuit presets; canonical BOMs and saved IDs preserved.
- Optional local Tesseract OCR and ZXing QR/barcode decoding, exact observed selected-variant PNG/JPEG or local upload, bounded bytes/pixels and provenance; no decoded link actions.
- Optional pinned CLIP CPU visual triage using Transformers.js; verify assets, no network inference, no authenticity or specification claim.
- KiCad CSV/XML native BOM import and reviewable InvenTree parts/inventory/manufacturer/supplier CSVs; preserve identities, unresolved conflicts and DNP.
- Optional official MCP SDK adapter plus bounded visual/CAD/inventory tools in the existing local agent. No mandatory provider, model or API account.
- Lowercase `start DIYexpress.cmd` as requested, separate opt-in setup launcher, English documentation.


## 3.5.0

- Three-page, three-finalist-per-page research funnel, deduplicated and bounded, with visible progress and strict stop on marketplace blocks.
- Match localized, exact SKU controls; compare whole-pack cost, surplus, specifications, visible ratings, sales, reviews and availability. Exclude excessive packs, clear incompatibility, explicitly inadequate stock and poor observed reputation from automatic choices.
- Primary and distinct reserve offers; show selected-variant photos only when observed, otherwise identify general photos or illustrations. Correct listing links and variant labels, never fabricated deep links.
- Set or revise the global or individual-part BRL ceiling, choose another eligible offer and recalculate existing research without rerunning the crawler. Show coverage and budget usage.
- Export a privacy-minimized diagnostics report and improved CSV/PDF; local deterministic MCP/CLI agent with optional bounded live research and explicit human verification.
- Standardize package, filenames and terminal text in English; retain EN/PT-BR/ES UI and read earlier local data formats without deleting them.

## 3.4.1

- Normalize search slugs so component fractions and punctuation no longer generate encoded slashes in AliExpress routes. Jack and resistor queries use equivalent path-safe terms.
- Detect both HTTP 404 and store error redirects before destination or login handling; record a skipped task and continue the quote.
- Format Brazilian CEP automatically as five digits, dash, three digits; international postal text retains its local format. No postal code is persisted.
- Recognize the visible EN/BRL destination menu, select the requested country, enter CEP digits, choose only the exact suggestion, set BRL when available and save. Re-observe the saved panel or explicit header; never guess state/city or overwrite another postal code. Manual review remains available if destination or currency cannot be confirmed.

## 3.4.0

- Default built-in individual equipment quotes to soldered universal isolated-pad PCB with insulated wire and electronics solder. Select breadboard prototype if desired; preserve old stock identities, imported BOMs and A–E kits.
- Source-linked nominal specifications and whole-build input/output, supply, loading and mechanical requirements. No fictional custom PCB layout or physical validation.
- Specific electronic-parts search terms, relevance-filtered shortlist, bounded observed quality signals, and unique visible SKU selection for exact target values. Ambiguous or unsupported variants remain unverified.
- Collect visibly reported ratings, reviews, sold/order counts, seller observations and specs; compare compatibility, complete BOM coverage, evidence and cost without implying authenticity or combined shipping savings.
- Recognize exact BRL per-lot prices and unambiguous title pack counts as provisional only when nominal variant matches. Show relevant actual listing leads, images, diagnostic reasons and compact manual quote fallback rather than fabricated totals.
- Pause for country/postal confirmation as well as CAPTCHA/login; recheck the same page after manual action and leave unconfirmed delivery pending. Reuse isolated browser initial tab.
- Aligned language/buttons, translated version-independent footer and new labels; preserve grouped equipment, three languages, real progress, stock, PDF/CSV and advanced tools.

## 3.3.1

- Group the twelve equipment choices by synths/oscillators, rhythm/sequencers, effects/mixers, and filters/resonators in both equipment selectors, with a separate group for imported circuits.
- Category labels are translated in English, Brazilian Portuguese and Spanish. Advanced search also recognizes category names; selections and BOMs are preserved.
- AliExpress offer JSON validates explicit listing URLs and matching identifiers instead of accepting conflicting marketplace links or rounded numeric IDs.

## 3.3.0

- Live two-phase progress, current task, failure counters and actionable verification alerts in the local dashboard and Windows terminal; no fictitious percentages.
- CAPTCHA and login pause the collector for manual resolution. Resume checks the existing page; blocked store access stays explicit.
- Exact variant, quantity, observed shipping/tax and current destination evidence govern delivery estimates; multiple packs or cart lines remain provisional.
- Comparable-price and confidence-based offer selection; provisional imported fallback, estimated merchandise subtotal, and optional alternative offers.
- Twelve selectable circuit BOMs, including three source-traced passive network examples. Original nine workbench experiments remain unchanged.
- Local CSV with confidence, links and image URLs; printable PDF via browser Save as PDF.
- Preserved simple first screen and English, Brazilian Portuguese and Spanish UI.

## 3.2.0

- One-device quick quote is the default: select equipment, choose destination country and optional postal code, and use one Quote action to view results.
- The full advanced workbench remains available for custom BOMs, stock, A–E kits, seller comparison and optimization.
- Simplified first-run interface and documentation, preserving English, Brazilian Portuguese and Spanish, offline use, and honest partial pricing.

## 3.1.0

- Equipment mode: choose exactly one circuit and calculate the shopping list for one unit.
- Per-part quotes compare complete-pack costs, subtract available stock, and show surplus parts, photos and links when available.
- Partial prices stay separate from totals; pending shipping and taxes are not presented as final prices.
- Import explicitly priced BRL variants, export CSV quotes and jump directly to reviewed-kit optimization.
- Simplified build, quote and cart interface; Workbench mode remains available.
- English is the default interface and repository documentation language, with Portuguese and Spanish UI options.
- Editable destination country (Brazil by default) and optional international postal code; request BRL without converting other currencies.

## 3.0.0

- Redesigned kit workbench: visual component counts, shortages, surplus, pack composition and useful-part cost.
- Configurable budget in reais from R$ 0, without the previous commercial cap. Technical limit of R$ 10 billion in cents.
- Brazil and BRL as defaults; optional CEP is used only during the session, without persistence.
- Collector records photos, variants, quantities, delivery, history and success metrics; blocks are handled without bypassing them.
- History and trends by variant, seller quotes, discounts, reserve and kit comparison.
- Import circuits and bills of materials from Circuit2DSP, review values, create custom projects and calculate shortages.
- Brazilian Portuguese experience, guides and app-owned messages.

## 2.0.0

- Responsive three-step workbench, illustrated product and kit catalog, offer form and assisted review.
- Resumable incremental collection, human verification, and separation of history, observed offers and confirmed variants.
- Optimizer with integer cents, stock, distinct offers, repeated packs, simultaneous builds, expansion and cuts.
- Circuit2DSP-compatible CSV bills of materials, public JSON offer import, adapted MIT code and nine reviewed circuits.
- Restricted local server, offline dashboard, Windows launcher, tests and packaging.

## 1.0.0

- Initial foundation: 48 categories, 93 historical candidates, A–E proposals, command line and assisted cart.
