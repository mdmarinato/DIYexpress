# DIYexpress · Circuit2DSP integration

The integration converts a **nominal bill of materials** from
[Circuit2DSP](https://github.com/mdmarinato/circuit-to-dsp) into inventory
parts, a shopping list, search suggestions and a costable custom DIYexpress
project. It does not convert audio to circuits, run SPICE, certify connections
or establish that a physical circuit will work.

Compatibility checked against
[v0.10.1](https://github.com/mdmarinato/circuit-to-dsp/releases/tag/v0.10.1)
without copying the runtime or modifying the upstream repository.

## Workflow

1. In Circuit2DSP, open a project or import a schematic and review component
   recognition. For private designs, prefer
   [local Studio](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/docs/install.md#run-locally).
2. Use a verified text netlist (`.cir`, `.netlist`, `.spice`, `.sp`, `.net`,
   `.txt`), recognized JSON graph downloaded from Studio, or Parts planner
   CSV/TXT. Import it in DIYexpress and review type, value, quantity and identity.
3. **Project:** the quantities are total nominal requirements, not available
   inventory. Add a project and search for shortages after subtracting actual
   stock. **Stock:** import only parts you truly own. Importing the same list
   twice as inventory can double the quantities.
4. Verify suffixes, nominal values, tolerances, power, packages, connections,
   ratings and extras (boards, jumpers, tools, supply, cables and connectors).
   Unconfirmed values stay pending. Record a price only after checking the offer,
   variant and pack quantity. Search suggestions are not offers or availability guarantees.
5. If the project includes entries without physical identification, correct
   the source or complete a reviewed CSV BOM before using it as a costable
   project. Partial import can help find known parts, but does **not**
   count as a complete project.

## Accepted formats

### CSV and TXT inventory/BOM

Optional `type,value,qty` header from the
[stock guide](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/docs/stock.md).
Comma, semicolon or whitespace separators are accepted. Quantities are
integers from 1 to 999999 per accumulated value. Example:

```csv
type,value,qty
R,10k,2
C,0.1uF,1
R,4k7,1
IC,TL074,1
D,1N4148,2
```

The 10 kΩ resistor and 100 nF capacitor map to DIYexpress matrix codes.
4.7 kΩ and TL074 receive stable identifiers for search, quotes and reuse in
other lists. TL074 identification does not imply a particular manufacturer
suffix or package; review the actual variant.

DIYexpress-only extras `BOARD,830pt`, `JUMP,set`, `HOLDER,3AAA`,
`CELL,AAA`, `JACK,P10-TS` are also accepted. These are local conventions,
not native Circuit2DSP stock import types.

### Flat SPICE or Markdown netlists

Local example inspired by the official RC examples:

```spice
.netlist
R1 in out 10k
C1 out 0 100nF
.end
```

Each designator represents one nominal part. This filter requires a 10 kΩ
resistor and a 100 nF capacitor. Wires and connectors do not appear in the
netlist and must be assessed separately.

- R, C, L and VR with positive literal values, including `4k7`, `4R7`,
  `2M2`, `0.1uF`, `10mH`, `1e3` and `1E-8`. Combined exponents and
  suffixes, formulas and variable parameters are unresolved.
- In SPICE, bare `M` means **milli**, not mega; use `meg` or `MΩ` for
  megaohms. In CSV, bare uppercase `M` is ambiguous. Capacitor value
  `104` without a unit is an SI literal (farads), **not** automatically
  interpreted as a 100 nF SMD marking.
- D, Q, J and M with recognizable physical part numbers are preserved as
  exact nominal candidates without substitutions. Generic models
  (DSI/DGE/DSCHOTTKY, ideal switches), mathematical sources, op-amps without
  a model number and virtual devices remain pending.
- Markdown: one fenced `spice`, `netlist`, `cir` or `net` block, or one
  explicit `.netlist … .end` block. Directives and original line numbers
  are reported. Multiple circuits in one file are not accepted.
- File inclusion, parameters, conditionals and subcircuit directives are
  blocked; external files are not read or alternate variants resolved.
  Export a flat netlist first. Simulation directives such as `.tran`
  and `.ac` are ignored with a warning and do not contribute to cost.
  This is not a general-purpose SPICE importer or connectivity validator.

### Recognized JSON graph

Accepts the version 1 connectivity graph defined in
[`circuit2dsp/circuit_graph.py`](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/circuit2dsp/circuit_graph.py):
`version:1`, `components` and `nodes`. Each component contains `id`,
`kind`, `pins`, numeric SI `value` (passives), `literal` and `origin`.
The `{graph: {...}}` envelope from official
[`app.py`](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/app.py)
is also accepted.

Quantities come from unique instances. Numeric and literal passive values
are compared to prevent silent discrepancies. Provisional image-recognition
graphs are not accepted as reviewed BOMs. For photos, KiCad XML, CAD
schematics or PDFs, first use Circuit2DSP recognition and review, export a
version 1 recognized graph or flat netlist, then import here. This module
does not directly perform OCR or read these formats.

## Export the list back

The module produces normalized `type,value,qty` CSV compatible with Parts
planner types R/C/L/VR/IC/D. Equivalent values are preserved without confusing
milli and mega. Local physical extras, Q/J/M and unresolved entries are not
exported into a format the official planner cannot accept; the omitted list
accompanies the result.

In **Circuit library → Parts planner**, import the CSV as inventory only if
it represents parts you own; otherwise keep it as a shopping requirements list.

## Tests and code

```sh
node --test src/circuit.test.cjs
```

Tests check real v0.10.1 examples and the recognized graph structure without
network calls at runtime:

- [loaded_rc.cir](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/examples/loaded_rc.cir):
  Git blob `f0633cb865a98b7719c13ef2a717e19369d50e44`; five instances,
  including new values.
- [bridge_rc.cir](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/examples/bridge_rc.cir):
  blob `3971735121e41cd402c9ed0a737f532c162efdd1`; six instances.
- [schmitt-oscillator.cir](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/fixtures/factory/schmitt-oscillator.cir):
  blob `5a64ffd11a6d6cbfaa76cd473d8824b029816d5c`; passives extracted;
  virtual supply and switch remain pending.
- JSON format was tested with a document reproducing the structure produced
  by `circuit_graph.py` (blob `9297d247d9970b9d9a62df3fc489b660e810d07a`),
  not with a real hosted Studio image conversion or session.

Local API: `PatchCircuit.parse(text,{filename,name,format})`, where format
may be automatic, CSV, SPICE, Markdown or graph. Returns `rows`, `parts`,
`labels`, `suggestions`, `unresolved`, `warnings`, `project`,
`customProjects`, `completeNominal` and `requiresReview`.
`customProjects` contains a BOM only if there are no pending records;
resolve name collisions before adding a project.
`PatchCircuit.exportReport(report)` returns CSV and omitted entries.
Input limited to 500,000 characters and 10,000 records; no command execution,
loading of referenced files or external access.

### References and licensing

- [v0.10.1 import guide](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/docs/import.md)
  and [v0.10.1 stock guide](https://github.com/mdmarinato/circuit-to-dsp/blob/v0.10.1/docs/stock.md).
- [Circuit2DSP upstream code](https://github.com/mdmarinato/circuit-to-dsp/tree/v0.10.1)
  is MIT-licensed. Short upstream test inputs are attributed here;
  [original license preserved](licenses/Circuit2DSP.txt). DIYexpress's
  JavaScript module is independent and local.

## Roadmap: bidirectional Studio handoff (not implemented)

- **Open in Circuit2DSP:** hand off a reviewed, supported circuit topology
  (not a BOM-derived or invented schematic). A local `.cir` file is the
  existing interchange option; one-click import into the hosted
  [Studio](https://circuit2dsp.mdmarinato.dpdns.org/) would need a compatible
  receiver and explicit confirmation before loading or submitting a design.
- **Open in DIYexpress:** export the active, verified circuit netlist or
  reviewed BOM from Circuit2DSP. File import remains the current workflow.
  A one-click reverse transfer would require a user-configured, reachable
  DIYexpress address; it must not enable public hosting automatically.
- Define a versioned, bounded topology/BOM transfer contract, preserve
  component identities and unresolved entries, and validate both receivers
  against real supported fixtures. Do not transfer credentials, inventory,
  prices, postal codes or private circuit data without the user's knowledge.
  Keep simulated models, physical parts and verified hardware evidence
  distinct.

These buttons and URL-based transfers are roadmap items, not current
features. No Circuit2DSP code or hosting changes have been made for them.
