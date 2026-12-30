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
