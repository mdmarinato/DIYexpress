# DIYexpress

**[Download 3.1.0](https://github.com/mdmarinato/DIYexpress/releases/tag/v3.1.0)** · [Windows ZIP](https://github.com/mdmarinato/DIYexpress/releases/download/v3.1.0/DIYexpress-3.1.0.zip) · [SHA-256](https://github.com/mdmarinato/DIYexpress/releases/download/v3.1.0/SHA256SUMS.txt)

[![Build and tests](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/mdmarinato/DIYexpress/actions/workflows/check.yml)

**[Open offline dashboard](Painel.html)** · [Install and verify](docs/install.md) · [Release notes](docs/release.md) · [Changelog](CHANGELOG.md)

Local shopping workspace for electronic projects. **Equipment mode (3.1):** one device, one bill of materials, and a per-part quote. Build kits, count components, compare sellers and connect optional Circuit2DSP design imports to AliExpress. Set your budget in Brazilian reais from R$ 0, with a technical limit of R$ 10 billion using integer cents.

![Single-device assembly](docs/screens/equipamento.png)

[Example quote with fictional test data](docs/screens/cotacao-exemplo.png).

## Quick start

1. Extract the entire ZIP. Run **INICIAR.cmd** on Windows (Node.js 20+ and Chrome are needed for searching). The offline dashboard still works without them.
2. Choose Equipment, select a circuit, paste your BOM, or import your Circuit2DSP circuit/BOM. Equipment mode quotes exactly one build; Workbench mode preserves the A–E kits. Enter stock quantities and your budget, choose your destination country (Brazil by default) and enter an optional postal code (Brazilian CEP or international postal text). Prices are requested and displayed in BRL; non-BRL listings are not converted or treated as BRL. English is the default interface language; Portuguese and Spanish are also available.
3. Search and quote the missing parts. The list shows stock, shortages, pack quantities, indicative cost, links and photos when available. If a price is unavailable, the item remains pending and can open a part-specific search. Kits, individual parts, variants, packs and delivery remain separate. Import BOM CSV or public JSON offers from other tools.
4. Optimize reviewed kits to compare proposals and sellers, review listings and verify delivered totals on AliExpress. The application never places orders.

## Guides

| Task | Guide |
| --- | --- |
| Projects and parts lists | [A–E proposals](docs/Projetos.txt), [Circuits](docs/Circuitos.txt) |
| Search, BOM and sources | [Supplier research](docs/pesquisa-sourcing.md), [Technical sources](docs/referencias/FONTES.md) |
| Circuit2DSP integration | [Import circuits and bills of materials](docs/integracao-circuit2dsp.md) |
| Installation, privacy and tests | [Installation](docs/install.md), [Release notes](docs/release.md) |
| Development | [AGENTS.md](AGENTS.md), [Changelog](CHANGELOG.md) |

## Development

```sh
cd src
npm ci --ignore-scripts
npm run build
npm test
```

Set `CHROME_PATH` to run browser tests. Without Chrome, those tests are not reported as passed. Historical listings do not guarantee availability or prices. Final quotes require manual verification.

## Credits

By [mdmarinato](https://github.com/mdmarinato). Runtime dependencies: Playwright Core (Apache-2.0), yazl and buffer-crc32 (MIT). Optional Adafruit references retain their original licenses and are not loaded by the app. [Sources and attributions](docs/referencias/LEIA-ME.txt).
