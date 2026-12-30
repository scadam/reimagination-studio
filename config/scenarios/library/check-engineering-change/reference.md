# Packaged skill: check-engineering-change

Scenario page: "Help me check an engineering change and design review" (Manufacturing; Design and product engineer).

## SKILL.md

````markdown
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
````

## references/change-check-rules.md

````markdown
# Change check rules: what the scripts check and how they rank it

The scripts apply these rules. Use this note to answer questions about a result. Never change a status or a
severity by hand: if the user disagrees, record their view in the narrative and let the decider decide.

## What counts as evidence

- A review comment is verified only when the change it asked for can be seen in the revision that closed it: the
  part number, thread, diameter, torque, coating or amount is in the drawing, the BOM or the work instruction.
- A response in the comment log ("Agreed. BOM updated."), a message saying "all comments are answered" and a
  verbal report are claims. They are tested against the documents, never used as evidence.
- The revision of each document is the one the drawing register and the package register name. An earlier
  revision in the folder is set aside and listed with the reason.
- The part library release named on the Part library sheet governs the status of every part (Released, Pending
  release, Obsolete, Blocked).
- The design rules file governs the rules and their severity. Without it the skill applies its baseline rules
  (BR-01 to BR-08) and says so.

## The checks, in the order they run

| Step | Check | Fails or warns when |
|---|---|---|
| Reads every revision | Every item in the review package was received | An item the package register expects is missing (a test report, a calculation) |
| Reads every revision | Each document was read at the revision in the package | A superseded copy is set aside (reported, the check passes) |
| Reads every revision | The BOM, the register and the request agree on every revision | A BOM line points to another drawing revision than the register |
| Traces each comment | Every closed review comment shows in the package | A comment is closed but its change is not in the revision that closed it |
| Traces each comment | Every proposed change line is in the BOM and the register | A proposed line has no BOM line or register entry, or one with a problem |
| Checks the standards | The design rules were read and applied | No rules file (the baseline rules are used) |
| Checks the standards | The part library release is the current one | The BOM is checked against another release |
| Checks the standards | Units are consistent or converted | A file uses other units (pounds, inches), which are converted and shown |
| Reports findings | The cost in the request reconciles with the BOM unit costs | The arithmetic of the saving does not agree with the BOM |
| Reports findings | Personal details are kept out of the pack | Always passes: a message with a health detail is cited by its complaint number only |

Then the design rules are applied one by one (Met, Not met, Partly met or Not checked with the reason), and every
point the package must agree with is listed as a change check point: library status, drawing revision on each BOM
line, BOM against the assembly drawing's parts list, tightening torque on the drawing, the work instruction and
the torque table, the threads of the mating part, clearance holes, coatings, evidence before release, the earlier
change history, products, documents and suppliers named in the request, the notice to a supplier that loses
volume, the saving per pump and the key dates.

## The impact list

Every product, part, document and supplier the change touches, from the BOM (per variant), the where-used report,
the assembly drawing and the request. Each item is In the request, To change (named but wrong), Not in the request
or No change needed. A variant whose removed lines have no replacement loses lines: the family BOM can look
balanced while one variant would be built without a part.

## Severity and ranking

- **Critical** (from the design rules): stops release, for example an obsolete part on the BOM or no test or
  calculation for a load-carrying part.
- **Major**: must be resolved or accepted by the decider before release, for example a wrong drawing revision,
  conflicting torques, a variant left without a part, a mating part not in the change, a reversal in the history
  that the request does not address, or a cost claim that leaves out costs.
- **Minor**: recorded and resolved after release.
- **Shop floor**: a finding whose error would reach kitting or assembly if the change were released as it is.

Findings are ranked by severity, then shop-floor errors first, then by status (red before amber). The decision for
the decider comes last. Every open Critical and Major finding gives one condition for release.

## Status words

| Status | Meaning |
|---|---|
| Fail | A design rule is broken (an obsolete part, a wrong revision) |
| Gap | Something required is missing (a test report, a variant's part, a document in the request) |
| Conflict | Two sources disagree (drawing, work instruction and torque table) |
| Mismatch | The BOM and the drawing list different parts |
| Unsupported | The request makes a claim the files contradict |
| Partly supported | A claim holds only in part (the saving, once the left-out costs are added) |
| At risk | A date or an approval falls after the review or the release |
| Needs decision | The decider chooses |
| Verified | The change a comment asked for is in the revision that closed it |
| Not verified | The comment is closed but the change is not there |
| Answered | The comment needed no document change and has a response |
| Open | The comment or the notice is still open |
| Not checked | A source is missing, with the reason |
| Pass | The point agrees with its rule or reference |
````

## references/finding-sources.md

````markdown
# Finding the information for an engineering change check

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large manufacturer uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The change request: reason, proposed change, affected products, cost, test plan, approvals | "ECR-<number>", "engineering change request", "change request", "ECO" | PLM change workflow, printed to the change folder in SharePoint | Required |
| 2 | The proposed bill of materials with Add and Remove lines, the drawing register, the part library and the package register | "BOM Rev <x>", "BOM redline", "drawing register", "part library", "item master" | PLM product data export, in the change folder | Required (the BOM) |
| 3 | Design rules with severity, and the engineering change log | "design rules", "design standard", "ECN log", "change history" | Engineering standards library and PLM change log | Required (else the skill's baseline rules are used and the pack says so) |
| 4 | Fastener torque table | "torque table", "tightening torques", standard number such as CS-105 | Engineering standards library | Advised (torque checks) |
| 5 | Design review comment log | "comment log", "review comments", "markups" | PLM review workflow export | Advised (else the proposed change lines are traced instead) |
| 6 | Drawings at the package revision, as PDF | "DWG-<number> Rev <x>" | CAD vault or PDM, published PDFs | Advised (parts list, notes, torque, threads) |
| 7 | Work instruction | "WI-<number>", "assembly instruction" | Manufacturing document control or MES | Advised |
| 8 | Where-used report for the changed parts | "where used", "impact analysis" | PLM | Advised (the impact list) |
| 9 | Supplier quotation | "quotation", "quote", "offer" | Purchasing, received by mail | Optional (cost check) |
| 10 | Test plan and test report, strength calculation | "test plan", "TP-", "test report", "calculation note" | Test laboratory site | Optional (evidence) |
| 11 | Mail from purchasing, quality and the design owner about the change | Subjects with the change number | Outlook | Optional |
| 12 | The engineering changes channel or chat | Messages that name the change number | Teams | Optional |

## How to search

1. Fix the change first: its number (ECR-2417 or similar) and the date of the design review. Ask only if neither the
   request nor the files settle it.
2. Files: use the Microsoft 365 search tool with the change number in the query, for example "ECR-2417",
   "ECR-2417 BOM", "ECR-2417 comments", and the drawing numbers the request names ("DWG-P500-215"). Then look for
   "design rules", "change history" and "torque table" in the engineering standards site. Prefer the files in the
   change folder and the newest revision of each drawing. Keep an older revision only if the register names it,
   and say so.
3. Mail: find messages that name the change number, sent since the request was raised. Read each in full.
4. Teams: read the engineering changes channel and chats for the same window. Keep only messages about the change.
5. Download each file into working/ecc-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each mail message as its own .eml file in working/ecc-inputs/, as plain text with these header lines, a blank
line and the body as written:

```
From: Alex Wilber <alex.wilber@contoso.com>
Date: Thu, 12 Nov 2026 15:42:00 +0000
To: Johanna Lorenz <johanna.lorenz@contoso.com>
Subject: RE: ECR-2417 supplier impact

<the message body, as written, with the sender's name and role at the end>
```

Save the Teams messages in one file, engineering-changes-channel.txt, with this first line and one message per
paragraph (a blank line between messages):

```
Teams channel export: <team> > <channel>

[Tue 10 Nov 2026 09:12] Irvin Sayers (Production engineer): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the findings quote it. If a message describes an
injury or a person's health, save it as written so that the scripts can keep it out of the pack.

## If something is missing

| Missing | What to do |
|---|---|
| Change request and BOM | Stop. There is nothing to check. Ask for them. |
| Design rules | Carry on with the skill's baseline rules, say so on the first page, and ask for the rules before the review. |
| Comment log | Carry on. The proposed change lines are traced into the BOM and the register instead, and the pack says the comments were not traced. |
| Drawings | Carry on. The torque, parts list and thread checks show as Not checked with the reason. |
| Where-used report | Carry on. The impact list is built from the BOM, and documents outside it show as not checked. |
| Quotation or test plan | Carry on and say which checks could not run. |
````

## references/writing-guide.md

````markdown
# Writing narrative.json

Start from working/ecc-run/narrative_template.json and save the result as working/ecc-run/narrative.json. Read
evidence.md in full first. It lists the change, the people who can confirm, the sources, every finding with its
facts, locations and sources, the change check points, the comment trace, the design rules, the impact list, the
cost, the key dates and the conditions for release. The scripts have already decided every number, status and
severity. You write the words.

## Rules

- Take every number, part number, revision, torque, date and amount from evidence.md. When you need a new figure
  (a difference, a share), compute it with Python. Never do arithmetic in your head. The quickest way is a short
  Python script that reads analysis.json, holds your wording and writes narrative.json.
- Cite sources as [S4] or [S2, S5] after each fact, using the ids in evidence.md. Put citations in "what", in the
  summary and in answers. Name the BOM line, drawing note, work instruction step, comment or message that proves
  the fact ("BOM line 150", "note 7 of DWG-P500-000 rev G", "comment C-08").
- Keep each finding's id, title, status, severity and owner as in the template. A Critical finding stays critical,
  and a decision stays a decision.
- A response in the comment log ("Agreed. BOM updated.") is a claim, never evidence. Say what the revision that
  closed the comment shows.
- Write short, plain sentences in formal British English, with full stops rather than semicolons, no contractions,
  no Markdown and no adjectives such as "significant" without a number. Use "rather than" instead of "not X, Y".
  Money as US$2.51 or US$38,000, dates as Tuesday 17 November 2026, torque as 70 N·m.
- Never say that anything was sent, approved, released or corrected. The drafts are drafts until the user sends
  them, and the change is decided by the decider named in evidence.md.
- Personal details stay out. When evidence.md flags a message, cite only the complaint number and the failure
  mode. Never write the initials, the injury or any health detail, even in a draft.
- Name people only as evidence.md names them, with their role. A design owner who appears as initials (Avery R.)
  stays that way.

## Fields

| Field | Content |
|---|---|
| headline | One sentence of at most 300 characters: whether the change is ready for release, how many findings would reach the shop floor, and the one or two that matter most. |
| summary | Three or four sentences: what was read and set aside, the comment trace, the design rules and the impact, and the decision and its date. |
| findings[].what | Two or three sentences: what the package says, what it was checked against and the difference, with citations and the line, note or step. |
| findings[].why | One or two sentences: what goes wrong on the shop floor, in the field or at the review if the change is released as it stands. |
| findings[].action | One sentence: who does what before release (the design owner corrects, quality confirms, the decider decides). |
| owner_questions[] | The scripts propose one question for each finding the files do not settle. Keep each question (shorten it if you must) and write "why" in one sentence: what the answer settles. Drop a question only when another one already covers it. |
| review_questions[] | Three to seven questions the decider is likely to ask at the review, each with a suggested answer from the evidence and its sources. Cover the Critical findings, the comments closed without the fix, the history, the cost and the dates. |
| decision | Three to five sentences for the decider: the options (defer to a later review, or approve with conditions with release blocked until every condition is met, and reject), what each means for the dates, and the conditions. Never choose for the decider. |
| drafts[].body | D1 to the design owner: the questions, numbered, with the date of the review. D2 to the decider: the result, the Critical findings and the options. D3 (when present) to the test lead: what the test must cover. Each a few short paragraphs, signed with the user's first name. |
| manager_note | Four or five sentences in the user's voice for their manager: what Cowork did, the result with the key numbers, that everything stayed in the Microsoft 365 tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |
| next_steps | Two or three steps to make the check routine. The last one usually asks the Copilot administrator for capacity. |

## Example (one finding, from a different change)

```json
{
  "id": "F3",
  "title": "The gearbox cover bolts have three different torques",
  "what": "Note 5 of assembly drawing DWG-G200-000 rev K gives M10 bolts at 49 N·m [S4], step 3 of work instruction WI-G200-02 rev 6 gives 55 N·m [S7], and the torque table of standard CS-105 gives 70 N·m for M10 class 10.9 [S3]. Comment C-06 asked for the note to be updated and was closed as \"Updated on rev K\", but note 5 still shows 49 N·m [S5].",
  "why": "Assembly works to the work instruction, so the line would tighten every cover to a torque that matches neither the drawing nor the standard, and the joint could loosen in service.",
  "action": "The design owner and the production engineer set one torque from the table on the drawing and the work instruction before release."
}
```

Then run `python3 working/ecc-skill/ecc.py check --work working/ecc-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/ecc.py, scripts/ecc_analyse.py, scripts/ecc_build.py, scripts/ecc_common.py, scripts/ecc_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. BOM line 150 adds bolt CM-FS-1030, obsolete since ECN-2026-0066 and replaced by CM-FS-1035, which the assembly drawing lists. Comment C-08 was closed as "BOM and assembly drawing updated" (Fail, Critical)
2. No test or calculation covers the rev B bracket: the fatigue test report is due on Friday 27 November 2026, 10 days after the review, and both calculation CN-2417-01 and test plan TP-2417 use rev A (Gap, Critical)
3. Three torques for the bracket bolts: M8 at 25 N·m on note 7 of DWG-P500-000 rev G (comment C-04 closed as updated), 49 N·m in WI-P500-07 rev 4 and 70 N·m in the torque table for M10 class 10.9 (Conflict, Major)
4. The P-500L loses its cast bracket and M8 bolts and gains nothing: the family BOM looks balanced (2 lines out, 2 in), but the P-500L falls from 18 to 16 lines (Gap, Major)
5. The base plate keeps M8 tapped holes (note 6 of the assembly drawing) for the new M10 bolts and is not in the change (Gap, Major)
6. BOM line 130 points to bracket drawing DWG-P500-215 rev A, while the register and the package hold rev B. The rev A PDF in the folder is set aside as superseded (Fail, Major)
7. The same change was reversed on the P-400 (ECN-2025-0298, reversed by ECN-2025-0388 after cracks at the bolt holes on variable speed drives), while the request says no similar change was found and the test runs on a fixed 50 Hz supply (Unsupported, Major)
8. The request leaves out the P-500L, 7 affected documents and the supplier Proseware, and no notice to Proseware is recorded although the supply agreement asks for 90 days (Gap, Major)
9. The saving is US$2.51 a pump rather than US$4.42: the released class 10.9 bolt costs US$0.81 rather than US$0.62, and the US$1.15 zinc-nickel coating is not in the quotation. The tooling pays back in 3.3 years rather than 1.9 (Partly supported, Major)
10. The test report and the Fabrikam process audit (Thursday 3 December 2026) come after the review, and quotation Q-26-0871 expires on Friday 27 November 2026, before the release on Monday 7 December 2026 (At risk, Major)
11. The head of engineering chooses at the review to defer the change or to approve it with 10 conditions for release (Needs decision)
12. A Teams message names an injured technician. The pack cites complaint Q-2025-031 and the failure mode only (Pass (privacy check))
13. Clean passes: named coatings on the steel parts, 11 mm clearance holes for the M10 bolts (comment C-02 verified), every BOM line complete, and the quotation's pounds and inches converted (Pass)

## What it gives back

- Change check with findings and sources: Every finding with the file, line, note or step behind it, the decision for the head of engineering and an approval block. Document.
- Impact list (parts, documents, suppliers): Opens on a one-page summary of what the change touches and every point checked, with status colours. Workbook.
- Questions for the design owner: The questions the files do not settle, with why each matters, ready to go through with Cowork and as a draft message that is never sent. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
