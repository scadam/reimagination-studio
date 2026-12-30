# The connector's contract

Copilot Cowork drives Reimagination Studio through an MCP endpoint, `/api/mcp`. This folder holds the contract of that endpoint: the 56
tools, their descriptions and their schemas, and a conformance run that plays the plugin's skills against a Studio. How the endpoint
works, and how to connect Cowork to it, is in [docs/connector.md](../../connector.md).

| Path | What it is |
|---|---|
| `contract/make_tools.py` | Writes `contract/tools.json`. Change tools here, never in the JSON. |
| `contract/terms.json` | The words an organisation uses for its CRM and its account records, and the form of an opportunity number. |
| `contract/tools.v1.json` | The first contract, which later ones must stay compatible with. |
| `conformance/` | Fifteen scenarios, S0 to S14, and the report they write. The Studio's own tests run them (`conformance.test.ts`). |
| `scripts/` | Development keys and tokens, to run the connector without Microsoft Entra. |

## Changing the contract

```
python docs/reference/mcp-endpoint/contract/make_tools.py
```

It checks the contract against version 1.1.0 and Cowork's limits (descriptions of at most 1,024 characters, no `$ref`, schemas at most six
levels deep). Then copy `contract/tools.json` to `apps/studio/src/lib/studio-mcp/contract/` and run `npm run check:mcp`: the two copies must
be equal. A new tool also needs a handler in `apps/studio/src/lib/studio-mcp/tools.ts`.

## Running the conformance scenarios

Against a Studio on your machine, with keys made for the purpose (Node 24 or later):

```
cd docs/reference/mcp-endpoint
node scripts/dev-keys.ts
```

Start the Studio with `STUDIO_LOCAL=1`, `STUDIO_DEMO=1`, `MCP_TEST_JWKS_FILE` set to `.dev/jwks.json` and `MCP_TEST_CONFIG_FILE` to
`.dev/dev.json` (full paths), then:

```
node conformance/run.ts --url http://localhost:3000/api/mcp --dev-tokens
```

The report is written to `reports/`, which git ignores. A Studio that is deployed refuses to start with the test keys.
