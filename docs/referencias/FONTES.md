# Technical sources and verification scope

Documentation reviewed on 2026-12-30. The circuits in `../Circuitos.txt` are original simplified proposals, not copies of third-party schematics. These links substantiate limits and topologies, not assembly certification.

| Primary source | Verification and application |
|---|---|
| [TI CD40106B, SCHS097F Rev. F (March 2017)](https://www.ti.com/lit/ds/symlink/cd40106b.pdf) | Schmitt inverter function, pinout and 3–18 V supply. At 5 V/25 °C, typical thresholds are 2.9 V and 1.9 V, positive range 2.2–3.6 V and negative range 0.9–2.8 V. These are not numerical guarantees at 4.5 V. |
| [TI CD4017B/CD4022B, Rev. C](https://www.ti.com/lit/ds/symlink/cd4017b.pdf) | Ten-output counter; active-high reset, clock pin 14, inhibit pin 13, Q8 pin 9. Q8 to reset produces eight steps, not nine. |
| [TI SCEA046, Understanding Schmitt Triggers](https://www.ti.com/document-viewer/lit/html/SCEA046) | Figure 3 illustrates the RC Schmitt inverter oscillator. The other logic family's example explains the principle, not IC interchangeability. |
| [Music From Outer Space, Wacky Sound Generator, operation](https://musicfromouterspace.com/analogsynth_new/WSG2010/wsg_page2.html) and [original schematic](https://musicfromouterspace.com/analogsynth_new/WSG2010/schematicpg1_schem.pdf) | Real CD40106 synthesis, mixing and modulation example; its supply and other components differ from the DIYexpress BOM. We do not reproduce the schematic. |
| [Adafruit, Four Channel Audio Passive Stereo Mixer: Circuit Diagram](https://learn.adafruit.com/four-channel-audio-passive-stereo-mixer/circuit-diagram) | Precedent for resistively isolated passive audio summing; DIYexpress uses two mono channels, not this circuit or its BOM. |
| [Vishay 1N4148, document 81857](https://www.vishay.com/docs/81857/1n4148.pdf) | Cathode marking and I/V characteristics. Forward voltage depends on current and temperature; diode gate threshold margin remains a risk. |
| [TI CD4093B](https://www.ti.com/lit/ds/symlink/cd4093b.pdf) | Two-input Schmitt NAND gate, alternative for gated oscillators; not a direct CD40106 replacement. |
| [TI CD4066B](https://www.ti.com/lit/ds/symlink/cd4066b.pdf) | Bilateral switches; audio within supply rails and on-resistance limitations. |
| [Princeton Technology PT2399](https://www.princeton.com.tw/en-us/Products/Multi-Media-Audio/Echo-Processor/EP-PT2399), datasheet V1.9 | Echo processor, nominal 5 V supply, range 4.5–5.5 V. AAA cells discharge below this limit; the application circuit uses decoupled 5 V. |
| [Diodes Inc. PAM8403, datasheet](https://www.diodes.com/datasheet/download/PAM8403.pdf) | Rated power depends on voltage, load and distortion. Bridge outputs are unsuitable for headphones or ground connections. |
| [Analog Devices MAX9744](https://www.analog.com/en/products/max9744.html) | Stereo class-D amplifier, supply and digital control. Verify the chosen module; never assume rated power from any supply. |
| [Microchip MCP4725, DS20002039E](https://ww1.microchip.com/downloads/aemDocuments/documents/MSLD/ProductDocuments/DataSheets/MCP4725-Data-Sheet-20002039E.pdf) | 12-bit DAC, 2.7–5.5 V supply, supply-referenced output, load limits and decoupling. Not a headphone output. |

## Changes in 2.0

- The BOM separates board/jumpers and holder/cells; packs can supply multiple components. Cables, monitor/buffer, signal sources and tools must be owned or budgeted.
- Tremolo includes an additional 10 kΩ input current-limiting resistor.
- The siren alternates two oscillators with complementary diode gates; the older resistive injection could fail to produce two pitches. The BOM adds 2 diodes, one 10 nF capacitor and one 100 kΩ resistor compared with the earlier siren.
- Gate, tremolo and siren remain experimental, not guaranteed circuits. Verify threshold margin at actual 4.5 V and audio loading.

## Evidence levels

1. **BOM / software:** arithmetic coverage of nine schematics and five cart targets. No physical measurement.
2. **Ideal mathematical model:** run `node docs/referencias/auditoria-audio.cjs` from the project root. RC model with typical thresholds, ideal logic, approximate diode and divider/filter calculations. No vendor model, parasitics, thermal variation, electrolytic leakage, variable loading or real transients. It is an independent plausibility check, not a SPICE simulation.
3. **SPICE simulation:** not performed. Specific models and actual loads remain to be defined.
4. **Physical bench:** not performed. Validate all nine breadboard circuits and then simultaneous trio E using the Circuitos.txt checklist before treating the musical device as functional.

Optional expansions are not automatically counted among the nine projects. Adafruit code references are optional and not loaded by the app. See their license and identity files.
