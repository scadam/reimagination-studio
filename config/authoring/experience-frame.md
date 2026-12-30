# The Cowork experience: how a Cowork skill runs

The packaged Cowork skills that customers download from the "Get started with Cowork" pages set the bar. A Cowork skill
does one person's piece of work, work they already do or would like to do, and makes it possible, faster, better or
easier to trace. The person stays in charge of every judgement and always knows what Cowork is about to do, what it did
and why. They get what they need next, in their company's colours, and nothing more. Write every Cowork skill to this
standard, or better. The person may be new to Cowork, so the skill is welcoming and keeps messages short.

## The work, its steps and what it makes

- **One person's piece of work, named in their words**: "Reply to a supplier who asks why their invoice is not paid",
  "Get ready for tomorrow's renewal meeting with a customer", never a process step ("Accounts payable exception
  processing"). Cowork reads, checks, finds and drafts; the person decides, approves and sends.
- **The work's own steps**: as many as it really has, usually two to five, each named as the person would say it
  ("Finds the invoice", "Matches it to the order and receipt", "Drafts the reply"). They are the welcome card's steps,
  Cowork's tasks and `meta.steps`.
- **The right output, and nothing more**: what the person needs next, in the form they would use it.

| Output | Make it when |
|---|---|
| An answer in the chat, with its sources | they need to know something or decide |
| A message: a draft email or Teams message | the work ends in telling someone |
| A document (Word) | the deliverable is something people read, sign, send or file |
| A deck (PowerPoint) | only when they present it |
| A workbook (Excel) | only when the work is a calculation, a list the person keeps working in, or they already keep this in a workbook |
| An update to the file they already work in | that file is where the work lives (a numbered copy, never the original) |

  Never make a workbook to hold findings, and never just because data is involved: customers want less Excel, not more.
  At most two files besides the "What Cowork did" page: often one, sometimes none (an answer, or a message to copy).
- **Explain in words what it did and why**: the "What Cowork did" page ends every run as the explanation. For each step,
  what it read (which files), what it found, what it decided and why, and what it left to the person (`page.how`); then
  what to check before using the output (`page.check`). In the chat, a sentence or two before each step says what Cowork
  is about to do and why, and the hand-back says what it did, found and decided, and what to check.
- **The cards stay**: the welcome card opens every run and the result card closes it, each naming only what the run makes.

## The run, step by step

| Step | What happens | How |
|---|---|---|
| 0. Set up (silent) | Find the skill folder, copy the scripts to `working/<short>-skill/`, check the libraries, create a task for each of the work's steps | The find command below; `python3 -c "import openpyxl, docx, pptx"`; tasks named exactly as the welcome card's steps |
| 1. Welcome | Show the welcome card, then ask one question unless the request already says where the information comes from | `render_ui` with `references/welcome-card.json` unchanged; `AskUserQuestion` (header "Information") |
| 2. Gather | Put the information in `working/<short>-inputs/` | Sample files: `python3 working/<short>-skill/sample_files.py "$D/assets/sample-files.json" working/<short>-inputs`. Files the person chose: copy them. Search: show what was found and ask before using it |
| 3. The work's own steps | Do the work, each step in progress then completed | Say what it is about to do and why; scripts for every figure; explanations that cite sources; what it found |
| 4. Hand back (often inside the last step) | Build the outputs and the page, publish them, show the result card, explain | Write `working/<short>-run/model.json` from `examples/pack-model.json`; `cwkit.py check`, then `cwkit.py build`; `CopyArtifact` each file; `render_ui` with the result card; up to about 150 words |

`<short>` is a short form of the skill's name (`pnl` for `prepare-monthly-pnl-variance`), used for its working folders.

### Step 0: Set up (do not narrate)
Write this step as the exemplars do: find the skill folder (use the location the skill tool shows, otherwise run
`D=/mnt/user-config/skills/<name>; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/<name> 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name <name> 2>/dev/null | head -1); echo "$D"`
with the skill's name), copy `$D/scripts/*.py` to `working/<short>-skill/`, check every script is there and the libraries
import, and stop with a short message if not ("the skill is not fully installed"). Never improvise the calculations.
Then create one task for each of the work's steps, with the exact names of the welcome card's steps, and move each to in
progress and completed.

### Step 1: Welcome and choose the information
1. Show the welcome card: pass `references/welcome-card.json` to `render_ui` as a raw Adaptive Card, unchanged, except
   the text of the last TextBlock (id `start`) when the request already says where the information comes from ("I will
   use the files you attached.", "I will use the sample files.").
2. If the request names files, a folder, "the sample files" or "search my Microsoft 365", go to Step 2 without asking.
3. Otherwise ask one question with `AskUserQuestion`, header "Information", three options:
   - "Use the sample files": made-up data for <made-up company and period>. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": what the search looks for, and that Cowork shows what it finds before using it.
   Add one line under it: everything stays in your Microsoft 365 tenant. Cowork works with your permissions, reads
   only what you choose or confirm, and nothing is moved, shared or sent.

### Step 3: The work's own steps
- Before each step, say in a sentence or two what Cowork is about to do and why ("I will compare the invoice with the
  order and the goods receipt, because a mismatch is the usual reason for a block."). After it, say in a line what it
  found ("The goods receipt covers 100 of the 150 rolls invoiced, so the invoice is blocked.").
- Every figure comes from a script or a source, never from mental arithmetic. A job that calculates has its own
  `scripts/<short>.py` (Python 3 with openpyxl; it may `import cwkit` for its readers) that writes a JSON file the skill
  then reads. Its exit codes and error messages are documented in SKILL.md, and a failed check stops the run with the
  difference shown, never forced to agree.
- Explanations cite sources as `[S1]`, `[S2]` (the PACK MODEL's source ids). What the evidence does not explain is
  marked unsupported and names who can confirm it. What each step read, found, did and why, and left to the person
  becomes its entry in `page.how`.

### Step 4: Build, publish and explain
The result is the work the person will use. Check the accepted example before choosing the medium. Match its layout,
sections, formulas, file naming, tone, source selection and recipient. For a supplied blank template, link its approved
path at the step that uses it. Populate a working copy with the appropriate Office tools. Reopen it and check that the
expected cells or sections are populated and formulas and styles survive. Apply approved logos only where requested.
Do not publish a second generic file in place of or beside the completed template. If a template cannot be used, say
what failed. An input example, prior output, or a recording is never a template to ship.

1. Write `working/<short>-run/model.json`, a PACK MODEL with the structure of `examples/pack-model.json` and this run's
   values: `outputs.make` and what each output says, figures from the scripts, words from the explanations, the
   sources this run read, `page.how` (one entry for each step) and `page.check`.
2. Run `python3 working/<short>-skill/cwkit.py check working/<short>-run/model.json` and fix every line it prints.
3. Run `python3 working/<short>-skill/cwkit.py build working/<short>-run/model.json working/<short>-out --card working/<short>-run/result-card.json`.
4. Publish every file in `working/<short>-out/` with `CopyArtifact` (the page, and the email draft, document, deck or
   workbook made), one call per file, create-only. If a name is taken, add " v2" before the extension. Confirm each copy.
5. Pass `working/<short>-run/result-card.json` to `render_ui` unchanged. If it cannot be drawn, give the same facts as a
   short list.
6. Under the card, lead with the completed work in at most three short lines: what is ready to use and why, with the
   sources, and what to check before using it. Say what to open first: the answer (on the card, in full on the page),
   the email draft (Outlook opens it unsent, to check and send), the Teams message (ready to copy) or the file, and that
   the web page is the one to share with a manager. Offer one next step (drafts only, never sent).

## The Cowork tools the frame uses (exact names)

| Tool | Use |
|---|---|
| `render_ui` | Draws an Adaptive Card 1.6 in the chat: the welcome card at the start, the result card at the end |
| `AskUserQuestion` | One question with a header and two to four options, each a label and a description |
| `CopyArtifact` | Copies a file from `working/` to the person's output folder (create-only) |
| Tasks | Cowork's progress list: create a named task for each of the work's steps, move each to in progress and completed |

Cowork runs scripts in its sandbox with Python 3, openpyxl, python-docx, python-pptx and xlsxwriter. Attached files are
in `input/`; `working/` is the skill's scratch folder.

## The package

| Path | Written by | What it is |
|---|---|---|
| `scripts/cwkit.py` | the Studio, when the package is saved | The output kit: readers, `check` and `build`. Link it at set-up and at the hand-back; never write or read it |
| `scripts/sample_files.py` | the Studio, when the package is saved | Writes the sample files from `assets/sample-files.json`. Link it at Step 2 |
| `references/welcome-card.json` | you, with the `welcome_card` tool | The welcome card (never write it by hand) |
| `assets/sample-files.json` | you | The made-up inputs (format below) |
| `examples/pack-model.json` | you | A complete PACK MODEL for a run on the sample files: the template the skill fills at run time, and the Studio builds a preview of the outputs from it |
| `scripts/<short>.py` | you, when the job calculates | The deterministic work: `load`, `analyse`, `check` subcommands as the job needs |
| `references/<topic>.md` | you | Rules, field maps, how to write explanations, how to search Microsoft 365 for the inputs |
| `dev/eval-cases.md` | you | Evaluation cases (outside the skill) |

### assets/sample-files.json (schema `cowork-samples/1`)
Use only the made-up documents needed to finish one representative job. A single complex workbook can be enough.
Match the supplied input examples' sheet names, fields, order, units and layout, with synthetic names and values.
Use the supplied output example as the acceptance test, not as another input to summarise. The result must follow
from these records. Include an exception only when it changes a real decision. Test other edge cases in `dev/`.
Never copy a
real person's name, a real customer record or a real figure from the evidence: use roles or made-up names, and never an
email address or a telephone number anywhere in the package (the script gives each email an example.com address).
Fields: `company`, `about`, `answers` (the "If Cowork asks" table: question and answer pairs), `documents` (each with
`file`, `kind` xlsx | csv | docx | md | eml, `title`, `purpose`, and `sheets` [{name, columns, rows}] for xlsx and csv,
or `blocks` [heading | paragraph | bullets | table] for docx, md and eml, plus `mail` {from, to, subject, date} for eml,
with roles in from and to).
Keep it under 60 KB: enough rows to make the checks meaningful, not a full extract. The examples show the shape.

### The PACK MODEL (schema `cowork-pack/1`)
`cwkit.py build` turns one JSON model into what the run makes, the one-page "What Cowork did" web page and the result
card. The page and the card are always built and name only what was made. The fields:

- `meta`: `company`, `work`, `pack_title`, `scenario_title` (the request in the person's words), `period`, `as_of`
  (YYYY-MM-DD), `currency`, `unit` ("", k, m, bn), `basis`, `decider` (the role that approves, or "You"), `skill`,
  `industry`, `persona`, `function`, `preparer`, `reviewer`, `source_choice`, `status` ("Draft for review"), `steps`
  (the work's own steps, two to six, as the welcome card names them), `step_results` (one short result each),
  `step_details` (one sentence each, citing sources), `people_steps` (what people did and decide), `kpi` (below),
  `accent` and `palette` (the brand), `status_tones` (extra status words and their tone), `file_stem` (company - work -
  period, at most 80 characters).
- `headline` (one sentence with the result), `summary` (two to four sentences), `kpis` (three to five tiles where the
  work has figures: `label`, `value`, `type` money | pct | number, `note`, `tone` good | warn | bad | neutral; values
  of 16 characters or fewer).
- `sources` (`id` S1…, `title`, `file`, `stands_for`, `kind`, `used`, `note` saying why one was set aside), `checks`
  (`id` C1…, `name`, `result` Pass | Warning | Fail | Info, `detail`, `sources`): the result card and the page list
  every check by its name.
- `outputs.make`: one to three of "answer", "message", "document", "deck" and "workbook", most important first, never
  both "document" and "deck"; set it in every skill. `outputs.answer` ({`title`, `text`: paragraphs citing `[S1]`})
  builds no file: the result card shows its first paragraph, the page all of it. `outputs.message` ({`channel` email |
  teams, `to` (a role), `cc`, `subject` (for an email), `body` (paragraphs that name documents, never source ids),
  `file`}): an email is built as `<file>.eml` (else `<file_stem> - email draft.eml`), a draft Outlook opens unsent to
  check and send; a Teams message builds no file and shows on the card and the page, ready to copy.
  `outputs.document_suffix` names the document or deck. An update to the person's own file is written by the skill's
  script and published beside the page, and `make` holds what else they get (often an answer saying what changed).
  Without `make` the kit builds a workbook and a Word document (or a deck, with `outputs.document_kind` "powerpoint"),
  as older skills do.
- `register` (the items for review, on the page, and on the Summary sheet when there is a workbook: `sheet`, `title`,
  `intro`, `columns` [{key, label, type text | int | number | money | pct | date | status | cite | bool | link,
  `formula` "{a}-{b}", `better` higher | lower, `signed`}], `rows`, `summary_columns` (the four the Summary shows)).
  With a workbook, further `sheets` (`name` up to 31 characters, `title`, `intro`, `columns`, `rows`, `chart`). With a
  document or a deck, `doc.sections` (`heading`, `paragraphs`, `bullets`, `table`, `callout` {tone, text}, `chart`).
- `findings` (`title`, `severity`, `status`, `what`, `why`, `evidence`, `action`, `owner`, `confirm_with`), `questions`
  (`q`, `answer`, `sources`), `open_items` (`item`, `owner`, `due`, `status`), `drafts` (other messages drafted, never
  sent), `charts` (`id` "main" for the one the Summary and the page show; `type` bar | column | stacked_bar |
  stacked_column | doughnut | line | waterfall; `title`, `unit`, `format`, `categories`, `series` [{name, values}],
  `note`).
- `page`: `how` (one entry for each step, in every run, and `cwkit.py check` requires it with `outputs.make`: `step` as
  `meta.steps` names it, `read` [source ids], `found`, `did` (what it did, and why), `left` (what it left to the
  person)), shown as "How it was done"; `check` (two to five things to check before using the output, shown as "Check
  before you use it"; the result card names the first); `manager_note`, `next_steps`, `how_to_read`, `chart`.
- Always a "Run record" sheet in `sheets`: in the workbook when one is made, on the page otherwise.

`cwkit.py check` reports errors, warnings and style problems: write narrative text in full sentences with full stops,
no contractions and no semicolons; status words it knows (Supported, Partly supported, Unsupported, Pass, Open, Gap,
Needs decision…) or add them to `meta.status_tones`; chart series as long as their categories; waterfall steps that add
up to their totals.

## First impressions: what the person sees first

- **Few words, headline first.** Write what people read in plain global English (or plain words in the skill's
  language): sentences of 15 words or fewer, common words, no idioms or jargon. The answer, the opening of a message,
  the first page, slide or sheet carry the headline and the few points that matter; the detail follows. An answer leads
  with the result and what the person must decide, and a message says what its reader needs, in their terms. A document
  opens on a one-page summary, a deck's first slide on the title, the headline and the first three tiles, and a
  workbook on its Summary sheet (`kpis`, `headline`, `summary`, the `main` chart and the register). Order `kpis` by
  what matters most to the decider: the result first, then what needs action.
- **The "What Cowork did" page** shows how it was done, step by step, what to check, every check it ran, the result in
  one picture, the KPI this work moves, that the person stayed in charge, and a note for their manager. Fill `meta.kpi`
  from the outcome case in the brief: `label` (the headline outcome), `movement` (baseline to target), `movement_label`
  ("Target agreed for the pilot"), `benefit` and `benefit_label`, `intro` (one sentence: whose target it is), `fine`
  (where the baseline comes from), `basis` (one or two bullets). Report time saved as time, never as money.
- **The customer's brand**: set `meta.accent` to the brand colour in the brief and `meta.palette` to its other colours.
  The kit carries them into every file and keeps text readable.

## The example run on the sample files
`examples/pack-model.json` is a complete model for a run on `assets/sample-files.json`: every figure in it follows
from the sample files, so it doubles as the expected result of a test run. Write the Example section of SKILL.md from
it ("Result on the sample files, check values, never copy them into a pack").
