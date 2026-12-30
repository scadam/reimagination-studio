---
name: check-engineering-change
description: |
  Checks an engineering change package before its design review for a design and product engineer. Reads every
  revision in the package and sets aside superseded copies, traces each review comment to the revision that should
  hold the fix, checks the BOM, the drawings and the work instruction against the design rules, the part library,
  the torque table and the change history, and lists every part, document, supplier and product variant the change
  touches. Delivers an Excel change check and impact list that opens on a visual summary, a Word change check with
  findings, sources and questions for the design owner, and a one-page web summary. Use when asked to
  "help me check an engineering change and design review", "check this engineering change before the design review",
  "trace the review comments on this change request", "check the BOM and drawings against our design rules" or
  "list the parts, documents and suppliers this change affects". Do NOT use for drawing or correcting parts,
  approving or releasing a change in PLM, sending questions to the design owner, back-checking P&IDs or checking
  estimating inputs for a tender.
metadata:
  category: engineering
  icon: Ruler
  version: "1.0.0"
---

# Engineering change and design review check

## Overview

This skill helps a design and product engineer check an engineering change package before the design review.
Cowork reads every revision, traces each review comment, checks the standards and reports the findings, each with
the file and the line, note or step behind it. The user stays in charge: they choose the information, the design
owner answers the questions, and the head of engineering decides at the review. Scripts in `scripts/` do every
comparison, check and calculation and build every file, so no number, part number or status is typed by hand. This
may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence at
each step, and keep messages short.

## When to use

- An engineering change request and its package (BOM, drawings, work instruction) have gone out for design review.
- The design owner says the review comments are closed and the package is ready for the decision.
- The head of engineering asks what the change touches, what is still open and whether it can be released.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Drawing, correcting or redrawing parts, or editing the BOM, the drawings, the registers or the comment log.
- Approving, rejecting or releasing a change in the PLM system. The head of engineering decides.
- Back-checking P&IDs and line lists, or checking estimating input workbooks for a tender.
- Strength calculations or fatigue analysis. This skill checks the documents against each other and the rules.

## Quick start

```
User: "Help me check an engineering change and design review"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/ecc-inputs/
3. Reads every revision     ecc.py load, then ecc.py analyse
4. Traces each comment      read the comment trace
5. Checks the standards     read evidence.md, write narrative.json, ecc.py check
6. Reports findings         ecc.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/check-engineering-change; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/check-engineering-change 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name check-engineering-change 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/ecc-skill/`. The references are in `$D/references/`.
2. Check that `ecc.py`, `ecc_load.py`, `ecc_analyse.py`, `ecc_build.py`, `ecc_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the checks.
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
   - "Use the sample files": made-up data for Contoso Manufacturing, engineering change ECR-2417 on the P-500 motor
     bracket. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the change request, the BOM and drawing register, the drawings, the
     review comments, the design rules and the messages about the change, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/ecc-inputs/

- Sample files: run `python3 working/ecc-skill/ecc.py sample --out working/ecc-inputs`. Tell the user these are 14
  made-up sources that stand in for what a design and product engineer reads before a design review (PLM exports of
  the BOM, registers, part library, where-used report and comment log, drawings from the CAD vault, the design
  rules and change history, the work instruction, a supplier quotation, the test plan, Outlook and Teams), plus a
  guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/ecc-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three files on the scenario page (change request, BOM and drawing register, design rules
  and change history) are enough for a first check: the checks that need drawings, comments or a where-used report
  show as Not checked with the reason.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads every revision (task "Reads every revision")

1. Run `python3 working/ecc-skill/ecc.py load --in working/ecc-inputs --work working/ecc-run`.
2. Tell the user in three to five short lines what you found: the change and the product, the design review and
   release dates, which file plays which part, the rules revision and the library release, anything set aside and
   why (a superseded drawing, a guide file), and which checks cannot run because a source is missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The folder holds several change requests: ask which one, then re-run load with `--ecr <number>`.
   - No design review date in the files: ask for it, then re-run load with `--review-date YYYY-MM-DD` (and
     `--release-date YYYY-MM-DD` if the release date is also missing).
   - Who decides, only if no file names the decider: ask, then re-run load with `--decider "<role>"`.
   - No company name in the files: ask, then re-run load with `--company "<name>"`.
   Load dates the check today, or the day before the review when the review date in the files has already passed,
   and says so. Use `--as-of YYYY-MM-DD` only if the user asks for another date. If load ends with exit code 2
   (neither a change request nor a BOM), stop, say what is needed and wait for the user.
4. Run `python3 working/ecc-skill/ecc.py analyse --work working/ecc-run`.
5. Tell the user in one or two lines what the revision check found, for example: "13 sources read. DWG-P500-215
   rev A was set aside because the package holds rev B, and BOM line 130 still points to rev A."

## Step 4: Traces each comment (task "Traces each comment")

The analysis traced every review comment to the revision that should hold the fix, never to the design owner's
response, and traced each proposed change line of the request into the BOM and the registers. Read the comment
trace in `working/ecc-run/evidence.md` and tell the user in one or two lines, for example: "3 of 12 comments were
closed without the fix: C-04 (torque note), C-08 (bolt) and C-12 (coating cost). 4 are still open." Without a
comment log, say how many proposed change lines were traced and how many have a problem.

## Step 5: Checks the standards (task "Checks the standards")

1. Read `working/ecc-run/evidence.md` in full: the change, the people who can confirm, the sources, every finding
   with its facts and locations, the change check points, the comment trace, the design rules, the impact list,
   the cost, the key dates and the conditions for release.
2. Write `working/ecc-run/narrative.json` from `narrative_template.json`, following
   `references/writing-guide.md`. In short:
   - Every number, part number, revision, torque, date and amount comes from evidence.md, never from mental
     arithmetic.
   - Every finding cites its sources (S1, S2 and so on) and names the BOM line, drawing note, work instruction step,
     comment or message behind it.
   - Keep the scripts' titles, statuses, severities and owners. A response in the comment log is never evidence.
   - Keep the questions for the design owner and write why each matters. Write three to seven questions the head
     of engineering is likely to ask, with suggested answers and sources.
   - Set out the options for the decision without choosing one, and draft the messages as drafts only.
   - Cite a flagged message by its complaint number only. Never write a name, initials or a health detail from it.
3. Run `python3 working/ecc-skill/ecc.py check --work working/ecc-run` and fix everything it lists.
   `references/change-check-rules.md` explains each check, the severities and the statuses if the user asks.

## Step 6: Reports findings and saves (task "Reports findings")

1. Run:
   `python3 working/ecc-skill/ecc.py build --work working/ecc-run --out working/ecc-out --preparer "<user name and role>" --reviewer "<decider's name, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user: their name and job title from their profile, else "Design and product
   engineer", for example "Johanna Lorenz, Design and product engineer". The reviewer is the head of engineering
   named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/ecc-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/ecc-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: whether the change is ready for release, the Critical findings and
   the shop-floor errors caught, the decision for the head of engineering and the review date, which file to open
   first (the workbook opens on its Summary sheet) and that the web page is the one to share with a manager. Offer
   one next step: going through the questions for the design owner together, putting the drafts into Outlook
   drafts (as drafts only, never sent, and only when the user worked on their own files), or running the check
   again when the corrected package arrives.

## Output

- **Change check and impact list (Excel).** Opens on a Summary sheet: key figures, the story, what the change
  touches and how much of it the request names in one chart, the check points for review with status colours, the
  checks and how to read the workbook. Then Change check (every point with what the package says and what it was
  checked against), Findings, Impact list (parts, documents, suppliers and products, with a chart), Comment trace,
  Change lines, Design rules, Revisions, BOM by variant, Cost check (with a saving bridge), Key dates, Questions for
  the design owner, Checks, Questions and open items, Drafts (not sent) and Sources. Red needs action before
  release, amber needs a decision or a look, green agrees with its rule.
- **Change check with findings and sources (Word).** Key figures, the result in brief, the findings at a glance,
  what the request proposes, the revisions read, the comment trace, the design rules, the impact on parts,
  documents and suppliers, the cost, the key dates, the questions for the design owner, the decision with its
  conditions for release, the findings in detail, questions to expect, open items, drafts, how the check was done,
  sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the user
  can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change the change request, the BOM, a drawing, the work instruction, a register or the comment
  log, and never close a comment or move a change in the PLM workflow.
- Never send, post or upload questions or messages. They are drafts until the user sends them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never check against a superseded revision of a drawing or a work instruction, and say which file was set aside.
- A comment is closed only when the change can be seen in the revision that closed it. Never take a response, a
  message or a verbal report as evidence.
- Never invent a part number, a torque, a cost, a date or a reason. Mark what is not supported and name who can
  confirm it.
- Keep the severities and statuses the scripts give. Never downgrade a Critical finding to meet a review date.
- Personal details stay out: a message that names an injured person or a health detail is cited by its complaint
  number and failure mode only. Name people by role, and private individuals never by name.
- The check is a draft. The head of engineering decides at the design review. Say so.

## Example

**Request:** "Help me check an engineering change and design review" with the sample files.

**Result** (check values for the sample, never copy them into a pack): ECR-2417 is not ready for release. 13
sources read, DWG-P500-215 rev A set aside as superseded. 11 findings, 2 Critical and 8 Major, 5 of which would
reach the shop floor. BOM line 150 adds the obsolete bolt CM-FS-1030 (replaced by CM-FS-1035 since ECN-2026-0066),
and comment C-08 was closed without the fix. No test or calculation covers the rev B bracket: the report is due on
Friday 27 November 2026, 10 days after the review. The bracket bolts have three torques: 25 N·m on note 7 of
DWG-P500-000 rev G, 49 N·m in WI-P500-07 rev 4 and 70 N·m in the torque table. The P-500L loses its bracket and
bolts with nothing in their place, and the base plate keeps M8 threads for M10 bolts. The same change was reversed
on the P-400 by ECN-2025-0388. The request leaves out the P-500L, 7 documents and the supplier Proseware. The saving
is US$2.51 a pump rather than US$4.42. 3 of 12 comments were closed without the fix, 5 of 12 design rules are met,
and the head of engineering chooses on Tuesday 17 November 2026 to defer or to approve with 10 conditions.
