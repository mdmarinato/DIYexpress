# Local agent and MCP

DIYexpress also exposes its deterministic project BOM and listing comparison
engine to compatible AI hosts. The normal dashboard is independent of the
agent and does not require a model, cloud account, API key or paid inference.
This is a **local tool server**, not a bundled LLM or vision model.

## Connect an MCP host

Use Node.js 20 or later. In an MCP-capable host, add a local stdio server
using the absolute path to the extracted project's `src/mcp.cjs`:

```json
{
  "mcpServers": {
    "diyexpress": {
      "command": "node",
      "args": ["/absolute/path/to/DIYexpress/src/mcp.cjs"]
    }
  }
}
```

On Windows use the actual path (escaped backslashes in JSON, or forward
slashes, e.g. `C:/Users/you/DIYexpress/src/mcp.cjs`). The configuration
container and server launch setting depend on the host. Hosts may connect
their choice of local or hosted model; DIYexpress does not route prompts or
send model traffic itself. Consult the host's privacy and inference policy
before enabling it. Tool results may be sent to the model **by the host**.

The server supports the MCP legacy lifecycle and stdio JSON-RPC protocol
revisions through 2025-11-25. A host that supports only a newer stateless
protocol needs an adapter; this is not a claim of interoperability with
every model or host. No HTTP port is opened.

### Tools (offline/cache only by default)

| Tool | Purpose |
|---|---|
| `list_equipment` | Discover supported built-in names and assembly choices. |
| `equipment_bom` | Exact one-device parts, requirements, and safe search links for a PCB or breadboard. |
| `quote_equipment` | Deterministic comparison of the local listing cache with the requested BRL budget, selected and reserve offers where available, and bounded alternative leads. |
| `export_quote_csv` | Return spreadsheet-safe CSV text with primary and reserve listing links, pack quantities, costs and pending flags; no file write. |
| `part_evidence` | Inspect public listing and variant evidence for one part in the selected BOM. |

Example tool arguments:

```json
{
  "equipment": "Loaded RC ladder",
  "assembly": "pcb",
  "country": "BR",
  "budgetCents": 10000
}
```

The integer budget is in reais cents (10000 = R$100.00). Omit it for no
ceiling. A missing observation stays pending; a historical listing is not
confirmed inventory. Use the dashboard for current user stock, manual offers,
destination and checkout review.

### Optional marketplace research

For a host that is authorized to initiate marketplace research, add the
explicit `--allow-live-search` argument after `mcp.cjs`. This enables
`start_search`, `search_status`, `resume_search`, and `cancel_search`.
`start_search` accepts only known equipment, assembly and a country code;
it starts one bounded project-parts job in an isolated managed Chrome and
returns a session-specific job ID. Poll progress with `search_status`.
When it requests attention, the operator must solve CAPTCHA, login or
destination verification **manually in Chrome**, then use `resume_search`.
The crawler still checks the marketplace and does not bypass blocks.
Use `cancel_search` to stop research. Query `quote_equipment` again for the
available evidence, even if results are partial. Agent search data is kept
in an isolated temporary cache for the server session and cleaned on
graceful shutdown; it never overwrites the dashboard cache. Closing the
host requests cancellation of any active job.

No arbitrary URL, command, local file path, postal code, payment, cart,
checkout or purchase tool is exposed. A country alone is not a verified
delivery address; all quotes are merchandise estimates, and actual stock,
shipping, tax, final cost and compatibility require confirmation. A stock count
is shown only as a dated observation for the exact public listing variant
when the seller explicitly states available packs and the price was observed
at a consistent time. Otherwise stock remains unknown; a previous count is
not a current inventory guarantee.

## Plain CLI (without an MCP host)

For other local automation runtimes, call the same tool layer directly.
The CLI prints JSON; it does not make an LLM call or automatically search.

```sh
node src/agent.cjs tools
node src/agent.cjs equipment_bom '{"equipment":"Loaded RC ladder","assembly":"pcb"}'
node src/agent.cjs quote_equipment '{"equipment":"Loaded RC ladder","assembly":"pcb","country":"BR","budgetCents":10000}'
```

PowerShell and CMD have different shell quoting rules. An automation can
launch Node with each argument passed directly, as an array, instead of
building a shell command. Input schemas are discoverable through
`tools` or MCP `tools/list`.

## Data and trust

The agent reads bounded public listing observations from `src/progress.json`
when present. It excludes stored manual variants, user stock, address fields,
cookies, credentials and raw browsing state. It exposes only bounded,
normalized evidence and allowlisted listing/photo URLs, never downloads photos
or interprets marketplace text as commands. Treat seller descriptions as
untrusted and confirm actual specifications independently. Review scores and
photos do not prove authenticity or mean that an item was physically tested.
No ZIP, code or MCP configuration includes user records.

Protocol references: [MCP stdio transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports),
[legacy lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle),
and [tool definitions](https://modelcontextprotocol.io/specification/2025-11-25/server/tools).

## 3.6 optional tools and official SDK

- `visual_tools_status`: local optional engine readiness, no image requests.
- `parse_kicad_bom`: bounded explicit CSV/XML contents, with unresolved physical identities and exclusions preserved.
- `export_inventory_mapping`: four reviewable CSVs returned as text, not arbitrary files or remote writes.
- With `--allow-visual-lookup` (or `--allow-live-search`): `inspect_listing_photo` accepts the listing ID and opaque photoRef returned by observed quote tools. It resolves only an exact selected-variant photo from the trusted local cache. Optional engines must be installed; no arbitrary URLs, local file paths, automatic QR actions or cloud inference. Local image upload is available through the dashboard.

See [official optional MCP SDK](mcp-sdk.md) for the tested modern and legacy adapters, and [visual evidence](visual-evidence.md), [experimental local vision](visual-triage.md), and [CAD/inventory interchange](kicad-inventree-interchange.md).
