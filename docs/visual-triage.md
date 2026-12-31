# Optional local visual triage

The standard DIYexpress search and quote workflow does not need image AI,
a model download, an external inference service, an API key, or a paid
dependency. This optional local CPU module compares a bounded product image
with a small predefined list of broad electronics categories. It does not
classify an exact resistance or capacitance, read colour codes, prove the
manufacturer or authenticity, count stock or packages, or establish
electrical/physical compatibility. A top result is a **provisional image
similarity observation**, not a calibrated probability. Text/specification
and actual variant observations remain the primary sourcing evidence.

## Explicit setup

Use Node.js 22+ and a supported CPU runtime (Node.js 22 or 24 LTS recommended).
From the extracted project root, run **Install optional tools.cmd** or
`node src/install-optional.cjs`. Select **2** to install or migrate the
local CPU model, **D** to verify it and **Q** to exit. Restart the host
and run `node src/visual-triage.cjs --status` for runtime status. See
[installation and upgrades](install.md) for persistent and portable storage.

Nothing invokes those steps automatically. The runtime package versions are
locked in the separate `vision-tools/package-lock.json`: Transformers.js
4.4.0 (Apache-2.0), Sharp 0.35.6 (Apache-2.0) and ONNX Runtime Node 1.31.1
(MIT, transitive). Optional native dependencies differ by platform. The
runtime occupied about 487 MiB unpacked on the tested Linux x64 machine; the
pinned model assets add 157,313,059 bytes (approximately 157 MB / 150 MiB).
The core ZIP must not include weights or optional node_modules.

The setup command downloads the selected q8 ONNX file and required
tokenizer/preprocessor assets at a fixed Hugging Face revision; each size and
SHA-256 digest is pinned in `vision-tools/model-manifest.json`. It verifies
each download before placing it in the model directory. The installer’s **D** option performs only local validation. An
unsupported network, native installation, or model checksum produces an
unavailable/error state; it never silently falls back to online inference.

## Run a local example

Use an image you own or have permission to inspect:

```sh
node src/visual-triage.cjs --image "./my-component.png"
```

The CLI accepts an explicit operator-supplied local image file only. The
programmatic interface accepts a Buffer, never a URL or arbitrary file path:

```js
const { visualStatus, triageImage } = require('./src/visual-triage.cjs')
const status = visualStatus()
const result = await triageImage(imageBytes) // a Buffer from the approved caller
```

Images are limited to 8 MiB, 4096 pixels per edge and approximately 12
megapixels. Decode allows static PNG, JPEG and WebP; other/animated types
are rejected. The image is resized locally and passed to the ONNX CPU
pipeline as an RGB pixel array. `allowRemoteModels=false`,
`local_files_only=true`, and disabled filesystem/browser caches prohibit
automatic model fetching during inference. There is no LLM cloud provider,
upload of pictures, or automatic external request. Image retrieval, if
provided by a caller, is a separate authorized and validated operation.

Results report `provisional`, `unavailable`, `invalid-image` or `error`,
the model identity and bounded top candidate categories and scores when
available. Scores must not directly determine a purchase or exclude a
valid listing. The category vocabulary includes PCB/perfboard, breadboard,
audio jack, resistor, capacitor, inductor, diode, IC, potentiometer, wire,
solder, battery/holder and other. Mixed products or unclear images can
produce inaccurate categories.

## Model attribution and limitations

- Model: [Xenova/clip-vit-base-patch32, pinned revision](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/4c1807b705b1d015fb032789cc4d221b23025a6f),
  MIT-licensed ONNX conversion of [OpenAI CLIP ViT-B/32](https://huggingface.co/openai/clip-vit-base-patch32).
  The quantized combined model SHA-256 is
  `0898a3facfdb27f0a041e57649b4989cfd094e4a0040d6ae75ed69917dfc7328`.
- Runtime: [Transformers.js 4.4.0 local model configuration](https://huggingface.co/docs/transformers.js/en/custom_usage),
  Apache-2.0; [ONNX Runtime](https://github.com/microsoft/onnxruntime), MIT;
  [Sharp](https://github.com/lovell/sharp), Apache-2.0.
- CLIP is trained for broad image-text similarity, not an audited electronics
  classification system. No accuracy, authenticity, physical validation or
  stock guarantee is claimed. The synthetic smoke fixture is not a real
  marketplace accuracy dataset.

The optional dependency and model verification test is separate from the
core. After setup:

```sh
cd src
DIYEXPRESS_TEST_VISUAL=1 node --test visual-triage.test.cjs
```

In PowerShell use `$env:DIYEXPRESS_TEST_VISUAL = '1'` before running the
test. Linux x64 test evidence: 3/3 passed with explicit model setup, real
ONNX CPU inference on a synthetic circuit-board-like illustration, no
outbound fetch attempts under a network trap. The default test invocation
runs the dependency-independent checks and intentionally skips actual model
inference unless the flag is enabled. Other platforms require local testing.
