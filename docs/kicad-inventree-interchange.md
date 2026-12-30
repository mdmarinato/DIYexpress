# KiCad BOM and InvenTree mapping interchange

DIYexpress can read a declared bill of materials locally without launching an EDA
application, reading a schematic file, executing a simulator, contacting a
supplier API, or purchasing components.

## Import a KiCad BOM

In the KiCad Schematic Editor, use the symbol fields/BOM export dialog. Export a
CSV including **Reference**, **Value**, **Quantity** (or Qty), **Footprint**,
**MPN** (or Manufacturer Part Number), **Manufacturer**, **DNP** and **Exclude
from BOM**. Keep parts grouped only if they have the same electrical value,
physical footprint and manufacturer identity; export a single build variant.
For older KiCad workflows, export the native XML intermediate BOM
(`kicad-cli sch export python-bom` in supported KiCad releases), not the
schematic, PCB file, library or an arbitrary XML document.

The existing circuit/parts-list importer automatically recognizes a CSV with
reference and value headers, or KiCad XML with a native `export/components/comp`
structure. The local JavaScript API is also available:

```js
const report = PatchCircuit.parse(text, { filename: "design.csv" });
// Explicit alternatives: format: "kicad-csv" or "kicad-xml"
```

- Each row retains its exact reference designators, literal value, footprint,
  MPN, manufacturer and fabrication flags. Reference lists and simple ranges
  (e.g. `R1,R2` or `R1-R3`) are expanded deterministically. If quantity is
  present it must equal the reference count; an absent quantity may be derived
  only from exact, unique designators. Duplicate references, mixed component
  types, mismatched counts and malformed records are not guessed.
- Explicit DNP/excluded rows are preserved in `excluded`, outside the counted
  BOM. A missing CSV population/exclusion field is retained as unknown, with a
  warning to verify the export. Native KiCad XML fabrication properties are
  interpreted as flags, including the attribute-only form. The importer does
  not evaluate KiCad variant expressions or infer an intended population from
  descriptions, and never treats an unknown flag value as true or false.
- The nominal resolver accepts the supported physical resistor, capacitor,
  inductor, potentiometer, diode and identified IC types; an explicitly
  identified transistor family can be retained where the supported nominal
  model resolver can represent it. Unrecognized component types remain
  unresolved. Capacitor/inductor literals without units are not converted from
  package markings. KiCad's uppercase resistor M is mega (unlike SPICE).
- DIYexpress's existing equipment/quote catalog is through-hole oriented.
  Explicit SMD or unrecognized footprints and known incompatible DIP/polarity
  identities remain unresolved rather than mapping to an incompatible axial or
  DIP purchase suggestion. Distinct footprint/MPN/manufacturer metadata on
  rows with the same nominal code are not collapsed into one stock identity.
  A missing footprint does not establish physical fit.
- Review the original BOM before searching. A nominally complete report is not
  proof of physical fit, population, tolerances, ratings, pinout, electrical
  operation or stock. No project is created automatically if any source row
  remains unresolved. Excluded rows never become purchase requirements.
- The input limit is 500,000 characters and 10,000 components. The native XML
  reader also limits nesting and node count, rejects DTDs, entity definitions,
  external references, non-header processing instructions, duplicate
  attributes and malformed documents. It operates identically in the browser
  and Node.js, without evaluating XML code or resolving external entities.
  Uploaded schematics and their BOM content are untrusted local data.

## Export portable InvenTree mapping worksheets

Use local quantities, explicit source BOM metadata and the already collected
quote; the adapter returns four CSV text strings without writing a file or
calling InvenTree:

```js
const mapped = PatchBOM.exportInvenTree({
  parts: report.parts,
  labels: report.labels,
  rows: report.rows,
  stock: userDeclaredStock,
  quote: currentQuote,
});
// mapped.partsCsv, mapped.inventoryCsv,
// mapped.manufacturerPartsCsv, mapped.supplierPartsCsv
```

| Worksheet | Contents |
|---|---|
| Parts | Local DIYexpress part IPN, name, declared requirement, source refs, footprint/MPN/manufacturer when consistent, unit definition, review marker |
| Inventory | Only user-declared on-hand quantities; location/reference left blank for manual mapping |
| Manufacturer parts | Explicit source MPN and manufacturer only when consistent; no manufacturer inferred from an advertisement |
| Supplier parts | Primary/reserve candidate links and listing IDs, seller name if present, exact selected variant, separate observed/estimated/manual pack quantity, raw displayed offer price cents and currency when present |

The files are **portable mapping worksheets**, not an authoritative import
schema or a one-click InvenTree migration. Review the fields and backup the
destination database before any import. Map IPNs to existing/new parts, choose
the correct category and stock location, and resolve manufacturer/supplier
records and real supplier SKU in the destination version's import wizard. InvenTree
stores parts, inventory, manufacturer parts and supplier parts as separate
related objects; import and map those records in the appropriate order.
DIYexpress's AliExpress listing ID is not a supplier's SKU, so it is exported in
a separate column; SKU stays blank. Pack counts guessed from titles are not
presented as observed package quantities. No market stock count becomes
on-hand inventory, no displayed pack price becomes a delivered quote, and no
supplier records are created remotely. Imported/unreviewed alternatives,
incompatible/over-budget choices and unrelated domains are not exported as
supplier mappings. Excel-style formula prefixes are neutralized in all cells.

Quantity unit definitions are retained as local BOM units. For example, the
wire or solder consumable in DIYexpress may represent a minimum length or mass
rather than an InvenTree inventory base unit; configure the appropriate unit
and pack-size conversion before importing. Unknown costs, quantities and
reference fields remain blank.

## Design references and limits

Original local implementation; no upstream plugin or BOM script code was
copied and no remote supplier service is required.

- [KiCad 9 schematic editor: BOM generation and configurable fields](https://docs.kicad.org/9.0/en/eeschema/eeschema.html#generating-a-bill-of-materials)
- [KiCad 10 CLI: schematic BOM and XML workflows](https://docs.kicad.org/10.0/en/cli/cli.html)
- [KiCad native XML exporter (source structure reference)](https://gitlab.com/kicad/code/kicad/-/blob/7.99.0/eeschema/netlist_exporters/netlist_exporter_xml.cpp)
- [KiCost field conventions for references, MPN and quantities](https://kicost.readthedocs.io/en/latest/usage.html)
- [InvenTree importing data and mapping related records](https://docs.inventree.org/en/latest/concepts/data_import/)
- [InvenTree part identities](https://docs.inventree.org/en/stable/part/)
- [InvenTree manufacturers and manufacturer parts](https://docs.inventree.org/en/stable/purchasing/manufacturer/)
- [InvenTree supplier parts and pack sizes](https://docs.inventree.org/en/stable/purchasing/supplier/)

Controlled tests use synthetic BOM and marketplace data. They verify local
syntax handling and mapping behavior, not physical components, live supplier
data or compatibility with every InvenTree deployment/custom import schema.

A secondary local smoke check used the [official KiCad CLI XML fixture at a
pinned revision](https://gitlab.com/kicad/code/kicad/-/blob/058b337b00b73b9db09b233c619bd88128fe95e6/qa/data/cli/basic_test/basic_test.netlist.kicadxml)
from the public KiCad source mirror. All nine component records were read; all
nine properly remained unresolved because the design consists of SMD
components and test points outside the supported through-hole catalog. No
fixture content was copied into DIYexpress.
