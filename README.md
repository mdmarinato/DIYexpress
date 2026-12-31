# DIYexpress

**[Download Windows x64 EXE](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2-Windows-x64.exe)** · **[Download ZIP](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2.zip)** · [4.0.2 release notes](https://github.com/mdmarinato/DIYexpress/releases/tag/v4.0.2)

[![Build and tests](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)
[![Latest release](https://img.shields.io/github/v/release/mdmarinato/DIYexpress?label=version)](https://github.com/mdmarinato/DIYexpress/releases/latest)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Choose a DIY audio circuit, compare compatible AliExpress components and export an estimated shopping list.

## Choose your Windows download

| Download | Best for | Requirements | Checksum |
| --- | --- | --- | --- |
| [Single EXE](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2-Windows-x64.exe) | Quotes and QR pairing for iPhone and Android. Cart and checkout are disabled. | Windows 10 or 11 x64. Node.js is included. Chrome or Edge for live offers. | [EXE SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/Windows-SHA256.txt) |
| [Full ZIP](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2.zip) | Desktop checkout review, coupons, optional tools and existing ZIP installations. | Extract all files. Node.js 20+ and Chrome for collection. | [ZIP SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/SHA256SUMS.txt) |

The EXE is unsigned. [Verify the download](docs/install.md#windows) before opening it. The EXE keeps its workspace separate from existing ZIP installations.

## Quick start

- **EXE** — Open the file and choose **Connection test** for a local trial or **Prepare quote** for real offers. Select **Open dashboard**. For two phones, enable **Connect iPhone and Android** before starting and follow the [private QR pairing guide](docs/release.md#standalone-windows-launcher).
- **ZIP** — Extract the complete folder and run **start DIYexpress.cmd**. For an upgrade, [back up your existing installation](docs/install.md#upgrade-an-existing-installation-in-place) first.

In either dashboard, choose a device or kit, assembly type, destination and optional BRL budget. Select **Find parts & quote**, review the exact variants and quantities, then export your list. A connection test keeps prices pending.

In the ZIP desktop dashboard, open **Cart, coupons & final budget** for [assisted checkout review](docs/checkout.md). Sign in manually and paste one coupon per line or load a TXT file.

![DIYexpress equipment quote](docs/screens/quick-home.png)

## New in 4.0.2

- The standalone EXE includes a temporary workspace, QR pairing and a read-only public offer check. Private phone access requires Tailscale on the PC and both phones with HTTPS and Serve enabled.
- In the ZIP, **Install optional tools.cmd** checks installed engines, updates missing or outdated components and reuses the verified model. Option **D** exports a local diagnostic.
- Review coupon results against the current basket. Hidden and stale notices cannot confirm a discount. Unknown prices, fees and balances stay pending.
- Use `"start DIYexpress.cmd" --test-phone` for a [temporary paired workspace](docs/mobile-access.md#windows-phone-qualification) without store access or checkout. A private HTTPS route is needed for iPhone. Android also supports USB forwarding.
- Run the separate [read-only offer check](docs/checkout.md#check-public-offers-without-a-cart) only where access is permitted. A refusal stops the batch. See [verification and limits](docs/release.md#verification-and-limits) for test coverage.

## Features

- Single-circuit and kit quotes, inventory, compatible alternatives and budget controls.
- Visible marketplace evidence, exact variant/pack prices, optional local OCR hints and actual search progress; partial results are preserved when access is blocked. No external product API is required.
- Desktop and paired mobile browsers share the same collector. No public port by default.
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
