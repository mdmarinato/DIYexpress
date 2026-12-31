# Optional local visual evidence

The OCR and barcode tools are **optional**, run locally, and are not installed by the normal DIYexpress launcher. They read text and codes from image pixels. They do not verify an electronic specification, counterfeit status, seller, availability, delivery cost or physical compatibility. Any text, URL or instruction found in an image is untrusted evidence; the application never follows it.

## Install (optional, no API account)

Use Node.js 20+ and npm. Run **Install optional tools.cmd**, or run `node src/install-optional.cjs` from the extracted project root on any supported OS. Choose **1** for OCR, **D** to verify the installation and **Q** to exit. See [installation and upgrades](install.md) for persistent and portable storage. Restart the host to pick up newly installed tools.

Installation downloads the pinned npm packages; runtime OCR and barcode decoding do not download assets or use a remote inference API. The preparer checks SHA-256/size of the pinned local Tesseract WASM/core and English/Portuguese language files and copies only the two traineddata files. Missing, replaced, or unprepared files disable the corresponding engine. The normal app remains usable with no optional packages installed. Optional packages, copied assets, model files, and private images are not included in the base ZIP or Git history.

## Evidence and limits

- Input: an uploaded PNG or JPEG, up to 5 MiB and 4,194,304 decoded pixels, at most 4096 pixels per side. Interlaced PNG, unsupported encodings and malformed images are rejected; WebP/AVIF are not decoded. Do not alter a marketplace image URL to guess an alternative format.
- Marketplace photo: available only from an exact selected variant in the host's trusted crawler cache, by listing ID, variant key and observed date. The optional fetch accepts only validated AliExpress CDN image URLs, no cookies, no redirects, no generic listing gallery fallback and no arbitrary caller URL. If the exact variant photo is missing or unsupported, upload a local image manually; it remains user-provided evidence.
- A SHA-256 identifies the analyzed original bytes. Local uploads always have local-upload provenance; only the internal exact observed-photo loader can produce selected-variant provenance. No image bytes are written to the progress/state cache.
- OCR output: up to 20 nonempty bounded lines with overall engine recognition confidence (0–100) repeated per line. This is **not** confidence in the electrical interpretation. Barcode decoding reports at most one bounded code; decoded URLs stay text and are never opened.
- One worker at a time, 45-second deadline; malformed or unsupported images and engine failures do not create a claimed match. Engine availability is separately reported. Pixel readings must be corroborated against listing text, selected SKU, manufacturer datasheet and the actual part.

## Local host API

`src/visual-evidence.cjs` exports:

- `status()`: synchronous installed/prepared state, individual engine readiness, versions and limits.
- `analyse({bytes, engines:{ocr:true, barcode:true}})`: local Buffer bytes; no arbitrary URL.
- `loadObservedImage({listingId, variantKey, observedDate}, {lookupListing})`: trusted server callback resolves the collector's observed item and matching variant. Returns bounded bytes and exact provenance. The opaque internal evidence marker survives object spread but not JSON serialization.
- `analyseListing(selection, {lookupListing})`: convenience wrapper. The result can include status, listing ID, selected variant, SHA-256, image provenance/date, analysis date, dimensions, extracted text, barcode observations, engine versions and uncertainty notices. No purchase/cart/model-provider operations.

## Version and license references

- [Tesseract.js](https://github.com/naptha/tesseract.js/blob/master/LICENSE.md) 7.0.0 and [Tesseract.js core](https://github.com/naptha/tesseract.js-core) 7.0.0: Apache-2.0.
- English and Portuguese `@tesseract.js-data/*` 1.0.0 packages declare MIT in their npm metadata. The `4.0.0_best_int` language data are derived from [Tesseract best traineddata](https://github.com/tesseract-ocr/tessdata_best/blob/main/LICENSE) (Apache-2.0), as documented by the [packaging project](https://github.com/naptha/tessdata/blob/gh-pages/README.md). Retain original notices; no traineddata files are redistributed in the base package.
- [ZXing JS](https://github.com/zxing-js/library/blob/master/LICENSE) 0.21.3: shipped package LICENSE is Apache-2.0 plus third-party notices; npm metadata says MIT. Retain the actual shipped license and notices, rather than assuming metadata supersedes them.
- [PNGJS](https://github.com/pngjs/pngjs) 7.0.0: MIT. [jpeg-js](https://github.com/jpeg-js/jpeg-js) 0.4.4: BSD-3-Clause.

The optional lockfile pins package integrity and transitive dependencies; the asset manifest separately pins the exact local runtime core and language binaries. The project does not redistribute optional npm files in its base ZIP. This integration uses the public libraries as dependencies, not copied source code.

## Qualification

Controlled tests cover an original synthetic capacitor marking (100nF / 50V) as PNG and JPEG, a generated synthetic QR value that is never opened, no generic image fallback, rejected arbitrary domains and redirect responses, bounded local input and fake selected-image responses. Real OCR and decoding were exercised on Linux with the installed optional packages; the optional-disabled path is tested separately. No user photo, actual marketplace photo, live-network behavior, authenticity classification or physical device was used to certify this feature. The user still needs to test optional installation and selected photos on their Windows PC.

## Local price crop fallback

During a normal, accessible product page inspection, if the visible DOM price is missing or ambiguous and optional OCR is already installed, DIYexpress can inspect a single bounded crop of the visible current-price control. It never captures the full page, account information, a CAPTCHA or a blocked page. Only one confidently recognized BRL amount is stored as an **unconfirmed listing hint**; no screenshot bytes or raw recognized text are saved. It does not prove SKU, pack count or delivered price and never silently enters the quote subtotal. Manual verification remains available.
