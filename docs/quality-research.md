# Robustness research and upstream reuse

Reviewed on 2026-12-31. The upstream revisions below were resolved from the repositories' HEAD and their primary license files inspected. This is a source-level review, not a claim of live marketplace reliability. Keep the documented marketplace interaction, no-credential and no-bypass constraints.

| Upstream source | Observed license | Decision |
| --- | --- | --- |
| [validator.js](https://github.com/validatorjs/validator.js/tree/9ff342479591ca5a43cb30000195bcf55c1bbed9), [postal format implementation](https://github.com/validatorjs/validator.js/blob/9ff342479591ca5a43cb30000195bcf55c1bbed9/src/lib/isPostalCode.js) | [MIT](https://github.com/validatorjs/validator.js/blob/9ff342479591ca5a43cb30000195bcf55c1bbed9/LICENSE), Chris O'Hara and contributors | **Integrated:** small format subset for AT, AU, BE, BR, CA, CH, DE, DK, FI, JP, MX, NZ, PL and US; one shared browser/Node implementation, not the full dependency. |
| [Microsoft Playwright](https://github.com/microsoft/playwright/tree/ee42e2ecf12d12503fb466411ff1288a73b0e1eb), [actionability documentation](https://github.com/microsoft/playwright/blob/ee42e2ecf12d12503fb466411ff1288a73b0e1eb/docs/src/actionability.md) | [Apache-2.0](https://github.com/microsoft/playwright/blob/ee42e2ecf12d12503fb466411ff1288a73b0e1eb/LICENSE) | Existing pinned dependency. Its normal visibility criterion does not exclude zero opacity; strict rendered evidence must remain an additional local check. Bind validated element handles for consequential clicks, and test against intercepted synthetic pages. No new Playwright source copied. |
| [fast-check](https://github.com/dubzzz/fast-check/tree/33584e6d5d965479f9c6793af3ea7fabc2f99b1b), [Node-compatible setup](https://github.com/dubzzz/fast-check/blob/33584e6d5d965479f9c6793af3ea7fabc2f99b1b/website/docs/tutorials/setting-up-your-test-environment/property-based-testing-manual-setup.md) | [MIT](https://github.com/dubzzz/fast-check/blob/33584e6d5d965479f9c6793af3ea7fabc2f99b1b/LICENSE), Nicolas Dubien | **Integrated for development tests only:** fast-check 4.11.1 pins the Node-20-compatible major, with locked pure-rand 8.4.2. Bounded seeded generated evidence tests run alongside regression examples; no test dependency is bundled in the runtime ZIP. |
| [Nock](https://github.com/nock/nock/tree/618bb8d01ca7f38260c60e6c2d29ca2dcb38a767) | [MIT](https://github.com/nock/nock/blob/618bb8d01ca7f38260c60e6c2d29ca2dcb38a767/LICENSE) | HTTP mocking is useful conceptually; not integrated because the existing synthetic Playwright route fixtures and real authenticated loopback API tests meet the immediate need without another runtime dependency. |

## Imported code and local adaptations

[postal-format.js](../src/postal-format.js) adapts only the selected regular expressions from validator.js. The upstream license is preserved unchanged in [validator.js.txt](licenses/validator.js.txt), including its copyright and permission notice. The SHA-256 of the downloaded license text is `683b3c34623e01daad41cb2a3d0a93578c590f8d0206cbd8b0b579fb7def2603`.

Local code supplies bounded input validation, a generic fallback for countries outside the selected subset, canonical spaces/hyphens for Canadian, American, Japanese and Polish formats, optional blank postal code at the API boundary, and identical browser/server format checks. This does not verify address existence, delivery availability, or postal-code assignment. Countries excluded from the selected subset are not falsely assigned a precise national format; the previous generic syntax remains available. No account, address lookup, network call, additional dependency or browser extension is introduced.

The upstream license is included in the local test package alongside the adapted module. The supplier-specific research and original attributed fragments remain recorded in [supplier research](supplier-research.md).


## Reproducible property-based tests

The selected package is [fast-check v4.11.1](https://github.com/dubzzz/fast-check/tree/a20ed6ae8f6f66e3ce0ea26d8011705c6d105b12), from its [published package](https://registry.npmjs.org/fast-check/4.11.1), with exact lockfile integrity. The current v5 package requires Node 22.12 or newer; the chosen v4 release declares Node >=12.17 and is compatible with DIYexpress's Node >=20 target. The locked transitive [pure-rand v8.4.2](https://github.com/dubzzz/pure-rand/tree/be10b22b05c22242eb077388b0eb97882e9bbf87) is also MIT. The installed license text hashes match the upstream tagged [fast-check license](https://github.com/dubzzz/fast-check/blob/a20ed6ae8f6f66e3ce0ea26d8011705c6d105b12/LICENSE) and [pure-rand license](https://github.com/dubzzz/pure-rand/blob/be10b22b05c22242eb077388b0eb97882e9bbf87/LICENSE), respectively:

- fast-check: `b2bd24f5c975f659433271170b17e0a769b12ef8065bbca6dcd5511d57e94ce0`.
- pure-rand: `e9d6a94ab01c6c9ab68c099d3ba8dd9f8aca60f2e2250c2302275405fca9e806`.

[evidence-properties.test.cjs](../src/evidence-properties.test.cjs) runs five independently written properties, 7,600 seeded synthetic generated cases plus their assertions. Coverage includes integer BRL display round trips, independently calculated BigInt delivered lower bounds, exact budget reconciliation, unchanged-basket coupon outcomes and case-insensitive coupon deduplication. Fixed seeds reproduce failures; no external service is contacted. Only the existing three production packages are shipped in the runtime; these test-only packages and test sources are excluded from that ZIP.
