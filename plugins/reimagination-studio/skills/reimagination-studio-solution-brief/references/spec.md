# brief.json and brief.md

Work in `working/rs-brief/<customer-slug>/`. Write `brief.json` (data) and `brief.md` (prose). Paths inside brief.json are relative to brief.json. The scripts read both, so a table built from data is never typed twice. Check JSON with `check_spec.py`, which reports the line and column of any syntax error.

## brief.json

| Key | Content |
|---|---|
| `spec_version` | `"2.1"`. A brief written to 2.0 still builds; the checker then only warns about the missing value map |
| `meta` | `customer`, `unit`, `process` (these three form every file name), `title`, `subtitle`, `prepared_for`, `session`, `author`, `author_short`, `version` (`"1"`), `date` ("11 October 2026"), `month` ("Oct 2026"), `status` ("Draft for discussion"), `language` ("en-GB", or for example "ja-JP"), `format` ("full" or "overview"); optional `classification`, `customer_classification`, `change_log`, `kicker` |
| `candidates` | Three to five objects: `id`, `name`, `summary`, `route` ("capacity", "external_spend" or "both"), `persona`, `buyer`, `verdict` ("selected", "viable", "reshaped" or "rejected"), `verdict_line` (one line), `why_not`, `would_change_if`, and `scores`: `"1"` to `"19"`, each `{"result": "pass" or "confirm" or "fail", "evidence": "...", "internal": false}` |
| `selected` | The `id` of the selected candidate (verdict "selected", no Fail) |
| `selection_rationale` | Two to five `{"text": "...", "tests": [6, 10]}` |
| `weakest_test` | `{"test": 6, "note": "how the working session resolves it"}` |
| `next_step` | Optional sentence for the comparison page |
| `value` | `route` ("capacity", "external_spend" or "both"), `credit_price` (0.01), `price_basis` ("the list price"), `currency_symbol` ("US$"), `credits_points` (`lower`, `middle`, `upper`), `volumes` (three numbers), `unit_name` ("pack"), `unit_plural` ("packs"), `volume_period` ("a year"), `symbols` (`symbol`, `meaning`, `source`), `formulas` (`quantity`, `formula`), `map` (next row); optional `risk_adjustment_pct` (15 unless the customer gives its own), `ramp_months` (3), `one_off` (`label`, `amount`: only a cost the evidence names, paid once), `illustrative_note` |
| `value.map` | Three to six KPIs, one object each: `kpi`, `measure`, `goal` ("revenue", "cost" or "risk"), `strategy` (a few words), `tactic` ("<tactic> by <enabler>", at most 200 characters), `skill` (kebab-case, as in Appendix A), `type` ("lagging" or "leading"), `owner`, `baseline_source`, `worth`, and `"hero": true` on exactly one. `worth` is the route from the KPI to money, in one or two sentences of at most 400 characters: what one item is worth, how many there are a year, and where the figures come from (the customer, or a published benchmark with its source and year); "counted once, under [KPI]" where the money is already counted on another KPI; or "No money is claimed: ..." with the reason where no believable route exists. A brief without `worth` still builds, with a warning |
| `data_sources` | `{"input", "lives_in", "approach": "file" or "mcp" or "both", "reason"}` per input |
| `mcp_servers` | Omit, or `[]`, when files suffice; otherwise see data-and-mcp.md. Optional per server: `demo_hosting`, `prod_hosting` |
| `demo` | `org_name` (the organisation on the files), optional `synthetic_notice`, `plugin_route` (which plugin to install, or that the prompts work alone), `prompts`, `routine_items` (the expected completed work), `files`; optional `flaw` only for an exception that changes the decision |
| `demo.prompts` | `{"id": "P1", "title": "Prompt 1", "when": "Run before the session", "text": "..."}`; paragraphs separated by a blank line |
| `demo.flaw` | `{"summary": "...", "markers": [{"file": "05 ... .xlsx", "text": "14 March 2025"}]}`: each marker is exact text that must appear in that file |
| `sources` | `{"source", "date", "supports", "grade", "url", "internal": false}` |
| `decisions` | `{"question", "answer", "note"}` from the questions asked |

### Demonstration file objects

Every file has `name` (numbered, with extension), `format`, `role` (its part in the demonstration) and `description` (its content, with counts, identifiers and dates).

| Format | Further keys |
|---|---|
| docx, pdf | `content_md` or `content_md_file` (restricted Markdown, as below); optional `title`, `header`, `author` |
| xlsx | `sheets`: `[{"name", "columns": [...], "rows": [[...]] or "rows_csv": "data/q.csv", "expect_rows": 120}]`; numbers written as text such as "16.50" keep their decimals |
| csv | `columns`, and `rows` or `rows_csv`; optional `expect_rows` |
| pptx | `slides`: `[{"title", "bullets": [...], "notes"}]` |
| eml | `from`, `to`, optional `cc`, `date` (for example "Mon, 21 Sep 2026 09:12:00 +0100"), `subject`, `body` |
| txt, md | `text` or `content_md` |
| json | `data` |

## brief.md

Restricted Markdown:

- `#`, `##`, `###` headings; paragraphs; `- ` bullets (indent two spaces for a second level); `1. ` numbered lists.
- Pipe tables with a header row and a separator row; `<br>` breaks a line inside a cell; a cell starting `- ` becomes a bullet.
- `**bold**`, `*italic*`, `` `code` `` and `[links](https://...)`.
- Placeholders such as "[Customer to confirm: ...]", "[to confirm]", "[record in rehearsal: ...]", [x], [y] and [z] are highlighted in Word.
- Callouts: a line `> [!NOTE] Title` followed by `> text` lines (also TIP, IMPORTANT, WARNING, PROMPT).

Tokens, each alone on its line:

| Token | Prints |
|---|---|
| `{{candidates_table}}` | Every candidate with its verdict and counts |
| `{{scorecard}}` | The eight tests customers ask, for the selected process |
| `{{full_scorecard}}` | All nineteen tests with evidence (Appendix B) |
| `{{data_sources}}` | Where each input lives and how the demonstration gets it |
| `{{value_map}}` | The value map: goal, strategy, tactic by enabler, KPI and type, owner and baseline source; then what each KPI is worth, from `worth` |
| `{{value_model}}` | The symbols and formulas tables, then the standard steps from benefit to return: risk adjustment, net benefit, ROI and payback |
| `{{cost_tables}}` | Cost per unit, annual cost at three volumes, the middle case, and what the outcomes must be worth to cover the credits after the risk adjustment, all computed |
| `{{prompt:P1}}`, `{{prompts}}` | One prompt in a box; all prompts |
| `{{demo_files}}`, `{{planted_flaw}}`, `{{routine_items}}` | The file table, the flaw summary, the routine items |
| `{{mcp_servers}}` | Each server's properties, tools and sample records |
| `{{sources}}` | Appendix C |
| `{{decisions}}` | The questions asked and the answers |
| `{{page_break}}` | A page break before the next block |

Do not write the cover, document control or contents; the build adds them. Name the Appendix B heading "Appendix B. Internal notes (remove before sharing)" so that `--customer-copy` can leave it out.
