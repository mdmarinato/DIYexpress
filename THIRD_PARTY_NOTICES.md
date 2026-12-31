# Third-party notices and credits

DIYexpress is maintained by [mdmarinato](https://github.com/mdmarinato). The [MIT license](LICENSE) applies to original DIYexpress code and documentation to the extent owned by its contributors. Independently licensed components, referenced source material, and third-party services are not relicensed by this notice.

| Component | Role | License / attribution |
| --- | --- | --- |
| [Playwright Core](https://github.com/microsoft/playwright) | Local managed browser connection | Apache-2.0; package LICENSE, NOTICE and ThirdPartyNotices.txt are shipped unchanged. |
| [yazl](https://github.com/thejoshwolfe/yazl), [buffer-crc32](https://github.com/brianloveswords/buffer-crc32) | Local ZIP export | MIT; package licenses shipped unchanged. |
| [Electronic Parts Finder MCP](https://github.com/controlguy-ys/electronic-parts-finder-mcp) | Attributed normalization/ranking helper fragments | [MIT notice](docs/licenses/parts-finder-mcp.txt). |
| [AliSearcher](https://github.com/Yegorich555/AliSearcher) | Attributed quantity/ranking helper fragments | [MIT notice](docs/licenses/AliSearcher.txt). |
| [validator.js](https://github.com/validatorjs/validator.js) | Country postal syntax patterns (bounded subset adapted locally) | [MIT notice](docs/licenses/validator.js.txt); exact [source revision](https://github.com/validatorjs/validator.js/blob/9ff342479591ca5a43cb30000195bcf55c1bbed9/src/lib/isPostalCode.js). |
| Circuit2DSP | Existing BOM interchange and circuit reference | [Original MIT notice](docs/licenses/Circuit2DSP.txt); integration remains independent. |
| [Adafruit CircuitPython](https://github.com/adafruit) | Optional MCP4725 and MAX9744 reference drivers by Tony DiCola / Adafruit Industries | Original [MCP4725 MIT](docs/references/MCP4725/LICENSE) and [MAX9744 MIT](docs/references/MAX9744/LICENSE) notices and source identifiers. |

Development tests use [fast-check v4.11.1](https://github.com/dubzzz/fast-check/blob/a20ed6ae8f6f66e3ce0ea26d8011705c6d105b12/LICENSE) and [pure-rand v8.4.2](https://github.com/dubzzz/pure-rand/blob/be10b22b05c22242eb077388b0eb97882e9bbf87/LICENSE), MIT, with their original package license texts. These development-only dependencies are not bundled in the runtime ZIP.

The separate optional installers resolve pinned npm dependencies and model files from their upstream distributions; these packages and weights are not bundled in the base ZIP. Their own licensing and attribution terms apply.

- [Tesseract.js and core, language data, ZXing, PNGJS and jpeg-js](docs/visual-evidence.md#version-and-license-references) — OCR and barcode decoding.
- [Transformers.js, Sharp, ONNX Runtime and CLIP model](docs/visual-triage.md) — optional local CPU image triage, with exact model revision and license.
- [Official MCP TypeScript SDK and Zod](docs/mcp-sdk.md) — optional stdio adapter. Retain original package notices.
- [Supplier research](docs/supplier-research.md) and [deep study](docs/deep-study.md) and [robustness research](docs/quality-research.md) — distinguish actual attributed code, independent implementations and evaluated projects not integrated. No undocumented marketplace endpoints, paid provider or unlicensed scraper code were adopted.

Product photos, listing descriptions, marketplace names and marks remain their respective owners' material. They are observed marketplace evidence, not redistributed as project-owned assets; no affiliation or endorsement is implied.

The optional native Rust mobile gateway links the dependencies listed with their original license texts in [Rust gateway notices](mobile-gateway/THIRD_PARTY_NOTICES.txt).
