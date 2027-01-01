# DIYexpress

**[Download DIYexpress 4.0.2 R6 for Windows x64](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2-R6-Portable-x64.exe)** · [Verify SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/Portable-R6-SHA256.txt) · [Release notes](https://github.com/mdmarinato/DIYexpress/releases/tag/v4.0.2)

[![Build and tests](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)
[![Latest release](https://img.shields.io/github/v/release/mdmarinato/DIYexpress?label=version)](https://github.com/mdmarinato/DIYexpress/releases/latest)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Choose a DIY audio circuit, compare compatible AliExpress components and export an estimated shopping list.

## Run on Windows

Download the portable EXE above and open it. No installation or administrator access is needed. Double-click the EXE again to reopen your running panel. Select **Quit** in the Windows panel or tray to close the app and disconnect phones. [Switch from an older build](docs/install.md#windows-installer-and-portable).

<details>
<summary>Checksums, optional installer and original ZIP</summary>

| Download | Best for | Requirements | Checksum |
| --- | --- | --- | --- |
| [Portable EXE](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2-R6-Portable-x64.exe) | The same quote and phone features in a single file without installation. | Windows 10 or 11 x64. | [Portable SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/Portable-R6-SHA256.txt) |
| [Windows installer](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2-R6-Setup-x64.exe) | Optional. Desktop and Start menu shortcuts, in-place updates and uninstall. Start at sign-in is off by default. | Windows 10 or 11 x64, current user. | [Setup SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/Setup-R6-SHA256.txt) |
| [Full ZIP](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/DIYexpress-4.0.2.zip) | Original 4.0.2 package for optional tools and existing ZIP installations. R6 updates are in the EXEs. | Extract all files. Node.js 20+ and Chrome for collection. | [ZIP SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v4.0.2/SHA256SUMS.txt) |

Both Windows R6 downloads include Node.js and require Chrome or Edge for live quotes. They are unsigned. [Verify your download](docs/install.md#windows). The installer and portable share the same quote workspace, separate from ZIP installations. Assisted cart review is available on the PC only.

</details>

## Quick start

![Windows quote and phone controls](docs/screens/windows-r2.png)

- **Start on this PC** opens a local session. Select **Open dashboard** to choose parts. Installing the app does not start it.
- **Generate QR code** starts private phone access from the home screen or a running session. Connect the PC and each phone to the same Tailscale network first. [Pair an iPhone or Android](docs/release.md#standalone-windows-launcher).
- **Tests and diagnostics** contains offline trials and a separate public listing check.
- **ZIP** — Extract the complete folder and run **start DIYexpress.cmd**. For an upgrade, [back up your existing installation](docs/install.md#upgrade-an-existing-installation-in-place) first.

In either dashboard, choose a device or kit, assembly type, destination and optional BRL budget. Select **Find parts & quote**, review the exact variants and quantities, then export your list. Enter your postal code once. If AliExpress shows a CAPTCHA, solve it yourself on the PC. When the page returns, select **Resume** in DIYexpress. R6 looks for the shipping flag, fills the postal search and checks for one exact match. If asked, verify the destination in the store, save and resume once. Stop if access is denied. Unverified delivery costs stay pending.

For a what-if calculation, use **Simulate checkout locally** on Windows R6 or a paired phone. Enter whole-order shipping, tax and discounts. Blank shipping and tax use the available estimates. Unavailable charges stay pending.

For [assisted checkout review](docs/checkout.md), open **Cart, coupons & final budget** on the PC after the quote finishes. Sign in manually. **Confirm addition** changes your real store cart. Check the exact items and delivery address, then select **Read final total**. DIYexpress never submits an order or payment.

## New in 4.0.2

- [Windows R6](docs/release.md#windows-r6) checks saved postal selections, tracks costs by variant, shows what each part still needs and checks visible checkout lines. You can save up to 20 estimates and opt into verified portable downloads.
- [Windows R5](docs/release.md#windows-r5) reuses the requested postal code after manual verification and separates item estimates, shipping, taxes and the last checkout reading.
- [Windows R4](docs/release.md#windows-r4) fixes tray shutdown, reopens an existing session on a second launch and extends provisional pack review to circuit-specific resistor and capacitor values.
- Windows R3 keeps listings visible before scrolling, separates unconfirmed listing prices in CSV, and adds per-query diagnostics. If the store page is unreadable, [check the report and use a direct listing](docs/release.md#windows-r3).
- Windows R2 adds an offline installer, a dark and yellow workspace, one-click QR pairing, and a short wait for manual verification to settle. The original ZIP and earlier portable remain available on the release page.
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
