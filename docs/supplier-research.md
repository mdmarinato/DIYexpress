# Supplier research (DIYexpress 2.0 and 3.0)

Official GitHub sources reviewed on 2026-12-30. Links pin the inspected revisions. This comparison uses repository documentation and metadata, **not** real scraping success rates. Only small attributed MIT helpers were ported; no API calls, token requests or extensions were involved.

| Reference and revision | Observed license | DIYexpress decision |
|---|---|---|
| [Electronic Parts Finder MCP](https://github.com/controlguy-ys/electronic-parts-finder-mcp/tree/bd7cf9505856d60710009671357ae0c086b9ed99) (the `googoles` address resolves to `controlguy-ys`) | [MIT](https://github.com/controlguy-ys/electronic-parts-finder-mcp/blob/bd7cf9505856d60710009671357ae0c086b9ed99/LICENSE) | Useful reference for code normalization, deduplication, caching and compatibility checklists. Real distributor searches require authenticated APIs; do not install. Normalization and ranking helpers were ported locally; BOM matching remains conservative and reports unknown parts.
| [MilivoltNet-Components-Tool](https://github.com/milivoltnet/MilivoltNet-Components-Tool/tree/13ca2a9570c4a397865f275d14363c49dc8d8dd9) | No license file located at common paths. | README advertises a web CSV BOM search and quote service. Adopt the CSV interchange idea only, with an independent offline implementation; no source code, prices or service calls.
| [InsanelyCheapElectronics](https://github.com/0xjmux/InsanelyCheapElectronics/tree/c95ef313abd42bae32ae7c2925a25bd659b0e98e) | No license file located at common paths. | Archived historical USD/EUR catalog with affiliate links. Useful for category ideas, not current quotations or offers. No affiliate links or catalog copied.
| [Omkar Cloud AliExpress Scraper](https://github.com/omkarcloud/aliexpress-scraper/tree/dbffd132907a66a63b649bb22147e317872f47ad) | No license file located at common paths. | README describes external search, SKU, image and shipping services with quotas. Do not integrate: external account/service dependence and limits conflict with the credential-free local promise. Use only the conceptual separation of product, variant, delivery and inventory.
| [bivex/aliexpress-product-search](https://github.com/bivex/aliexpress-product-search/tree/72b60a189de41d57a582158451bd262d56112db6) | README declares MIT; LICENSE not located at common paths. | Uses Open Platform keys, secrets and OAuth. Do not install. Local ID extraction and per-country/currency search separation are useful ideas without authenticated integration.
| [AliSearcher](https://github.com/Yegorich555/AliSearcher/tree/08587c07906461799abfa46c36ef803e55f10b45) | [MIT](https://github.com/Yegorich555/AliSearcher/blob/08587c07906461799abfa46c36ef803e55f10b45/LICENSE.md) | Old Chrome extension based on React 16/Webpack 4; no guarantee it works on the current store. Useful idea: compare useful-part price and pack quantity. The independent optimizer does this; title quantity parsing and per-unit cost were adapted into sourcing.js without an extension.
| [Intelligent Electronic Component Search](https://github.com/MarvinTechLab/IntelligentElectronicComponentSearch/tree/b1aa6ee43c4c17847fb9987a30a453f74c1dbd04) | [MIT](https://github.com/MarvinTechLab/IntelligentElectronicComponentSearch/blob/b1aa6ee43c4c17847fb9987a30a453f74c1dbd04/LICENSE) | Compares distributors and exports suggested purchases. APIs require tokens and Python dependencies. Adopt only BOM, purchasing suggestions and quantity-based inventory coverage in an independent local implementation.

We also examined the [aliexpress](https://github.com/topics/aliexpress) and [aliexpress-scraping-api](https://github.com/topics/aliexpress-scraping-api) topics. The latter led to Omkar Cloud. The former includes [sudheer-ranga/aliexpress-product-scraper](https://github.com/sudheer-ranga/aliexpress-product-scraper/tree/0325666f2dfb256f1c47644c7d55b11b9c9850ce) ([MIT](https://github.com/sudheer-ranga/aliexpress-product-scraper/blob/0325666f2dfb256f1c47644c7d55b11b9c9850ce/LICENSE)); however, its documented version requires Node 24, Puppeteer and bot-detection evasion. This conflicts with Node 20+ and the CAPTCHA pause policy. Not adopted.

## Concrete integration: local BOM and Circuit2DSP

Independent `src/bom.js` supports the [Circuit2DSP Parts planner](https://github.com/mdmarinato/circuit-to-dsp/blob/492ff027741891aa1c2c967a2754c5c285f768ad/docs/stock.md) format ([MIT repository](https://github.com/mdmarinato/circuit-to-dsp/blob/492ff027741891aa1c2c967a2754c5c285f768ad/LICENSE)). Example:

```csv
type,value,qty
R,10k,3
C,0.1uF,2
IC,CD40106BE,1
VR,100k,1
D,1N4148,2
```

- Import CSV/TXT with comma, semicolon or whitespace separators and optional header, merging equivalent values (10 kΩ = 10000 Ω; 0.1uF = 100nF).
- Unsupported parts remain explicit; never assume IC suffix equivalence. Human review of every value and quantity is required before counting inventory.
- Export compatible electrical components; physical accessories without matching types are reported as omitted. Full DIYexpress exchange includes known accessories without promising Circuit2DSP support.
- CSV contains no prices, CEP, account details or photos. It does not verify physical condition: polarity, power, voltage, packages, wiring and pinout require review.
- No additional npm dependency, external service or network call.

Reproduce with `node --test src/bom.test.cjs` from the project root.

## Concrete integration: local normalization and ranking

`src/sourcing.js` ports the MPN normalization helper and some word-selection logic from [Parts Finder MCP, ranking.ts](https://github.com/controlguy-ys/electronic-parts-finder-mcp/blob/bd7cf9505856d60710009671357ae0c086b9ed99/src/search/ranking.ts), and adapts package extraction and unit-cost calculation from [AliSearcher, product.ts](https://github.com/Yegorich555/AliSearcher/blob/08587c07906461799abfa46c36ef803e55f10b45/src/entities/product.ts). Full licenses are preserved in [Parts Finder](licenses/parts-finder-mcp.txt) and [AliSearcher](licenses/AliSearcher.txt).

The implementation adds Portuguese terms, nominal equivalence, conservative suffix identification, explicit quantity ranges and missing-component ranking. Useful-part cost uses previously verified structured quantities, not assumed title counts. It never treats absent prices as zero or turns a listed quantity into approved stock. Variants remain separate. The local API returns evidence and a confirmation checklist, not automatic compatibility claims. No additional dependency, credential or network call.

Reproduce with `node --test src/sourcing.test.cjs`.

## Offer import hub

`src/providers.js` imports public exported data as a JSON array or via `products`, `items`, `results` and `data.products`. Local contract example (fictional data):

```json
{"products":[{"product_id":"12345678","title":"Kit CD40106BE DIP14","variant":"5 pcs","currency":"BRL","price_cents":1200}]}
```

Variants remain distinct. Unused data are discarded; external URLs, uncertain-currency prices and unauthorized images are rejected. No automatic calls to the studied APIs: imported data are unreviewed candidates, never inventory or purchased packs. The module uses exported results without requiring a new account or paid access.

## 3.0 evolution

The workbench consolidates pack quantities and per-variant history, accepts configurable budgets and supports seller-specific review. Listing-price observations and delivered totals stay separate. Local Circuit2DSP integration is described in [Import circuits and BOMs](circuit2dsp-integration.md). No new paid API was added.
