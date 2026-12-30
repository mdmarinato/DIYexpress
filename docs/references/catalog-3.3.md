# Equipment catalog additions (3.3)

The three additions are original Circuit2DSP passive example networks from
[v0.10.1](https://github.com/mdmarinato/circuit-to-dsp/releases/tag/v0.10.1).
Each network below uses the exact nominal quantities in its upstream netlist,
plus one 830-point breadboard, one jumper set and two 6.35 mm TS female jacks
with breadboard wires/adapters for a local standalone input/output build.
No housing, external power supply, monitor, buffer, cable or tools are implied.

The examples have model-based reference evidence upstream. DIYexpress verifies
nominal parts extraction and quote-inventory compatibility only. We did not
physically build or measure the networks, and no live marketplace price,
availability or physical performance is guaranteed. The original A–E kits
and nine reconfigurable experiments remain unchanged.

## Loaded RC ladder

[Source netlist](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/examples/loaded_rc.cir)
· blob `f0633cb865a98b7719c13ef2a717e19369d50e44`.

| Reference | Nominal value | Quantity | DIYexpress code |
|---|---|---:|---|
| R1 | 10 kΩ | 1 | R10 |
| R2 | 15 kΩ | 1 | EXT_R_15EP3 |
| RLOAD | 22 kΩ | 1 | EXT_R_22EP3 |
| C1 | 100 nF | 1 | C100 |
| C2 | 47 nF | 1 | EXT_C_47EN9 |

Input tip → R1 → stage → R2 → output tip. C1 connects stage to ground;
C2 and RLOAD connect output to ground. Both jack sleeves share ground.
This is a fixed two-stage passive low-pass with explicit 22 kΩ load,
not a potentiometer ladder or the earlier adjustable Filter. Its DC
divider already attenuates the signal; additional load changes response.

## Parallel LC resonator

[Source netlist](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/examples/parallel_resonator.cir)
· blob `62a314b317578298b18acbf995af8d375228455c`.

| Reference | Nominal value | Quantity | DIYexpress code |
|---|---|---:|---|
| R1 | 1 kΩ | 1 | EXT_R_1EP3 |
| C1 | 100 nF | 1 | C100 |
| L1 | 10 mH | 1 | EXT_L_1EN2 |

Input tip → R1 → output tip; C1 and L1 are in parallel from output to
ground. Common sleeves. This is a passive resonant/band-selection network,
not a powered oscillator, amplifier or complete synthesizer. Ideal resonance
1/(2π√LC) ≈ 5.03 kHz; inductor DC resistance, parasitic capacitance and source/
load impedance affect center response, bandwidth and level.

## RL low-pass

[Source netlist](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/examples/loaded_rl.cir)
· blob `efb5820ff86c0681b1b8cc05280a9ed496f6be5a`.

| Reference | Nominal value | Quantity | DIYexpress code |
|---|---|---:|---|
| R1 | 47 Ω | 1 | EXT_R_47EP0 |
| L1 | 10 mH | 1 | EXT_L_1EN2 |
| R2 | 100 Ω | 1 | EXT_R_1EP2 |

Input tip → R1 → L1 → output tip; R2 from output to ground. Common
sleeves. Ideal zero-source-impedance cutoff (47 + 100)/(2π × 0.01) ≈
2.34 kHz, with DC gain 100/147. This circuit can present a comparatively
low input impedance (~147 Ω at low frequencies before coil DC resistance).
Use only a suitably current-capable buffered low-level source rated for
that load; do not connect weak guitar pickups, unknown line outputs or
power/speaker outputs. If the source cannot safely drive this load, select
the RC ladder instead or budget an appropriate buffer separately.

## Common physical requirements

- Use 1/4 W resistors, preferably 1% tolerance, suitable nonpolarized
  capacitors rated at least 10 V, and a 10 mH inductor with verified
  nominal inductance, DC resistance, current and frequency rating.
  Labels are nominal: verify form factor, tolerance, package and rating.
- Confirm source and monitor compatibility. Use DC-free, low-level
  signals and a high-impedance monitor/buffer. Do not use phantom power,
  mains or speaker outputs. No headphones directly connected.
- Check continuity and ground connections before connecting external
  audio. Include needed cables, source/buffer, monitor, and tools in the
  budget separately; the BOM is not a complete physical setup.
- Test reproducibly: `node --test src/catalog.test.cjs src/bom.test.cjs`.
  The tests compare the built-in catalog to the original netlist's extracted
  part counts, then verify CSV round-trip and preserved A–E behavior.

The Circuit2DSP source is MIT-licensed; original netlist fixtures are
attributed and the license is retained in [Circuit2DSP.txt](../licenses/Circuit2DSP.txt).
