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
