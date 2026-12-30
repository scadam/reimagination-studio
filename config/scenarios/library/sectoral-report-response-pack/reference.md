# Packaged skill: sectoral-report-response-pack

Scenario page: "Help me respond to a sectoral report" (Professional services; Engineering consultancy technical lead).

## SKILL.md

````markdown
---
name: sectoral-report-response-pack
description: |
  Prepares the response pack for a batch of authorities' sectoral reports on one planning procedure, for an
  engineering consultancy's technical lead. Registers every report and every requirement in the authority's own
  numbering, maps each requirement to the project's documents, design values and calculations, counts the deadlines
  in business days, flags conflicts, gaps and joint answers, and drafts an answer for every requirement the files
  support, with the gaps marked for the project team. Delivers an Excel requirements compliance matrix that opens on
  a visual summary, a Word response draft and a one-page web summary. Use when asked to "help me respond to a
  sectoral report", "register these sectoral reports in the tracker", "prepare the response pack for these
  reports", "allocate the requirements to the disciplines", "which deadlines are at risk" or "map each requirement
  to our evidence". Do NOT use for checking finished answers before submission, writing the technical answers that
  need new design work, or deciding whether to accept or contest a requirement.
metadata:
  category: engineering
  icon: ClipboardTask
  version: "1.0.0"
---

# Sectoral report response pack

## Overview

This skill helps an engineering consultancy's technical lead respond to the authorities' reports on a planning
application. Cowork reads the rules, maps every requirement to the evidence, checks the dates and gaps, and drafts
the pack. The technical lead stays in charge: they choose the information and confirm the register, the discipline
leads supply what is missing, and the project director decides open questions and approves each response before it
goes to the client. Scripts in `scripts/` do every count, date and check and build every file, so no deadline or
status is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to
do and why in one sentence at each step, and keep messages short.

## When to use

- A batch of sectoral reports has been notified and the response periods have started.
- One more report arrives late and the pack has to be produced again with it.
- The technical lead has to share the requirements out among the disciplines and their consultants.
- The project director asks which deadlines are at risk or which answers are not yet supported.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- The answers are written and have to be checked before they go to the client (use a response completeness check).
- Producing the technical work an answer needs, such as a new model run, survey or calculation. The disciplines do
  that.
- Deciding whether to accept, contest or seek more time for a requirement. The project director decides.
- Reports from more than one planning procedure in one run. Run the pack once for each procedure.

## Quick start

```
User: "Help me respond to a sectoral report"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/srr-inputs/
3. Reads the rules            srr.py load
4. Maps to evidence           srr.py analyse
5. Checks dates and gaps      read evidence.md, write narrative.json, srr.py check
6. Drafts the pack            srr.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/sectoral-report-response-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/sectoral-report-response-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name sectoral-report-response-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/srr-skill/`. The references are in `$D/references/`.
2. Check that `srr.py`, `srr_load.py`, `srr_analyse.py`, `srr_build.py`, `srr_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the dates or the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   rules", "Maps to evidence", "Checks dates and gaps", "Drafts the pack". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Advisory: four authority reports on a planning application,
     notified in November 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the authorities' reports, the response tracker, the project directory and
     document register, the design and calculation registers, and the project's mail and Teams messages, and show
     you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/srr-inputs/

- Sample files: run `python3 working/srr-skill/srr.py sample --out working/srr-inputs`. Tell the user these are 13
  made-up sources that stand in for what a technical lead uses (the reports with the coordinator's notification log,
  the tracker template with its rules and standards, the project directory and document register, the design
  criteria and calculation registers, the meeting minutes, Teams, Outlook, an earlier project's response and a
  working draft left in the folder), plus a guide that answers anything you would otherwise ask. Use the answers in
  the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/srr-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the rules (task "Reads the rules")

1. Run `python3 working/srr-skill/srr.py load --in working/srr-inputs --work working/srr-run`.
2. Tell the user in three to five short lines what you found: the project and procedure, each report with its
   outcome and notification date, the number of requirements against each report's own count, which file plays which
   part, the date you count from, and anything set aside and why (a working draft, another project's response used
   only for its lessons, a guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - A report with no notification date (load prints ASK): ask when it was notified, then re-run load with
     `--notified R4=YYYY-MM-DD`. Never guess it.
   - The date to count from, when the user works on their own files and load did not count from today: ask whether
     to count from today, then re-run load with `--as-of YYYY-MM-DD`.
   - Files for more than one procedure: ask which one, keep only its files and re-run load with `--project "<name>"`.
   - The date works start, only if an answer depends on it and no file gives it (`--works-start YYYY-MM-DD`).
   With the sample files, the guide answers all of these, so do not ask. Tell the user that they confirm the register
   in the pack before the work is shared out. If load ends with exit code 2, no report with numbered requirements was
   found: say so and stop. Never list requirements from memory or from an earlier response.

## Step 4: Map to evidence (task "Maps to evidence")

1. Run `python3 working/srr-skill/srr.py analyse --work working/srr-run`.
2. Tell the user in one or two lines how the requirements map, for example: "8 of 18 requirements can be answered
   now from the files. Two matters need one joint answer, and 10 need input from the team, 6 of them from drainage."

## Step 5: Check dates and gaps (task "Checks dates and gaps")

1. Tell the user in one or two lines what the checks found: the first deadline and its planned answer date, any
   report without a notification date, sources that disagree, evidence that breaks a standard, claims without a
   document and work that will not arrive in time.
2. Read `working/srr-run/evidence.md` in full.
3. Write `working/srr-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-response.md`. In short:
   - Every number and date comes from evidence.md, never mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on) and names the document, row, message or action behind it.
   - Keep the statuses and explain them by `references/response-rules.md`. Change one only in `status_changes`, with
     a reason that cites the source.
   - Draft an answer for every supported requirement, naming the document, revision and section or the calculation,
     with the figure exactly. Start every other answer with "To be completed" and say what is needed, from whom and
     by when. Joint answers give both authorities the same figures.
   - Write five to nine questions the project director is likely to ask, with suggested answers and sources.
   - Write the body of each briefing draft: each requirement id, what is needed and the reply-by date in full. They
     are drafts and are never sent.
   - Never copy a resident's name, address or telephone number.
4. Run `python3 working/srr-skill/srr.py check --work working/srr-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/srr-skill/srr.py build --work working/srr-run --out working/srr-out --preparer "<user name and role>" --reviewer "<project director, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Technical lead"). The reviewer is
   the project director named in the directory or the user's answer, else leave it empty.
2. Publish the three files in working/srr-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/srr-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the answer due first and its planned
   date, what blocks the rest and who decides, which file to open first (the workbook opens on its Summary sheet),
   and that the web page is the one to share with a manager. Offer one next step, such as putting the briefings in
   the user's Outlook drafts folder (only when they work on their own data, and never sent) or running the pack
   again when the leads reply.

## Output

- **Requirements compliance matrix (Excel).** Opens on a Summary sheet: key figures (requirements registered,
  answerable now, open for the team, the first deadline, joint responses), the story, requirements by report and
  evidence status, the items for review with their status, the checks, how to read the workbook and links to every
  sheet. Then Compliance matrix (every requirement with its evidence, why it has its status, the standard, priority,
  planned answer date and draft answer), Findings, Sectoral reports, Response tracker and Incorporation (in the
  tracker's own columns, ready to paste), Joint responses, Dates and deadlines, Dependencies, Gaps for the team,
  Checks, Questions and open items, Drafts (not sent) and Sources.
- **Response draft (Word).** Key figures and the result in brief, the findings at a glance, the register of reports,
  the joint answers, one response for each authority in its own numbering (requirement, draft answer, documents
  changed and status), the gaps for the project team, what must happen before the responses go to the client, the
  findings in detail, questions to expect, open items, the briefings (not sent), how the pack was prepared, sources
  and an approval block for the project director.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the requirements by
  report, what Cowork did step by step, the items for review, how to read the files, the KPI this work can move and
  a note the technical lead can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, contact an authority, the planning office or the client, submit a response, or
  change a tracker, a register or a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- One planning procedure per run. Never mix reports from different applications.
- Never compute a deadline without a notification date, and never record a report as favorable without reading its
  conditions to the end.
- Never invent a number, a date, a reason, a source or a technical answer. A requirement the files do not support is
  "To be completed" with the person who can supply it, and a claim without a document is Unsupported.
- Set aside working drafts, guides and older exports, and say so. An earlier project's response gives the layout and
  its lessons only, never evidence.
- Keep members of the public out of every output: no names, addresses or telephone numbers of residents.
- The pack is a draft until the technical lead confirms the register and the project director approves each
  response. Say so.

## Example

**Request:** "Help me respond to a sectoral report" with the sample files.

**Result** (check values for the sample, never copy them into a pack): four reports on development consent
application DCA-2026-118 for Riverside Logistics Park are registered with 18 requirements, 17 numbered and 1 inferred
from the Roads Authority's comments. The Roads report is in favor in its summary but carries three conditions in its
annex. 8 of 18 can be answered now. The Heritage Service report is missing from the notification log: the
coordinator's mail gives Friday 6 November 2026, so its deadline is Friday 20 November and the answer is planned for
Friday 13 November, 4 business days away. Our sources disagree on the flood model's climate allowance (20 percent in
the design criteria register, 0 percent in calculation CALC-DR-01), which blocks the joint flood answer to two
authorities. The Link Road culvert calculation has no blockage allowance and no 50-year check, the February walkover
survey is outside the active season and needs the project director's decision, and a claim about groundwater has no
document. Drainage holds 6 of the 10 open items. 5 of 16 checks pass, a working draft is set aside, and 6 briefings
are drafted, none sent.
````

## references/finding-sources.md

````markdown
# Finding the sources in Microsoft 365

Use this only when the user chose "Search my Microsoft 365". Search with the user's permissions, read only, and show
what you found before you use it. Ask the user to confirm the list, then download the confirmed files into
`working/srr-inputs/`.

## What to look for, in order

| Source | Where it usually is | How to search |
|---|---|---|
| The sectoral reports and the notification log (required) | The project's SharePoint site or Teams files, a folder such as Planning, Consent or Sectoral reports. Reports often arrive as PDF or Word from the planning portal. | The procedure reference (for example DCA-2026-118), "sectoral report", "consultation response", the authority names, "notification log". |
| Response tracker template with its Instructions and Standards sheets | The project controls library. | "response tracker", "tracker template", "Instructions". |
| Project directory and document register | The project site (a register export or a list) and the project directory workbook. | "document register", "drawing register", "project directory". |
| Design criteria register | The technical lead's working folder. | "design criteria", "basis of design". |
| Calculation register | An export from the document management system. | "calculation register", "calc register". |
| Meeting minutes with an action log | The project channel's files or the meetings folder. | "project team meeting", "minutes", "actions". |
| Mail about the procedure | Outlook. | The report references, "received", "notified", the project name, the client's name, the supporting consultants' names. Take the last two months. |
| Teams messages | The project's planning or responses channel. | The project name, "planning responses", the report references. |
| An earlier response with what came back | The document management system or a past project's site. | "response to sectoral reports", "second round". |

## Rules

- Stay on one procedure. If the search finds reports from another application, leave them out and tell the user.
- Prefer the newest export of a register. Set aside older exports, personal copies and working drafts, and say why.
- An earlier response from another project is used only for its layout and lessons, never as evidence.
- Do not open mail or chats that are not about this procedure.
- Show the list as file name, what it stands for and its date, and wait for the user to confirm before running load.
````

## references/response-rules.md

````markdown
# Response rules

The scripts apply these rules. They come from the response tracker template (its Instructions and Standards sheets)
when it is supplied, and from the defaults below when it is not. Explain a status with these rules, never with new
ones.

## Registering the reports

- Read every report to the end, annexes included. A report that is in favor in its summary but carries conditions
  in an annex is "Favorable with conditions". Use the tracker's own outcome words: Favorable, Favorable with
  conditions, Unfavorable or Request for information.
- One row for each numbered condition, item or requirement, in the authority's own numbering. Row ids are the report
  and the number: R1-C1 for condition 1 of report R1, R2-I1 for item 1 of report R2.
- An expectation written in the comments without a number is entered as an inferred row (R3-INF1) and marked "To
  confirm". The technical lead confirms it with the register.
- An informative is advice. It is noted under its report and never becomes a row.
- The number of numbered rows must match the count the report states. A difference is a check failure.

## Dates

- Response periods are business days, Monday to Friday, counted from the day after the date notified. Public
  holidays are left out only when the user names them (`--holidays`).
- Never compute a deadline without a notification date. If the log does not record it, take it from a message that
  says the report was received that day and say so, or ask the user.
- Planned answer date: 5 business days before the deadline, to leave time for review. A joint answer takes the
  earliest planned answer date of its rows.
- Input from a discipline lead is asked for 2 business days before the planned answer date, so that there is time to
  draft. A reply-by date never falls on or before the run date.
- A report whose planned answer date is 5 business days away or less is "At risk". One that has passed is "Late".
- Priority: High when the deadline is within 10 business days of the run date, or the condition stops works from
  starting (before works, groundworks, development or commencement). Low for information to confirm (an item that
  starts "Confirm"). Medium for everything else.

## Allocation

- The lead is the discipline that owns the matter, not the authority that asked: a flood risk item from the
  Environment Authority is led by drainage, with environment supporting.
- Supporting disciplines: the asking authority's discipline when it differs, the lead's supporting consultant for
  modelling, surveys and plans, and any discipline that owns a document the answer relies on.
- Two authorities that ask about the same matter get a joint response: one answer, the same figures and the same
  references for both (the tracker's joint response rule, and the lesson of the earlier response).

## Evidence status

| Status | When |
|---|---|
| Supported | The files answer the requirement now: an issued document, a design value or a checked calculation that meets it, or, for a condition on works, a named provider and programme. |
| Partly supported | Part of it is answered, the document is in draft or in progress, the plan has a date but no document, or a document is on file but the files do not show the value or section. |
| Gap | The evidence on file does not meet the requirement, or nothing is on file or planned. |
| Conflict | Two of our own sources give different figures for the same value. Nothing is answered until the discipline lead settles it. |
| Unsupported | A claim in mail or chat with no document behind it. |
| Needs decision | The requirement cannot be met as asked before the deadline (for example a survey season). The project director decides the approach. |
| To confirm | An inferred row, until the technical lead confirms it. |

- A value is checked against the requirement's own figure, then against the project's design standard when the
  authority states no figure ("100-year storm with a 20 percent climate allowance, unless an authority states
  otherwise in writing").
- Highway culverts need a check for the storm the highway standard names. A design for a larger storm is not the
  check.
- Ecology surveys count only when carried out in the active season the standard names. When the next season starts
  after the deadline, the row needs a decision.
- An item that asks for several things ("including the Mill Brook corridor", "a survey, a plan and a statement") is
  split into points, and every point needs evidence.
- A working draft, a guide or another project's response is never evidence. The earlier response gives the layout
  and its lessons only.

## People, privacy and approval

- The technical lead confirms the register before the work is shared out. The discipline leads supply the answers.
  The project director decides open questions and approves each response before it goes to the client, who submits
  it to the planning office.
- Names, addresses and telephone numbers of members of the public are removed from the evidence and never appear in
  the pack. Write "a resident" instead.
- Nothing is sent, posted or submitted, and no tracker, register or source file is changed.
````

## references/writing-the-response.md

````markdown
# Writing the response: how to fill narrative.json

Cowork writes only `narrative.json`, from `narrative_template.json`, after reading `evidence.md` in full. The
scripts have already decided every count, date, status, owner and reply-by date. `srr.py check` holds the text to
the evidence and lists every problem.

## Rules for every text

- Formal British English, full sentences, no contractions, no semicolons, no Markdown or HTML.
- Copy every number and date from `evidence.md` exactly. Never compute one in your head. Write dates in full, such
  as "Friday 13 November 2026".
- Cite sources as [S1] or [S4, S5] at the end of the sentence they support. Cite only ids listed in evidence.md.
- Keep the tracker's own terms: Favorable with conditions, Request for information, business days, planned answer
  date, joint response.
- Never write that anything was sent, submitted, approved or agreed by Cowork, and never promise an outcome.
- Never copy a member of the public's name, address or telephone number. Write "a resident".
- Use "rather than" in place of "not X, Y" constructions.

## headline (one sentence, at most 300 characters)

How many requirements can be answered now, which answer is due first and what blocks the rest. Example shape: "8 of
18 requirements can be answered now, the Heritage Service answer is due first on Friday 13 November 2026, and a
climate allowance conflict and the ecology survey season block the flood and environment answers."

## summary (two to four sentences, with citations)

The register (reports, rows, outcomes), the joint answers and the main gaps, and who decides.

## findings (one entry per finding id)

- `title`: keep the script's title unless it reads badly. It states the point.
- `what`: the facts, with the figures, dates and document numbers from evidence.md and citations.
- `why`: the consequence: a second round, a missed deadline, two authorities given different figures, works that
  cannot start.
- `action`: who does what by when, using the reply-by and planned answer dates.

## answers (one per requirement id)

These are the draft answers in the response draft, in the authority's numbering.

- Supported rows: a draft answer the authority can accept, written for the applicant. Name the document, its
  revision and section, or the calculation, and give the figure exactly, as the response standard asks ("Peak
  discharge to the Mill Brook is limited to 7.5 litres per second per hectare by the outfall flow control, as
  section 5.3 of the drainage strategy report RLP-DR-001 revision C shows [S4]."). For a condition on works, accept
  it and say who will do it and when.
- Every other row starts with "To be completed" and says what is needed, from whom and by when ("To be completed
  by Quinn H. once the culvert calculation is rerun with a 25 percent blockage allowance and the 50-year check, and
  culvert details revision B is issued, due Thursday 19 November 2026 [S6]."). Never write a technical answer the
  files do not support.
- Joint rows give the same figures and references in both answers.
- An inferred row says that the requirement is inferred and is to be confirmed.

## questions (five to nine)

The questions the project director is likely to ask, each with a suggested answer that cites its sources: which
answer is due first, what blocks the flood or environment answers, why joint answers matter, which documents are
needed before works start, whether the workload is balanced, and whether every report was read to the end.

## drafts (one body per draft in the template, never sent)

- To each discipline lead: a short greeting, why you are writing, each requirement id with what is needed, the
  reply-by date written in full, and a closing line that offers help. Sign with the user's first name.
- To the project director: the register is ready for your confirmation, what needs a decision, which answer is due
  first, and the approval that is needed before the responses go to the client.
- To the coordinator: the notification date to record in the log, and where it comes from.
- Plain text with line breaks. They are drafts and say nothing about having been sent.

## manager_note (four or five sentences, in the user's voice)

What Cowork did, the result, that everything stayed in the Microsoft 365 tenant and nothing was sent, and a plain
request for more Cowork capacity for the team. Never present time saved as money.

## status_changes (rarely)

Only when a message or document in evidence.md shows that a script status is wrong. Give `{"R2-I4": {"status":
"Partly supported", "reason": "... [S7]"}}`. The reason must cite the source. Leave it empty otherwise.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/srr.py, scripts/srr_analyse.py, scripts/srr_build.py, scripts/srr_common.py, scripts/srr_load.py

## What a good run on its sample files finds

1. The notification log has no date for the Heritage Service report. The coordinator's mail gives Friday 6 November 2026, so the deadline is Friday 20 November and the answer is planned for Friday 13 November, 4 business days away (At risk)
2. The flood model's climate allowance is 20 percent in the design criteria register (from RLP-DR-010 revision B) and 0 percent in calculation CALC-DR-01 (run 3), confirmed by the modeller's mail. Drainage condition 1 and Environment item 1 depend on it (Conflict)
3. The Link Road culvert is asked about by the Drainage Authority (25 percent blockage) and the Roads Authority (50-year check), and calculation CALC-DR-07 has neither. One joint answer is needed, as the earlier response's second round shows (Gap)
4. The ecological appraisal is a February 2026 walkover, outside the April to September season, and the next season starts after the Environment Authority's deadline (Needs decision)
5. Drainage leads 10 of the 18 answers and holds 6 of the 10 open items, which the even counts by report hide (At risk)
6. "Nothing goes to groundwater" is claimed in Teams with no document, while the basin lining is still to be confirmed (Unsupported)
7. Environment item 1 also asks for the Mill Brook corridor, which the flood model does not cover (an item that asks for several things, split into points) (Partly supported)
8. Documents needed before works start on Monday 1 February 2027: the drainage maintenance plan is not started and has no date (Gap), the construction traffic management plan is not started but planned from mid-December (Partly supported), and the construction environmental management plan is a draft (Partly supported) (Gap)
9. The Roads Authority expects an updated swept path drawing in its comments without numbering it. Revision B predates the revised junction (To confirm)
10. The Roads Authority report is in favor in its summary but carries three conditions in its annex, so it is registered as favorable with conditions (Resolved)
11. Eight requirements can be answered now: discharge of 7.5 litres per second per hectare against a limit of 8, an access 4.5 metres wide, splays of 2.4 by 90 metres, attenuation, treatment, silt control and Proseware's programme for both heritage conditions (Supported)
12. A working draft of the drainage response, marked not for issue, states a blockage allowance and a climate allowance that no calculation shows. It is set aside (Set aside)
13. A resident's name, address and telephone number in the Teams channel are kept out of the evidence and of every output (Pass (check))

## What it gives back

- Requirements compliance matrix with sources: Opens on a one-page summary: every requirement with its evidence, status, standard, planned answer date and draft answer. Workbook.
- Response draft: One response for each authority in its own numbering, with draft answers where the files support them and every gap marked with an owner. Document.
- Gaps for the project team: A briefing for each discipline lead with what is needed and by when, kept as drafts. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
