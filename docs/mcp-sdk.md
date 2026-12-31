# Optional official MCP SDK adapter

The standard DIYexpress dashboard and dependency-free `src/mcp.cjs` server stay
available. This opt-in adapter exposes the **same** local agent tool catalog to
MCP hosts using the official TypeScript SDK, including the 2026-07-28 protocol
and legacy initialization. It does not replace the search, BOM, ranking or
browser modules and is not a model or a paid inference service.

## Install and connect

Node.js 20 or later is required. From the extracted project directory, run
**Install optional tools.cmd** or `node src/install-optional.cjs`. Select **3**
to install or migrate the SDK, **D** to verify it and **Q** to exit.
For [portable installs](install.md), pass `DIYEXPRESS_PORTABLE=1` to both
the installer and your MCP host. For per-user installs, the host needs
the same user data directory as the installer.

The package lock pins the optional adapter's runtime dependencies. Install needs
registry access once; the adapter does not download packages on startup. Skip
this entire installation if the normal local agent and dashboard meet your needs.

Use this example in your MCP host's local stdio configuration, replacing the
path and configuration container as appropriate for your host:

```json
{
  "mcpServers": {
    "diyexpress": {
      "command": "node",
      "args": ["C:/Projects/DIYexpress/mcp-sdk/server.mjs"]
    }
  }
}
```

Use forward slashes in Windows JSON paths, or escape each backslash. On other
systems use the actual absolute path to `mcp-sdk/server.mjs`. No HTTP port is
opened; JSON-RPC is sent through stdout, never user-facing console messages.
The server automatically handles modern protocol discovery and legacy clients.
SDK v2 clients can opt into protocol negotiation (`auto` or an explicit pin).

The default catalog uses the same local deterministic/cache-only agent as the
standard MCP server (see [local agent and MCP](mcp.md)). To opt into the shared
bounded live browser/search workflow, append `--allow-live-search` to the
arguments. To opt into supported listing photo evidence lookup without enabling
live search, use `--allow-visual-lookup`. The adapter does not add new permissions
or purchase functionality. CAPTCHA, login, stock and final delivery charges still
require verification by the operator. The adapter does not send prompts to any
model. The MCP host may transmit tool results to its own selected model; check
its privacy and inference policy before connecting it.

## Dependencies and verification

| Package | Pinned release | License | Role |
| --- | --- | --- | --- |
| [`@modelcontextprotocol/server`](https://www.npmjs.com/package/@modelcontextprotocol/server/v/2.6.0) | 2.6.0 | Apache-2.0 | Runtime |
| [`zod`](https://www.npmjs.com/package/zod/v/4.6.7) | 4.6.7 | MIT | Runtime schema bridge |
| [`@modelcontextprotocol/client`](https://www.npmjs.com/package/@modelcontextprotocol/client/v/2.6.0) | 2.6.0 | Apache-2.0 | Integration tests only |
| [`@modelcontextprotocol/sdk`](https://www.npmjs.com/package/@modelcontextprotocol/sdk/v/1.32.3) | 1.32.3 | MIT | Legacy client test only |

The dependencies are installed from the public registry, not copied into the
project or bundled with the standard launcher. Their own installed distributions
include license notices. Sources: [official SDK repository](https://github.com/modelcontextprotocol/typescript-sdk),
[stdio server guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/stdio.md),
[tool registration](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/servers/tools.md),
[client guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/get-started/first-client.md).

Run the optional SDK integration suite locally:

```sh
npm ci --prefix mcp-sdk --ignore-scripts
npm --prefix mcp-sdk test
```

The tests spawn actual SDK-connected subprocesses, pin the modern protocol
revision and assert the `server/discover` handshake, exercise the legacy SDK,
check local BOM, quote and export, reject malformed/unknown arguments, confirm
live tools are opt-in, and exercise asynchronous result handling. No test makes
real marketplace requests or purchases. This is protocol interoperability
coverage, not evidence of every host's compatibility or successful marketplace
access on a specific user's computer.
