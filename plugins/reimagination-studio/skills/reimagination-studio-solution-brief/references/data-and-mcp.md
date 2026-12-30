# Demonstration data: files or MCP

## Decide for each input

For every input the process needs, record in brief.json `data_sources`: the input, where it lives today, the approach (`file`, `mcp` or `both`) and why.

1. **Default to files.** Documents, templates, approved libraries, prior outputs, policies, correspondence, transcripts, and the exports people already make for this work are files in Microsoft 365.
2. **Choose MCP only when all three hold:** the data lives in a system of record (ERP, CRM, HR, ITSM, identity, core banking, claims, ticketing); practitioners look records up by key, or the data changes too quickly for an export to be fair; and the work is not usually run from a periodic export.
3. **If people already export to Excel for this work, use the export,** even where production would use MCP, and say so: "the proof of concept uses an export; production reads the system through an MCP server".
4. **Never invent a system.** Name the customer's system only if research found it. Otherwise write "[Customer to confirm: system of record]" and use a generic server name such as `erp-invoices`.
5. **Never depend on a live customer system in the demonstration.** MCP data is served from synthetic records on a demo server.

## Demonstration files

- Use only the inputs needed for a representative case. Match the user's incoming files, field order, sections, units and dates. Preserve the stated source location and selection rule in the skill; use synthetic substitutes in the demo.
- Realistic volume and structure. A questionnaire has its full question count; a library has its full set of entries; identifiers, dates and names agree across files.
- Start with normal work. Match the accepted output example, including the recipient and what they do next. If a genuine exception changes the result, record its source file and exact marker; otherwise omit it.
- Branding follows the user's choice: the customer's own name for the organisation, or a fictitious one. Third parties and all people are always fictitious. The build labels every file as synthetic (headers, footers, an "About this file" sheet, the README).
- Never copy real customer content, figures or personal data into a file. Shape the files like the customer's material and write them fresh.
- Large tables: write a short, seeded Python generator in the working folder, save the rows as CSV and point `rows_csv` at the CSV. Set `expect_rows` so the build checks the count. Keep generators for the Brief Sources zip.
- Use one natural request. Put file selection, rules, outputs, approvals and the rehearsal boundary in the skill. Drafts stay unsent. Never look up real people for fictitious work.

## MCP servers (only where rule 2 holds)

Design each server for the demonstration and for production.

- One server per system, three to eight tools, snake_case verbs: `search_`, `get_`, `list_`. Read-only by default. Add a write tool only if the process needs one, and then it creates a draft for a person to approve (`"write": true`, and the description says "draft").
- Inputs are minimal and typed: identifiers, date ranges and `limit` for searches. `input_schema` is JSON Schema with `"type": "object"`.
- Outputs include the record identifier, the source system and a last-updated date, so the reviewer can check every point (test 5).
- Each description says, in one or two sentences, what the tool returns and when to use it.
- Mapping for the mock server: `fixture` (the sample data set), `mode` (`search` or `get`), `match` (argument name to record field), `search_fields` (for a `query` argument) and `date_field` (for `date_from` and `date_to`).
- Sample data: a realistic set of records, consistent with the demonstration files and outputs (the same identifiers).
- Hosting: Reimagination Studio builds the demo MCP servers from the analysis of the brief, with synthetic records, hosts them for the demonstration, and the workshop's plugin points at them. Production: the customer hosts the server behind its own API management, with Microsoft Entra ID authentication on behalf of the user [Customer to confirm].
- In the brief: section 5 ("How it runs") explains why the data needs a system rather than files; section 10 places `{{mcp_servers}}`, which prints each server's properties, tools and sample records; Appendix A names the tools each skill calls.

### Example server

```json
{
  "name": "erp-invoices",
  "title": "ERP invoices",
  "system": "SAP S/4HANA [Customer to confirm]",
  "purpose": "Reads blocked invoices, purchase orders and goods receipts by number.",
  "access": "Read-only",
  "auth": "Microsoft Entra ID, on behalf of the signed-in user",
  "tools": [
    {"name": "get_invoice",
     "description": "Get one supplier invoice by number, with its lines, block reason and last-updated date.",
     "input_schema": {"type": "object",
                      "properties": {"invoice_id": {"type": "string", "description": "Invoice number, such as INV-20414"}},
                      "required": ["invoice_id"]},
     "returns": "Invoice header and lines, block reason, last updated",
     "fixture": "invoices", "mode": "get", "match": {"invoice_id": "invoice_id"}},
    {"name": "search_invoices",
     "description": "Search blocked invoices by supplier or by words in the block reason.",
     "input_schema": {"type": "object",
                      "properties": {"supplier_id": {"type": "string", "description": "Supplier identifier"},
                                     "query": {"type": "string", "description": "Words to find"},
                                     "limit": {"type": "integer", "description": "Maximum results, default 25"}}},
     "returns": "Matching invoices with count",
     "fixture": "invoices", "mode": "search", "match": {"supplier_id": "supplier_id"},
     "search_fields": ["block_reason", "supplier_name"]}
  ],
  "fixtures": {"invoices": "data/invoices.json"}
}
```
