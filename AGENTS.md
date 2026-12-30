# DIYexpress contributor instructions

- Preserve the public repository, versioned tags and existing published release assets. Do not enable Pages or modify other repositories.
- Work in `src/modelo.html` and source modules; regenerate `Painel.html` with `npm run build`.
- Never commit local state, browser profiles, credentials, postal codes, account screenshots or node_modules.
- Distinguish listings, user-confirmed variants and delivered totals. Do not bypass CAPTCHA or blocks. Never place orders, make payments, remove cart items or add items without confirmation.
- Use integer cents; never treat an unknown price as zero. Preserve A–E proposals and nine experiments; distinguish software, model and physical bench evidence.
- Run npm ci --ignore-scripts, npm test and package verification. Document tests and limitations in docs/release.md. Use vX.Y.Z tags and release titles matching the repository name.
- Use English by default for repository documentation, releases and app-owned messages. The UI supports English (default), Brazilian Portuguese and Spanish. Preserve technical identifiers, external interfaces and original licenses; Default country is Brazil, but country and optional postal code are editable globally. Request BRL without assuming currency conversion; never persist postal codes. Apply destinations only via visible marketplace controls and clearly report unresolved settings.
