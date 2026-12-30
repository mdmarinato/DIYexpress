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

- **Physical assembly:** built-in single-equipment quotes default to a soldered universal isolated-pad perfboard, wire and solder. Breadboard prototype remains selectable. The source-traced electronic BOM is unchanged, and previous breadboard stock/kit and imported BOM identities remain intact. [Assembly and compatibility guide](referencias/assembly-3.4.md).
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
- Three source-traced passive circuit examples added (12 independently selectable equipment entries). Existing A–E workbench and nine experiments unchanged; [catalog sources and physical requirements](referencias/catalog-3.3.md).
- Export CSV with variant, quantity, seller, confidence, estimate, listing/search and image URLs; save printable PDF using the browser's PDF / Print control. No postal code included.
- English default, Brazilian Portuguese and Spanish selectable; country and optional postal code editable. BRL requested, other currencies not converted.

## Evidence and limits

117 software tests passed locally on Node.js/Chromium Linux (zero failed or skipped), including real browser desktop/mobile, the loopback API, controlled CAPTCHA pause/resume, progress, blocked states, CSV downloads and PDF rendering; 15 analytical software/model checks passed. See [mobile progress](screens/quick-progress.png) and [verification alert](screens/quick-attention.png), both from controlled test fixtures, not real store results. A live unauthenticated marketplace search using the collector's page reader returned `net::ERR_EMPTY_RESPONSE` in the cloud environment; no live price, availability or delivered total was verified. No physical circuit assembly/measurement or order/payment performed. The [Circuit2DSP integration](integracao-circuit2dsp.md) remains roadmap-only.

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
