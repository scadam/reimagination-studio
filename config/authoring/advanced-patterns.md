# Advanced patterns (use when the job needs them)

These patterns come from real skills that were iterated through live use in Cowork.

## Modes
When the same job starts in different ways, name the modes near the top: **Create** (new output from direction and
evidence), **Update** (keep the prior layout; the prior output is evidence of expectations, never text to copy;
state what changed), **Partial** (a dependency is pending: draft everything else and mark the dependent fields),
**Review only**. Say which mode applies from the request, never by asking.

## One question gate
"Search before asking; ask before inventing; never invent; never block." After the evidence search, ask at most one
combined question for items still open, every part skippable, offering the options found, with "Go ahead with what
you can find". Never offer example values (they get accepted as answers). If the user asks for no questions, ask
none. Unanswered parts become gap markers.

## Gap markers
Define a small marker vocabulary in a reference and use only it: `not stated: <what is missing>`,
`<value> (to confirm)`, `proposal: <text>`. Never "TBC", "N/A" or invented placeholders. Count markers in the output
summary.

## Shared semantics and gotchas
A short "Shared semantics" section fixes units, currency, percentages versus basis points, date formats
(`YYYY-MM-DD`), file naming (`<short-name>_v<N>.docx`, N one above the highest) and how conflicting values are kept
(both values with sources, never averaged). A short "Gotchas" list holds the non-obvious corrections an agent gets
wrong in this organisation's environment.

## Templates of your own
When the evidence includes the organisation's own template (Word, PowerPoint, Excel or a structured outline), the skill
follows it exactly: copy the template, never edit the original, fill the named sections or slots, keep fixed labels,
classification markers and layout; never shrink text or resize boxes to fit. Describe each slot in a reference
(`references/template-slots.md`) with what goes in it and its rule. If the template file itself is supplied as a
text rendition only, describe its structure precisely so Cowork can rebuild it.

## Messages
When the work ends in telling someone, the skill drafts the message and the person sends it: an email as a draft (a
Cowork skill's kit builds it as an `.eml` file that Outlook opens unsent; `CreateDraftMessage` puts it in the person's
Drafts folder when they ask), a Teams message as text ready to copy. Write it for its reader, in their terms: what they
need to know or do, with every fact checked against the sources and the documents named (the reader never sees source
ids). Name who sends it, and never send it.

## Deterministic scripts
Use a script when the work is mechanical and must be right every time: reconciliation, arithmetic, date logic,
counting markers, validating a manifest against a schema, rendering a view. Rules:
- Python: `python3 scripts/<name>.py <input.json> <output>`, with the standard library, plus openpyxl, python-docx and
  python-pptx in Copilot Cowork (a skill for Copilot Studio or an Office app keeps to the standard library); Node: an
  `.mjs` module exporting `run(input)` that returns JSON, invoked with `node`.
- The skill passes the script a JSON file it wrote, and reads the result. It never claims a script ran unless it did;
  if a script is missing or fails, it says so once, marks dependent checks "not checked" and continues.
- Keep scripts short, commented and defensive (validate input, clear error messages).

## Workbooks
A workbook in the evidence opens with its structure: its sheets and whether each is hidden, every distinct formula with
the cells it fills, defined names, tables, validation lists, links to other workbooks, what-if data tables, pivot tables,
queries and macros. Read it as the organisation's engine: which cells people type into and from where, which cells
calculate, which sheets hold lookup data, and where each figure on the output comes from. A skill that fills, checks,
cleans or corrects a workbook (an assessment, a reconciliation, a register, a model) follows these rules:
- **Map it in a reference.** `references/workbook-map.md` lists each sheet (and whether it is hidden), the input cells
  and table columns the skill writes, the calculated ranges it never types over, the names and tables it reads, the
  validation lists that limit an input, and the checks that prove a run. Address inputs by name, table column or label,
  never by a position that moves when a row is added.
- **Work on a copy.** Save a new numbered copy (`<name>_v<N>.xlsx`) and write only into input cells. Never overwrite a
  formula, delete or unhide a sheet in the output, break a table's range or change a validation list; keep each value's
  type (a date as a date, a percentage as the sheet expects it). Excel recalculates the copy when it is opened: say so.
- **Read the structure with the bundled inspector.** When a skill reads or fills workbooks, the Studio adds
  `scripts/xlsx_inspect.py` to the package: link it at the step that needs it and never write your own. Run
  `python scripts/xlsx_inspect.py <workbook.xlsx> <out.json>` for the sheets, formulas, names, tables, validation and
  links, or add `--cells "Sheet!A1:D20"` for exact values and formulas, instead of reading formulas off a rendering.
- **Links to other workbooks** hold values as last saved. Name the source workbook, find it in SharePoint or OneDrive
  and read the figure from it, or mark each linked figure "not refreshed: <source>"; never present it as current.
- **What-if data tables, pivot tables, queries and macros** only recalculate in Excel. Say that the output updates when
  opened in Excel, and never claim a macro or a query ran.
- **Cleaning and correction** go into a change log sheet (cell, old value, new value, rule, source); a value the rules
  cannot settle is flagged for a person, never guessed.
- **Check every run**: no error values, control totals that tie out to the sources, every required input filled, no
  value outside its validation list, and each check's result in the run record.

## HTML views
For rich review or record outputs, ship `assets/<name>-template.html` (a single self-contained file with inline
`<style>` and `<script>`; no network, no storage, no fake buttons that pretend to act) and a script that fills it from
a JSON snapshot. The view navigates, filters and copies phrases; real actions happen in conversation.

## Review and coaching skills
For a review skill: pin the exact version reviewed, read the whole document (including notes and comments), run
named checks with methods and owners, write each finding with ID, location, original text, why it matters,
suggested action and placement-ready wording, then offer a coaching menu (walk through mandatory items, recommended
items, selected items, review only). Apply agreed changes only to a new numbered copy, never the reviewed file.

## Scheduled or high-volume runs
For overnight or batch use: in a scheduled run use the saved inputs and defaults and ask nothing; write the plan
into the output; continue past missing optional sources with "not assessed"; stop only when nothing is in scope.

## Capability preflight
If the skill depends on scripts, templates or connectors, check at the start that they are present. A missing
companion is reported once by name; dependent checks read `not checked: <file> missing`; the run continues.

## Handoff summary
End with a short hand-back in chat, up to about 150 words: what it did, what it found and decided and why, with the
sources; what was saved (file names) and counts; flags needing a decision, with owners; checks not run; what to check
before using the output; and the next step the user can ask for.
