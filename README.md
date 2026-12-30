# DIYexpress

**[Download 3.4.1](https://github.com/mdmarinato/DIYexpress/releases/tag/v3.4.1)** · [Windows ZIP](https://github.com/mdmarinato/DIYexpress/releases/download/v3.4.1/DIYexpress-3.4.1.zip) · [Install and verify](docs/install.md) · [SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v3.4.1/SHA256SUMS.txt)

[![Build and tests](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)
[![Latest release](https://img.shields.io/github/v/release/mdmarinato/DIYexpress?label=version)](https://github.com/mdmarinato/DIYexpress/releases/latest)

A local shopping workspace for DIY audio projects: choose a device and build type, check the bill of materials, and compare AliExpress offers by nominal compatibility, observed quality evidence and cost.

**[Offline dashboard](Painel.html)** · [Release notes](docs/release.md) · [Changelog](CHANGELOG.md)

![Simple equipment quote](docs/screens/quick-home.png)

## Quick start

1. Extract the entire ZIP and run **INICIAR.cmd** on Windows. Node.js 20+ and Chrome are required for marketplace searches; you can also open **Painel.html** directly for the offline workspace.
2. Select one equipment type from the grouped categories and its build type (soldered universal PCB by default, or solderless breadboard prototype), choose the destination country (Brazil by default), and optionally enter a postal code.
3. Choose **Find parts & quote** to see the parts, quantities and indicative costs for one build. Watch real search progress as the crawler discovers and inspects listings. If a store requests CAPTCHA, login or another verification, a visible alert and terminal status explain how to resume manually. Review the complete-build compatibility summary, observed ratings/reviews/sales, exact SKU and estimated cost. Open related listings when variant or pack count is unverified, or use Review price to enter a checked offer locally. Verify the delivered total. Export the shopping list as CSV or use PDF / Print to save a printable quote. Missing prices remain pending rather than becoming zero.

[Offline example quote with pending prices](docs/screens/quick-results.png) · [Live progress UI (controlled example)](docs/screens/quick-progress.png) · [Human verification alert (controlled example)](docs/screens/quick-attention.png).

The full workbench remains available in Advanced mode for inventory, extended BOM import, A–E kits, seller comparison, pack optimization and optional Circuit2DSP imports. The app does not place orders or make payments. Advanced JSON offer import accepts AliExpress item IDs and matching AliExpress item URLs only; it is not a cross-marketplace comparison. It requests BRL; currency mismatches are reported, not converted. English is the default interface language, with Brazilian Portuguese and Spanish options.

## Guides

| Task | Documentation |
| --- | --- |
| Install, run offline and verify | [Installation](docs/install.md) · [Release notes](docs/release.md) |
| Build electronic projects | [A–E proposals](docs/Projetos.txt) · [Circuits](docs/Circuitos.txt) · [Additional circuit catalog](docs/referencias/catalog-3.3.md) · [PCB assembly and compatibility](docs/referencias/assembly-3.4.md) |
| Search suppliers and compare parts | [Supplier research](docs/pesquisa-sourcing.md) · [Technical sources](docs/referencias/FONTES.md) |
| Import a circuit or bill of materials | [Circuit2DSP integration and roadmap](docs/integracao-circuit2dsp.md) |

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

By [mdmarinato](https://github.com/mdmarinato). Runtime dependencies: Playwright Core (Apache-2.0), yazl and buffer-crc32 (MIT). Optional Adafruit references retain their original licenses and are not loaded by the app. [Sources and attributions](docs/referencias/LEIA-ME.txt).
