# Single-unit quote: implementation plan

**Goal:** select exactly one circuit and see missing parts, packs, images and BRL cost in one shopping list.
**Architecture:** reuse the existing circuit matrix, state, import and collector. Indicative quoting remains distinct from reviewed combinations. Offline, users receive searches and historical leads, not invented prices.

- [x] Test selection by component, purchase unit, pending shipping/taxes, ambiguous variants and unknown prices.
- [x] Implement integer-cent calculations and lead classification in the kit module.
- [x] Add the initial single-equipment mode, editable/importable BOM, shortage search buttons, per-component quote and preserved Workbench mode.
- [x] Test desktop/mobile dashboard and import without an external marketplace dependency.
- [ ] Update instructions, package, verify and publish only if authentication and tests permit.
