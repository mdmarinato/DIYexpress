# Assembly and compatibility (3.4)

DIYexpress can quote a **single nominal assembly** on a solderless breadboard
or on a soldered universal through-hole perfboard. The PCB option replaces
the breadboard accessories with a physically appropriate *candidate* blank
isolated-pad board and assembly consumables. It is not a custom etched,
fabricated, routed or verified PCB. The app does not produce layout,
Gerbers, drill files, pin-to-pad mapping, enclosure drawings or evidence of
physical fit.

## Assembly modes

- Breadboard: preserves all original A–E and individual equipment BOMs.
- PCB: for built-in circuits only, replaces each BOARD with one PCB, each JUMP
  with one WIRE, and includes one SOLDER unit per board. All circuit
  components and quantities stay unchanged. The PCB unit is a universal
  isolated-pad, 2.54 mm-pitch through-hole perfboard **at least 70 × 90 mm**,
  a conservative initial purchasing target, not a verified layout size.
  Reject stripboard, blank copper-clad, SMD-only adapter and solderless boards
  as equivalent. Check actual pad count, spacing, orientation and clearances.
- WIRE: an insulated solid hookup-wire unit of at least 1 m, 22–26 AWG.
  SOLDER: at least 10 g of electronics-compatible flux-core solder. These
  are budgeting purchase units, not measured wiring/solder consumption.
  Verify wire length, insulation, solder alloy and flux; no acid plumbing flux.
- Sockets are optional rather than mandatory: the specified DIP ICs can
  be soldered directly following their handling/temperature instructions.
  A correctly sized DIP socket may be separately budgeted if desired.
- User-supplied and imported BOMs are left untouched even in PCB mode. Never
  infer their layout from parts alone.
- Simultaneous mode budgets separate assembly accessories per built circuit.
  Serial mode remains a reusable-parts comparison, not a claim that multiple
  soldered circuits share one finished PCB. For independently permanent
  assemblies select one at a time or budget simultaneous builds.

A soldered assembly also requires appropriate tools (electronics soldering
iron, stand, cutters, ventilation, eye protection and multimeter), enclosure,
standoffs, fasteners, mounting provisions, insulation, strain relief, cables,
external audio source and monitor/buffer when applicable. These are not
silently included in the nominal BOM; confirm ownership or budget separately.
Do not solder energized circuits or connect prototypes to mains or speaker
outputs. No physical fit, solder-joint quality, electrical safety or hardware
performance has been validated.

## Loaded RC ladder

Source: [Circuit2DSP v0.10.1 loaded_rc.cir](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/examples/loaded_rc.cir),
Git blob `f0633cb865a98b7719c13ef2a717e19369d50e44`.
See [catalog-3.3.md](catalog-3.3.md) for actual topology and source attribution.

| Qty | Component | Buying target |
|---:|---|---|
| 1 | R1 | 10 kΩ through-hole axial resistor, ≥1/4 W, 1% preferred |
| 1 | R2 | 15 kΩ through-hole axial resistor, ≥1/4 W, 1% preferred |
| 1 | RLOAD | 22 kΩ through-hole axial resistor, ≥1/4 W, 1% preferred |
| 1 | C1 | 100 nF nonpolar through-hole film or ceramic capacitor, ≥10 V |
| 1 | C2 | 47 nF nonpolar through-hole film or ceramic capacitor, ≥10 V |
| 2 | J | 6.35 mm mono TS female jack, wired/panel type with suitable terminals |
| 1 | PCB | ≥70 × 90 mm isolated-pad, 2.54 mm pitch through-hole universal perfboard |
| 1 | WIRE | ≥1 m, insulated solid 22–26 AWG hookup wire |
| 1 | SOLDER | ≥10 g electronics flux-core solder |

This is passive, without a power supply. Use a compatible DC-free
low-level audio source; no phantom power. Provide a high-impedance
monitor/buffer (preferably 1 MΩ), begin with low gain. The source netlist
already includes a 22 kΩ load, so an external load changes response.
Do not use a headphone or power output as a source without appropriate
interface. A real assembly requires mapping the actual layout, checking
pad/lead spacing, wiring jack tips and common sleeves, confirming continuity
and no shorts before audio connection.

## Compatibility evidence

`partSpecs` stores nominal target, package, tolerance, power, voltage,
polarity and review notes. Unspecified ratings stay explicitly unspecified.
`projectSpecs` stores source, signal, supply, load, external requirements and
cautions. `compatibilityFor(name,assembly)` returns those requirements plus
the assembly-mode BOM. These requirements are derived from documented
circuit designs, not verified marketplace listings. The assembly recommendation
cannot certify seller variants, actual dimensions, pad fit, current capacity,
thermal behavior, wiring, electrical function or performance.

For the original nine circuits, see [Circuitos.txt](../Circuitos.txt) and
[technical sources](FONTES.md). The three passive additions are documented in
[catalog-3.3.md](catalog-3.3.md); notably the RL low-pass has a comparatively
low input impedance (~147 Ω before coil resistance), so requires a suitable
current-capable buffered source. For CD40106BE and CD4017BE, consult the
respective TI datasheets for their actual DIP packages and supply/pinout
before soldering. The PCB option does not change the circuit topology.

Software verification: `node --test src/assembly.test.cjs src/catalog.test.cjs src/bom.test.cjs src/circuit.test.cjs src/optimizer.test.cjs`.
Tests check BOM conversion, retained legacy and imported behavior, exact
catalog counts, accessory CSV compatibility, optimization and cuts under
the selected assembly mode, and metadata presence. No physical bench,
SPICE simulation, custom-layout verification or live listing compatibility
test was performed by this catalog work.
