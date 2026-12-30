# Packaged skill: back-check-pid-drawings

Scenario page: "Help me back-check drawings and P&IDs" (Energy and utilities; Discipline engineer and document controller).

## SKILL.md

````markdown
---
name: back-check-pid-drawings
description: |
  Back-checks a new revision of P&IDs and drawings for a discipline engineer and document controller. Reads every
  revision and compares it item by item with the last one, traces each comment of the last review to what the drawing
  or the line list now shows, checks lines, pipe classes, relief valves, tags and title blocks against the line list,
  the data sheets and the owner's standard, and locates every discrepancy by drawing and grid. Delivers an Excel
  discrepancy list that opens on a visual summary, a Word back-check report with draft comments for the originator
  and a one-page web summary. Use when asked to "help me back-check drawings and P&IDs", "back-check the new
  revision of our P&IDs", "trace the comments of the last drawing review", "check these P&IDs against the line list
  and our standard" or "list the discrepancies on these drawings by location". Do NOT use for drawing or correcting
  P&IDs, approving drawings for construction, sending comments to the originator or checking estimating inputs.
metadata:
  category: engineering
  icon: Ruler
  version: "1.0.0"
---

# Drawing and P&ID back-check

## Overview

This skill helps a discipline engineer and document controller back-check each new revision of a drawing package
before the comments go back to the originator. Cowork reads every revision, traces each comment of the last review,
checks the standards and reports the findings, each with its drawing and grid. The user stays in charge: they choose
the information, and the engineering manager decides what goes back to the originator. Scripts in `scripts/` do every
comparison and check and build every file, so no number, location or status is typed by hand. This may be the user's
first time with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep
messages short.

## When to use

- A new revision of P&IDs or drawings has arrived for review, with its line list and data sheets.
- The comments of the last review have to be traced before the drawings are issued for construction.
- The engineering manager asks which comments are really closed, or what changed without a revision triangle.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Drawing, correcting or redrawing P&IDs, or editing the register, the line list or the comment log.
- Approving drawings for construction or accepting a deferral. The engineering manager decides.
- Hazard studies or relief valve sizing. This skill checks the documents against each other and the standard.
- Checking estimating input workbooks for a tender.

## Quick start

```
User: "Help me back-check drawings and P&IDs"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/bc-inputs/
3. Reads every revision     bc.py load, then bc.py analyse
4. Traces each comment      read the comment trace
5. Checks the standards     read evidence.md, write narrative.json, bc.py check
6. Reports findings         bc.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/back-check-pid-drawings; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/back-check-pid-drawings 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name back-check-pid-drawings 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/bc-skill/`. The references are in `$D/references/`.
2. Check that `bc.py`, `bc_load.py`, `bc_analyse.py`, `bc_build.py`, `bc_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page:
   "Reads every revision", "Traces each comment", "Checks the standards", "Reports findings". Move each to in
   progress and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock to "I will use the files you
   attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion, with the header "Information" and the question
   "Which information should I use?":
   - "Use the sample files": made-up data for Contoso Energy, the revision C review of the Northgate Train 2 P&IDs.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the latest transmittal, the drawing register and content, the comment
     log, the line list and the standard, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/bc-inputs/

- Sample files: run `python3 working/bc-skill/bc.py sample --out working/bc-inputs`. Tell the user these are 13
  made-up sources that stand in for what a discipline engineer uses on a revision cycle (the document management
  system register and PDF drawings, P&ID database exports, the originator's line list and data sheets, the comment
  log, the owner's standard, Outlook, the Primavera P6 schedule and Teams), plus a guide that answers anything you
  would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/bc-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads every revision (task "Reads every revision")

1. Run `python3 working/bc-skill/bc.py load --in working/bc-inputs --work working/bc-run`.
2. Tell the user in three to five short lines what you found: the package, the revision being checked and the one
   it is compared with, which file plays which part, the units, anything set aside and why (a superseded line list,
   a guide file), and which checks cannot run because a source is missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Several earlier drawing content exports and no clear previous revision: ask which, then re-run load with
     `--previous <revision>`.
   - Load says no message gives a date to work from, and a transmittal or schedule was supplied: ask which date
     to work from, then re-run load with `--as-of YYYY-MM-DD`.
   - Who decides what goes back to the originator, only if no file names them: ask, then re-run load with
     `--decider "<name>, <role>"`. It goes in the approval block.
   If load ends with exit code 2 (no drawing content, or nothing to check it against), stop, say what is needed and
   wait for the user.
4. Run `python3 working/bc-skill/bc.py analyse --work working/bc-run`.
5. Tell the user in one or two lines what the revision comparison found, for example: "6 drawings read. 17 items
   changed between revisions B and C, and 2 changes have no revision triangle, comment or change-list entry."

## Step 4: Traces each comment (task "Traces each comment")

The analysis traced every comment of the last review to what the new revision shows, never to the originator's
answer. Read the comment trace in `working/bc-run/evidence.md` and tell the user in one or two lines, for example:
"12 of 14 comments are verified on the drawings or in the list. K-08 is reported closed, but PSV-2103 is not on
NG2-PID-1104, and K-09 is deferred."

## Step 5: Checks the standards (task "Checks the standards")

1. Read `working/bc-run/evidence.md` in full: the findings and notes with their facts and locations, the comment
   trace, the changes between revisions, the 20 checks, the sources and the people.
2. Write `working/bc-run/narrative.json` from `narrative_template.json`, following
   `references/writing-narrative.md`. In short:
   - Every number, size, pressure, date and location comes from evidence.md, never from mental arithmetic.
   - Every finding cites its sources (S1, S2 and so on) and names the drawing, grid, line, tag or comment behind it.
   - Keep the scripts' titles, severities and statuses. The originator's answer is never evidence.
   - Write one comment for the originator per discrepancy: location, what is wrong, what it was checked against,
     the clause and the correction needed, with no internal discussion.
   - Write five to nine questions the engineering manager is likely to ask, with suggested answers and sources.
   - Say only who is away and until when. Never give a reason for an absence.
3. Run `python3 working/bc-skill/bc.py check --work working/bc-run` and fix everything it lists.
   `references/back-check-rules.md` explains each check, the severities and the statuses if the user asks.

## Step 6: Reports findings and saves (task "Reports findings")

1. Run:
   `python3 working/bc-skill/bc.py build --work working/bc-run --out working/bc-out --preparer "<user name and role>" --reviewer "<decider, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user: their name and a job title of at most three words from their profile, else
   "Discipline engineer", for example "Carlos Slattery, Discipline engineer".
   The reviewer is the engineering manager named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/bc-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/bc-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the critical findings and the
   decisions for the engineering manager, the date the comments must go back, which file to open first (the
   workbook opens on its Summary sheet) and that the web page is the one to share with a manager. Offer one next
   step, such as putting the cover note for the originator or the note to the engineering manager into Outlook
   drafts (as drafts only, never sent, and only when the user worked on their own files), or running the back-check
   again when a corrected revision arrives.

## Output

- **Discrepancy list with locations (Excel).** Opens on a Summary sheet: key figures, the story, discrepancies by
  drawing and severity in one chart, the items for review with status colours, the checks and how to read the
  workbook. Then Discrepancy list, Findings, Comment trace (with a chart), Line list check, Relief valves, Revision
  changes, Coverage by drawing, Comments for originator (drafted, not sent), Checks, Questions and open items, Drafts
  (not sent) and Sources. Red needs action before issue, amber needs a decision or a look, green is verified.
- **Back-check report (Word).** Key figures, the result in brief, the findings at a glance, the results of all checks,
  critical and major findings with their locations, the comment trace, the changes between revisions, the decisions
  and the return date, the comments for the originator, what was set aside, questions to expect, open items, drafts,
  how the back-check was done, sources and an approval block for the engineering manager.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the user
  can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change a drawing, the register, the line list or the comment log, and never close a comment in
  the review workflow.
- Never send, post or upload comments to the originator. Comments and messages are drafts until the engineering
  manager approves them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never check against a superseded revision of a drawing, a line list or the standard, and say which file was set
  aside.
- A comment is closed only when the change can be seen on the drawing or in the list. Never take the originator's
  answer, a transmittal or a verbal report as evidence.
- Never invent a location, a value or a reason. Mark what is not supported and name who can confirm it. Certified
  vendor data governs over preliminary data.
- Keep the severities and statuses the scripts give. Never downgrade a critical finding to fit a deadline.
- Personal details stay out: name people by role and availability only, never give a reason for an absence or any
  health detail.
- The pack is a draft until the engineering manager approves it. Say so.

## Example

**Request:** "Help me back-check drawings and P&IDs" with the sample files.

**Result** (check values for the sample, never copy them into a pack): 6 drawings read, 5 at revision C and
NG2-PID-1105 still at revision B. 9 discrepancies located by drawing and grid, 3 critical, 4 major and 2 decisions.
PSV-2102 is drawn at 44 bar g on NG2-PID-1102 (grid B3), above the 40 bar g MAWP of V-2101, a change with no revision
triangle. K-08 is reported closed but PSV-2103 is not on NG2-PID-1104. VT-3604-A1A has a design pressure of 21 bar g,
above the 17 bar g limit of class A1A. 12 of 14 comments are verified with evidence, and 2 of 17 changes between
revisions B and C are unexplained. 30 lines are drawn and 30 listed, but NG-3306-B1A is not listed and NG-3206-B1A is
listed although deleted. The comments must reach Litware Engineering by Wednesday 25 November 2026 to hold the
construction issue on Wednesday 9 December 2026. Line list revision 2 was set aside as superseded.
````

## references/back-check-rules.md

````markdown
# Back-check rules: what the scripts check and how they rank it

The scripts apply these rules. Use this note to answer questions about a result. Never change a status or a
severity by hand: if the user disagrees, record their view in the narrative and let the engineering manager decide.

## What counts as evidence

- A comment is verified only when the change can be seen on the new revision: the tag, line, class, size, value or
  title block it asked for is in the drawing content (or the PDF), the line list or the data sheets.
- The originator's response ("Accepted. Added."), a transmittal that says "all comments incorporated" and a verbal
  report in a message are claims. They are tested against the drawing, never used as evidence.
- Certified vendor data governs over preliminary data in the line list and the data sheets.
- The current revision of each document is the one the input register or the drawing register names. Superseded
  copies are set aside and listed with the reason.

## The checks, in the order they run

| Step | Check | Fails or warns when |
|---|---|---|
| Reads every revision | Current revisions used | A superseded copy is set aside (it is reported, the check passes) |
| Reads every revision | Every drawing read at the package revision | A drawing is behind the package revision or has no content |
| Reads every revision | PDF agrees with the content export | A sheet's revision, lines or tags differ from the export |
| Reads every revision | Every change between revisions explained | A change has no closed comment and no change-list entry |
| Traces each comment | Every comment verified | A comment reported closed is not visible, or is deferred |
| Traces each comment | Transmittal claims supported | The transmittal claims a comment that the trace does not support |
| Checks the standards | Line list based on the register revision | Line list rows are based on an older drawing revision |
| Checks the standards | Every drawn line listed, every listed line drawn | The sets differ, even when the counts agree |
| Checks the standards | Size, class and insulation agree | Drawing and line list differ |
| Checks the standards | Numbering, fluid codes and classes follow the standard | A line number breaks the rule or uses an unknown code |
| Checks the standards | Design pressure and temperature within class limits | A line exceeds the limit of its pipe class |
| Checks the standards | Test pressure given for every line | A test pressure is missing or off the stated factor |
| Checks the standards | Relief cover of vessels and exchangers | Equipment has no relief valve and no stated reason |
| Checks the standards | Set pressure not above the MAWP | On the data sheet or on the drawing |
| Checks the standards | Every relief valve in the data is drawn | A relief valve is missing from its drawing |
| Checks the standards | Certified vendor data agrees | The data sheets differ from the certified values |
| Checks the standards | Tags, tag format and fail actions | A tag breaks the format, repeats, or an actuated valve has no fail action |
| Checks the standards | Title blocks complete | Revision, date, originator or checker is missing |
| Reports findings | Comments can go back in time | The schedule needs the comments before the contract date, or the date has passed |
| Reports findings | Personal details kept out | Always passes: a message with a personal reason is withheld |

A check that cannot run because its source is missing shows as Info with the reason, and the report says so.

## Severity and ranking

- **Critical**: could lead to overpressure or a loss of containment if built as drawn (a relief valve missing or
  set above the MAWP, a line above its class limits).
- **Major**: would cause rework or wrong material (size or class conflicts, lines missing from the line list, a
  stale line list, an unexplained removal).
- **Minor**: drafting only (tag format, title block details).
- **Decision**: the engineering manager must decide (a drawing left at the previous revision, a deferred comment,
  equipment with no stated relief basis).

Findings are ranked critical first, then major, minor and decisions, and within each by drawing and grid. Notes for
the decider (the return date, files set aside, details kept out) follow the findings.

## Status words

| Status | Meaning |
|---|---|
| Verified | The change can be seen on the drawing or in the list |
| Not incorporated | Reported closed, but not on the drawing or in the list |
| Deferred | Accepted and left open for a later revision |
| Conflict | Two sources disagree (drawing and line list, drawing and data sheet) |
| Gap | Something required is missing (a line list row, a stated reason) |
| Fail | A rule of the standard is broken |
| Unexplained | A change between revisions with no triangle, comment or change-list entry |
| Needs decision | The engineering manager decides |
| At risk | A date can still be met, but only with a decision now |
| Set aside | A file was not used, with the reason |
| Withheld | A personal detail was kept out of the pack |
````

## references/finding-sources.md

````markdown
# Finding the information for a drawing and P&ID back-check

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Drawing register (number, title, revision, date, status, checker) and the input register | "drawing register", "document register", "MDR", "register export" | Document management system, project SharePoint site | Required |
| 2 | Drawing content at the new revision: lines, tags, valves, set pressures, grid | "P&ID content", "P&ID database export", "line and tag report" | Intelligent P&ID tool export, or the issued PDF with a text layer | Required (one of the two) |
| 3 | Drawing content at the previous revision | The same export kept from the last review | Document control working folder | Strongly advised, needed for the comparison |
| 4 | Comment log of the last review, with the originator's responses | "comment resolution sheet", "CRS", "review comments", "comment log" | Review workflow in the document management system | Required |
| 5 | Line list, equipment data and relief valve data | "line list", "line designation table", "LDT", "equipment list", "PSV data sheets" | Originator's engineering database export, in the transmittal | Required |
| 6 | Owner's piping and P&ID standard with the pipe class table | "piping class", "pipe spec", "P&ID standard", "drafting standard" | Engineering standards library | Required |
| 7 | Issued drawings as PDF | The drawing numbers with the revision | Document management system | Advised (cross-check of the export) |
| 8 | Transmittal with the originator's claims and change list | "TRN", "transmittal", the package code | Outlook | Advised |
| 9 | Certified vendor data | "certified data", "vendor data", the equipment tags | Outlook, vendor document register | Advised |
| 10 | Engineering manager's instructions and the originator's queries | Mail about the review, deferrals and dates | Outlook | Optional |
| 11 | Schedule: review finish, issue for construction, durations, holidays | "P6 export", "schedule extract", "look-ahead" | Planning team's site, exported from Primavera P6 | Optional (return date check) |
| 12 | Project channel messages | Reviews, availability, verbal updates | Teams | Optional |

## How to search

1. Fix the scope first: the package or project code and the revision being checked (for example "NG2 revision C").
2. Files: use the Microsoft 365 search tool with the package code and revision in the query, for example
   "NG2 P&ID register", "NG2 P&ID content revision C", "NG2 line list", "NG2 comment resolution sheet revision B",
   "piping class table 2026", "NG2 P&ID revision C pdf". Prefer the newest file of each kind in the project folder.
   Keep every revision of the line list you find, because the load step sets aside superseded ones and says why.
3. Mail: find the transmittal of the new revision, certified vendor data and any query or instruction about this
   review (search words: transmittal, the package code, the drawing numbers, certified, comments, deferral) since
   the previous issue. Read each message in full.
4. Teams: read the project or engineering channel for the same window. Keep only messages about the review.
5. Download each file into working/bc-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file when the mail tool offers it. Otherwise write one text file per message in
working/bc-inputs/, starting with the headers:

```
From: Megan Bowen <megan.bowen@litwareinc.com>
To: Carlos Slattery <carlos.slattery@contoso.com>
Sent: Friday, 13 November 2026 16:30
Subject: TRN-LIT-NG2-0147: NG2 P&IDs revision C and line list revision 3 issued for review
<the message body, as written>
```

Teams messages go in one text file, one line per message:

```
[Fri 20 Nov 2026 16:20] Lee Gu (Lead piping engineer): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the findings quote it.

## If something is missing

| Missing | What to do |
|---|---|
| Drawing content and PDF | Stop. There is nothing to check. Ask for the P&ID export or the PDFs. |
| Comment log, line list and standard | Stop. There is nothing to check the drawings against. Ask for them. |
| Comment log only | Carry on, say that no comment was traced, and show it on the first page. |
| Previous revision | Carry on, say that changes between revisions were not compared, and ask for the export kept from the last review. |
| Standard | Carry on with the line list and comment checks, and say that classes and numbering were not checked. |
| Transmittal or schedule | Carry on, and say that the originator's claims or the return date were not checked. |
| Who decides | Use "the engineering manager" and ask for the name before the pack is issued. |
````

## references/writing-narrative.md

````markdown
# Writing narrative.json

Start from working/bc-run/narrative_template.json and save the result as working/bc-run/narrative.json. Read
evidence.md in full first. It lists every finding with its facts, numbers, locations and sources, the comment
trace, the changes between revisions, the checks and the people. The scripts have already decided every number,
status and severity. You write the words.

## Rules

- Take every number, date, size, pressure and count from evidence.md. When you need a new figure (a difference, a
  share), compute it with Python. Never do arithmetic in your head. The quickest way is a short Python script that
  reads analysis.json, holds your wording and writes narrative.json.
- Cite sources as [S4] or [S4, S9] after each fact, using the ids in evidence.md. Put citations in "what", in the
  summary and in answers. Name the drawing, grid, line, tag or comment that proves the fact.
- Keep each finding's id and title exactly as in the template. Do not change a status or a severity in your words:
  a Critical finding is critical, a decision is a decision.
- The originator's answer ("Accepted. Added.") is never evidence. Say what the drawing or the list shows.
- Locations are written as "NG2-PID-1104, grid B4". Use the drawing numbers, grids, line numbers and tags exactly
  as they appear in evidence.md.
- Write short, plain sentences in formal British English, with full stops rather than semicolons, no contractions,
  no Markdown and no adjectives such as "significant" without a number. Units as in the files (inch, bar g, C).
- Never say that anything was sent, approved, changed or fixed. Comments are drafts until the decider approves them.
- Personal details stay out. If evidence.md says a message was withheld, write only who is away and until when.
  Never give a reason for an absence.
- Name people only as evidence.md names them (the decider, the people who can confirm, the originator's people).

## Fields

| Field | Content |
|---|---|
| headline | One sentence of at most 300 characters: how many discrepancies, how many critical, and the one or two that matter most. |
| summary | Three or four sentences: what was read and set aside, the comment trace result, the changes between revisions, and the date and decisions. |
| findings[].what | Two or three sentences: what the drawing shows, what it was checked against and the difference, with citations and the location. |
| findings[].why | One or two sentences: what goes wrong on site or in the design if it is issued as it stands. |
| findings[].action | One sentence: who does what next (the originator corrects, process safety confirms, the decider decides). |
| findings[] (N1, N2 ...) | Notes for the decider: the return date, files set aside and details kept out. Write what, why and action as for a finding. They have no comment (the template has null). |
| findings[].comment | Findings F1, F2 ... only. The comment for the originator, as it would appear on the comment resolution sheet: start with the location, say what is wrong and what it was checked against, cite the clause of the standard, and say the correction needed. Neutral and factual, with no internal discussion and no names of Contoso people. For a decision item, say that Contoso's decision will follow. |
| questions[] | Five to nine questions the decider is likely to ask, each with a suggested answer from the evidence and its sources. Cover the critical findings, the comments closed without evidence, the decisions, the return date and what was set aside. |
| drafts[].body | D1: the cover note to the originator for the comment sheet, to be sent only after approval. D2: a short note to the decider with the critical findings, the decisions and the date. D3 (when present): questions for process safety. Each a few short paragraphs, signed by the user. |
| manager_note | Four or five sentences in the user's voice for their manager: what Cowork did, the result with the key numbers, that everything stayed in the Microsoft 365 tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |

## Example (one finding, from a different package)

```json
{
  "id": "F2",
  "title": "PT-1207 is reported added but is not on PID-0412",
  "what": "Comment C-17 asked for a pressure transmitter on the export header, and the log shows it closed at revision D [S6]. PID-0412 shows no PT-1207 at grid C5 or anywhere else [S3]. The instrument index lists PT-1207 on this drawing [S5].",
  "why": "The transmitter feeds the high pressure trip, so a drawing issued without it would leave the trip loop unbuilt on site.",
  "action": "The originator shows PT-1207 at grid C5 and re-issues PID-0412, and C-17 stays open until it is on the drawing.",
  "comment": "PID-0412, grid C5: comment C-17 is not incorporated. PT-1207 is listed in the instrument index for this drawing but is not shown (clause 4.2). Show PT-1207 on the export header and re-issue the drawing. C-17 remains open."
}
```

Then run `python3 working/bc-skill/bc.py check --work working/bc-run` and fix everything it lists.
````

## Its scripts (7): scripts/bc.py, scripts/bc_analyse.py, scripts/bc_build.py, scripts/bc_common.py, scripts/bc_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. K-08 is reported closed, and the transmittal says every comment except K-09 is incorporated, but PSV-2103 is not on NG2-PID-1104 (grid B4). Only its outlet line VT-3404-A1A was drawn, and a verbal report in Teams is not evidence (Not incorporated, critical)
2. PSV-2102 is drawn at 44 bar g on NG2-PID-1102 (grid B3), above the 40 bar g MAWP of V-2101 in the equipment data and the certified vendor data. Revision B showed 40 bar g, and the change has no revision triangle, comment or change-list entry (Conflict, critical (change unexplained))
3. VT-3604-A1A has a design pressure of 21 bar g, added to close K-11, which is above the 17 bar g limit of class A1A (NG2-PID-1106, grid B1) (Fail, critical)
4. NG-3402-D1A is drawn 6 inch on NG2-PID-1104 (grid D2) but listed 4 inch. The resize is in the change list, and the line list was not updated (Conflict, major)
5. The line list rows for NG2-PID-1103 are based on revision B while the register shows revision C, so NG-3306-B1A, drawn for K-04 (grid D5), has no row (Gap, major)
6. 30 lines are drawn and 30 are listed, so the counts agree, but NG-3306-B1A is not listed and NG-3206-B1A is still listed although revision C deleted it (Conflict, major)
7. Drain valve HV-2131 on DR-3303-D1A was removed from NG2-PID-1103 (grid D3) with no revision triangle, comment or change-list entry (Unexplained, major)
8. NG2-PID-1105 is still at revision B with K-09 deferred, and Litware Engineering asks Contoso to accept both. V-2102 has no relief valve and no stated reason on the drawing, although Fabrikam's certified data gives the basis (Needs decision (two items))
9. Line list revision 2 is superseded by revision 3 and is set aside. Using it would make K-11 and K-12 look not incorporated and hide finding 3 (Set aside)
10. The comments must reach Litware Engineering by Wednesday 25 November 2026 to hold the issue for construction on Wednesday 9 December 2026. The contract allows until Tuesday 1 December 2026 (10 working days, with holidays on 26 and 27 November), which would move the issue to Friday 11 December 2026 (At risk)
11. A Teams message gives the medical reason for a colleague's absence. The pack says only that Kat Larsson is away until Friday 4 December 2026 and that Debra Berger covers process safety (Withheld)
12. Clean passes: 12 of 14 comments verified with evidence, line numbers and pipe classes, test pressures at 1.5 times design, certified vendor data, the PDF set against the content export, tags and fail actions, title blocks, and no discrepancy on NG2-PID-1101 (Verified, Pass)

## What it gives back

- Discrepancy list with locations: Opens on a one-page summary with discrepancies by drawing and severity, then every discrepancy with its drawing, grid, clause and status, the comment trace, the line list and relief valve checks and the changes between revisions. Workbook.
- Back-check report: The results of every check, the critical findings with their locations, the comment trace, the decisions for the engineering manager and an approval block. Document.
- Comments for the originator: One comment per discrepancy in the form of the comment resolution sheet, with a cover note, drafted in the workbook and the report and never sent. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
