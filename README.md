# DIYexpress

**[Download 4.0.2](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2.zip)** · [Release notes](https://github.com/mdmarinato/DIYexpress/releases/tag/v4.0.2) · [Install and verify](docs/install.md) · [SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/SHA256SUMS.txt)

[![Build and tests](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)
[![Latest release](https://img.shields.io/github/v/release/mdmarinato/DIYexpress?label=version)](https://github.com/mdmarinato/DIYexpress/releases/latest)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

A local shopping workspace for DIY audio: choose a circuit, compare compatible AliExpress components, and build an estimated shopping list.

![DIYexpress equipment quote](docs/screens/quick-home.png)

## Quick start

1. Extract the ZIP and run **start DIYexpress.cmd** (Windows, Node.js 20+ and Chrome).
2. Choose a device or kit, assembly type, delivery destination and optional BRL budget.
3. Select **Find parts & quote**, review the exact variants and quantities, and export your list.
4. To check the delivered budget on desktop, open **Cart, coupons & final budget**, sign in manually and review the [checkout instructions](docs/checkout.md). Paste one coupon per line or load a TXT file.

Upgrading? Close DIYexpress, extract over your existing folder, and replace the files. **Install optional tools.cmd** verifies your previous installations, updates missing or outdated engines and preserves your verified model. Tools are shared between ZIPs in `%LOCALAPPDATA%\DIYexpress\tools` by default. Option **D** exports a local diagnostic.

## New in 4.0.2

- Review coupon results against the current basket. Hidden and stale notices cannot confirm a discount. Unknown prices, fees and balances stay pending.
- Use `"start DIYexpress.cmd" --test-phone` for a [temporary paired workspace](docs/mobile-access.md#windows-phone-qualification) without store access or checkout. A private HTTPS route is needed for iPhone. Android also supports USB forwarding.
- Run the separate [read-only offer check](docs/checkout.md#check-public-offers-without-a-cart) only where access is permitted. A refusal stops the batch. See [verification and limits](docs/release.md#verification-and-limits) for test coverage.

## Features

- Single-circuit and kit quotes, inventory, compatible alternatives and budget controls.
- Visible marketplace evidence, exact variant/pack prices, optional local OCR hints and actual search progress; partial results are preserved when access is blocked. No external product API is required.
- One launcher for the desktop dashboard and optional private mobile/PWA access, sharing one collector. No public port by default.
- EN, PT-BR and ES; local OCR, visual triage, MCP, KiCad BOM and InvenTree interchange are optional.

## Guides

| Task | Documentation |
| --- | --- |
| Install, upgrade or test | [Installation](docs/install.md) · [Test checklist](docs/test-checklist.md) |
| Check the final budget | [Cart and coupons](docs/checkout.md) · [Browser recovery](docs/browser-stability.md) |
| Work offline | [Dashboard](Dashboard.html) · [Circuit catalog](docs/references/catalog-3.3.md) |
| Compare and verify parts | [Sourcing](docs/supplier-research.md) · [Technical sources](docs/references/SOURCES.md) |
| Private mobile/browser access | [Mobile access](docs/mobile-access.md) |
| Optional engines and agent | [OCR](docs/visual-evidence.md) · [Vision](docs/visual-triage.md) · [Desktop vision research](docs/vision-research.md) · [MCP](docs/mcp.md) |
| BOM and inventory | [CAD interchange](docs/kicad-inventree-interchange.md) · [Roadmap](docs/circuit2dsp-integration.md) |

## Development

```sh
sh scripts/check-local.sh
cd src
npm ci --ignore-scripts
npm run build
npm test
```

[Contributor instructions](AGENTS.md) · [Changelog](CHANGELOG.md) · [Report a bug](https://github.com/mdmarinato/DIYexpress/issues)

Quotes are indicative; verify exact specifications, stock, shipping and checkout totals. No orders or payments are automated.

## Credits

By [mdmarinato](https://github.com/mdmarinato). [MIT license](LICENSE) · [Third-party notices and credits](THIRD_PARTY_NOTICES.md).
