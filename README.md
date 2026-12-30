# DIYexpress

**[Download 3.6.0](https://github.com/mdmarinato/DIYexpress/releases/tag/v3.6.0)** · [Windows ZIP](https://github.com/mdmarinato/DIYexpress/releases/download/v3.6.0/DIYexpress-3.6.0.zip) · [Install and verify](docs/install.md) · [SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v3.6.0/SHA256SUMS.txt)

[![Build and tests](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)
[![Latest release](https://img.shields.io/github/v/release/mdmarinato/DIYexpress?label=version)](https://github.com/mdmarinato/DIYexpress/releases/latest)

A local shopping workspace for DIY audio projects: choose a device and build type, check the bill of materials, and compare AliExpress offers by nominal compatibility, observed quality evidence and cost.

**[Offline dashboard](Dashboard.html)** · [Release notes](docs/release.md) · [Changelog](CHANGELOG.md) · [Sourcing and local-vision study](docs/deep-study.md)

![Simple equipment quote](docs/screens/quick-home.png)

## Quick start

1. Extract the entire ZIP and run **start DIYexpress.cmd** on Windows. Node.js 20+ and Chrome are required for marketplace searches; you can also open **Dashboard.html** directly for the offline workspace.
2. Select one equipment type from the grouped categories and its build type (soldered universal PCB by default, or solderless breadboard prototype), choose the destination country (Brazil by default), optionally enter a postal code and set a maximum BRL budget (zero is valid; blank means unlimited).
3. Choose **Find parts & quote** to see the parts, quantities and indicative costs for one build. For each part the crawler inspects up to three visible result pages, keeps three distinct qualified finalists per page, and compares their observed variants. Watch the actual page and product progress, including private-browser startup diagnostics. If a store requests CAPTCHA, login or another verification, a visible alert and terminal status explain how to resume manually. Review the complete-build compatibility summary, observed ratings/reviews/sales, exact SKU, whole-pack cost, unit merchandise cost and surplus. Expand **Compare listing evidence** to compare related offers, observed description, options, photos and review evidence. A listing photo is not proof of the item’s authenticity or specifications. Open related listings when variant or pack count is unverified, or use Review price to enter a checked offer locally. Review the primary offer and reserve; adjust the complete or per-part budget and switch alternatives without starting a new search. Verify the delivered total. Export CSV, PDF / Print, or a privacy-minimized diagnostic report. Missing prices remain pending rather than becoming zero.

[Offline example quote with pending prices](docs/screens/quick-results.png) · [Live progress UI (controlled example)](docs/screens/quick-progress.png) · [Human verification alert (controlled example)](docs/screens/quick-attention.png).

The optional [local agent and MCP interface](docs/mcp.md) exposes deterministic BOM and quote tools to compatible model hosts, with an explicitly enabled live research workflow. No model account is required for the dashboard.

**Optional local inspection:** run **Install optional tools.cmd** and select OCR/QR, experimental local CLIP vision or the official MCP SDK adapter (or all). The normal dashboard does not download models; after optional setup, inference runs on the local CPU. [OCR and barcode](docs/visual-evidence.md) · [Local vision](docs/visual-triage.md) · [Official MCP SDK](docs/mcp-sdk.md).

**CAD and inventory interchange:** [KiCad CSV/XML and InvenTree mapping](docs/kicad-inventree-interchange.md). Unknown footprints, quantities and manufacturer identities must be reviewed rather than substituted.

The full workbench remains available in Advanced mode for inventory, extended BOM import, A–E kits, seller comparison, pack optimization and optional Circuit2DSP imports. The app does not place orders or make payments. Advanced JSON offer import accepts AliExpress item IDs and matching AliExpress item URLs only; it is not a cross-marketplace comparison. It requests BRL; currency mismatches are reported, not converted. English is the default interface language, with Brazilian Portuguese and Spanish options.

## Guides

| Task | Documentation |
| --- | --- |
| Install, run offline and verify | [Installation](docs/install.md) · [Release notes](docs/release.md) |
| Build electronic projects | [A–E proposals](docs/projects.txt) · [Circuits](docs/circuits.txt) · [Additional circuit catalog](docs/references/catalog-3.3.md) · [PCB assembly and compatibility](docs/references/assembly-3.4.md) |
| Search suppliers and compare parts | [Supplier research](docs/supplier-research.md) · [Technical sources](docs/references/SOURCES.md) |
| Import a circuit or bill of materials | [Circuit2DSP integration and roadmap](docs/circuit2dsp-integration.md) |

## Development

```sh
sh scripts/check-local.sh
cd src
npm ci --ignore-scripts
npm run build
npm test
```

Set `CHROME_PATH` to the absolute path of a Chromium/Chrome executable to run browser tests. Skipped browser tests are not reported as passed. [Contributor instructions](AGENTS.md) · [Changelog](CHANGELOG.md).

## Support and security

[Report a bug](https://github.com/mdmarinato/DIYexpress/issues). Historical listings are not current offers. Ratings, reviews and sales evidence are listing-level when visible, not proof of manufacturer authenticity or electrical performance. Exact variants and final totals require verification. Soldered universal PCB is not a custom fabricated board. Keep local state, credentials and postal codes out of reports and public repositories. See [installation and privacy](docs/install.md).

## Credits

By [mdmarinato](https://github.com/mdmarinato). Runtime dependencies: Playwright Core (Apache-2.0), yazl and buffer-crc32 (MIT). Optional Adafruit references retain their original licenses and are not loaded by the app. [Sources and attributions](docs/references/README.txt).
