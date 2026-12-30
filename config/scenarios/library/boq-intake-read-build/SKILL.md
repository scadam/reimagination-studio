---
name: boq-intake-read-build
description: |
  Gets a client's bill of quantities ready for pricing for a quantity surveyor. Reads every revision of the bill, its
  addenda and the drawings and sets aside what is superseded, traces each addendum change, client answer and review
  comment to the bill item it affects, checks the arithmetic, the specification, the drawings and the pricing policy,
  and builds the structured bill with a separate pricing overlay from approved past tenders. Delivers an Excel workbook
  that opens on a visual summary with the structured bill, the defects list and the rate overlay, a Word report with
  the defects and the client queries (drafted, never sent), and a one-page web summary. Use when asked to
  "help me get bills of quantities ready for pricing", "prepare this BoQ for pricing review", "check this bill of
  quantities against the addenda and drawings", "list the arithmetic and source defects in this bill", "draft the
  tender queries for this bill" or "build a pricing overlay from our approved rates". Do NOT use for setting margin,
  risk allowances or the tender price, submitting a tender or sending queries to a client, taking off quantities from
  drawings, or checking an engineering change or P&IDs.
metadata:
  category: engineering
  icon: Ruler
  version: "1.0.0"
---

# Bills of quantities intake and pricing readiness

## Overview

This skill helps a quantity surveyor get a client's bill of quantities ready for pricing before the pricing freeze.
Cowork reads every revision, traces each comment, checks the standards and reports the findings, each with the file
and the row, page or clause behind it. The user stays in charge: they choose the information, the estimators set the
rates that are missing, and the commercial manager decides the open items and approves release of the priced bill.
Scripts in `scripts/` do every comparison, check and calculation and build every file, so no quantity, rate or total
is typed by hand. The client's bill is never changed: rates sit in a separate overlay. This may be the user's first
time with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep
messages short.

## When to use

- A client has issued a bill of quantities, or a new revision or addendum, and it has to be made ready for pricing.
- The tender query deadline or the pricing freeze is close and the commercial manager wants the defects and the
  questions for the client.
- An estimator wants the rate evidence for each item, with the source tender, the date and any index step.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Setting margin, risk allowances, preliminaries strategy or the tender price. Those are commercial decisions.
- Submitting a tender, or sending queries to a client. Cowork drafts them and the user sends them.
- Taking off quantities from drawings or re-measuring the work.
- Checking an engineering change, a design review or P&IDs.

## Quick start

```
User: "Help me get bills of quantities ready for pricing"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/boq-inputs/
3. Reads every revision     boq.py load, then boq.py analyse
4. Traces each comment      read the comment trace
5. Checks the standards     read evidence.md, write narrative.json, boq.py check
6. Reports findings         boq.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/boq-intake-read-build; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/boq-intake-read-build 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name boq-intake-read-build 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/boq-skill/`. The references are in `$D/references/`.
2. Check that `boq.py`, `boq_load.py`, `boq_pdf.py`, `boq_analyse.py`, `boq_check.py`, `boq_build.py`,
   `boq_common.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the checks.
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
   - "Use the sample files": made-up data for Contoso Construction, a distribution centre tender in autumn 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the latest bill revision and its addenda, the specification, the
     drawings, the tender query log and your rate library, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/boq-inputs/

- Sample files: run `python3 working/boq-skill/boq.py sample --out working/boq-inputs`. Tell the user these are 13
  made-up sources that stand in for what a quantity surveyor reads when a tender bill arrives (the bill as Excel and
  PDF, the superseded revision, the addendum letters, the tender query log and a re-issued drawing from the tender
  portal, the specification, the estimating rate library, the bid review log, Outlook and Teams), plus a guide that
  answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/boq-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose. The three files on the scenario page (the bill, the specification extract and the rate library) are
  enough for a first check: the checks that need a PDF bill, an earlier revision, the query log, the review log or
  drawings show as Not checked with the reason.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads every revision (task "Reads every revision")

1. Run `python3 working/boq-skill/boq.py load --in working/boq-inputs --work working/boq-run`.
2. Tell the user in three to five short lines what you found: the project, the client and the revision to price,
   which file plays which part, the query deadline and the pricing freeze, anything set aside and why (a superseded
   revision, a guide file), and which checks cannot run because a source is missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Several tenders or two bills claiming to be the latest: ask which, then re-run load with `--revision <letter>`.
   - No pricing freeze in the files: ask for it, then re-run load with `--freeze YYYY-MM-DD` (and
     `--queries-close YYYY-MM-DD` if the query deadline is also missing).
   - Who approves release, only if no file names it: ask, then re-run load with `--decider "<role>"`.
   - No contractor name in the files: ask, then re-run load with `--company "<name>"`.
   Load dates the check today, or the date of the newest source when today is outside the tender window, and says
   so. Use `--as-of YYYY-MM-DD` only if the user asks for another date. If load ends with exit code 2 (no bill
   found), stop, say what is needed and wait for the user.
4. Run `python3 working/boq-skill/boq.py analyse --work working/boq-run`.
5. Tell the user in one or two lines what the revision check found, for example: "Revision C is the bill to price
   and its PDF matches the Excel copy on all 43 rows. Revision B was set aside, and items 7.1 and 7.2 changed between
   them without an addendum."

## Step 4: Traces each comment (task "Traces each comment")

The analysis traced every addendum change, every answer in the tender query log and every review comment to the
items they affect, and checked that each shows in the bill. A review comment counts as closed only when its fix shows
in the bill, never because a log says so. Read the comment trace in `working/boq-run/evidence.md` and tell the user in
one or two lines, for example: "26 comments traced, 6 with a problem. Item 6.2 still shows 22 dock shelters, and
review comment RC-05 was closed without the fix."

## Step 5: Checks the standards (task "Checks the standards")

1. Read `working/boq-run/evidence.md` in full: the bill and the people, the key dates, every finding with its facts
   and locations, the facts for each question to the client, the comment trace, the checks and the messages.
2. Write `working/boq-run/narrative.json` from `narrative_template.json`, following `references/writing-guide.md`.
   In short:
   - Every number, item, clause, drawing, revision, date and amount comes from evidence.md, never from mental
     arithmetic.
   - Every finding cites its sources (S1, S2 and so on) and names the item, page, clause, drawing or comment behind
     it. Keep the scripts' titles, statuses and owners.
   - Write each question for the client as it would be sent: one clear question that names the item and quotes only
     the client's own documents. Never put Contoso rates, rate references, tender numbers, the overlay or the review
     log in a question or in the client draft.
   - Write three to seven questions the commercial manager is likely to ask, with answers and sources.
   - Draft the messages as drafts only. Use a personal message only for who is away and when, never the reason.
3. Run `python3 working/boq-skill/boq.py check --work working/boq-run` and fix everything it lists.
   `references/boq-check-rules.md` explains each check, the evidence classes and the statuses if the user asks.

## Step 6: Reports findings and saves (task "Reports findings")

1. Run:
   `python3 working/boq-skill/boq.py build --work working/boq-run --out working/boq-out --preparer "<user name and role>" --reviewer "<commercial manager's name, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user: their name and job title from their profile, else "Quantity surveyor", for
   example "Daisy Phillips, Quantity surveyor". The reviewer is the commercial manager named in the files or the
   user's answer, else leave it empty.
2. Publish the three files in working/boq-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/boq-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: whether the bill is ready to price, the defects that change the
   price, the questions for the client and their deadline, the decision for the commercial manager, which file to
   open first (the workbook opens on its Summary sheet) and that the web page is the one to share with a manager.
   Offer one next step: going through the client queries together, putting the drafts into Outlook drafts (as
   drafts only, never sent, and only when the user worked on their own files), or running the check again when the
   client answers or issues another addendum.

## Output

- **Structured bill and defects workbook (Excel).** Opens on a Summary sheet: key figures, the story, the bill value
  by page and readiness in one chart, the defects for review with status colours, the checks and how to read the
  workbook. Then Defects list (every arithmetic and source defect with its effect on the price and the action),
  Findings, Structured bill (the client's layout unchanged, with each item's readiness, Excel row and PDF page),
  Pricing overlay (rate, evidence, source tender, index step and a live amount), Page totals, Revisions, Comment
  trace, Rate evidence, Client queries, Key dates, Drawings, Checks, Questions and open items, Drafts (not sent) and
  Sources.
- **Defects and client queries (Word).** Key figures, the result in brief, the findings at a glance, the revisions
  read, the comment trace, the arithmetic, the specification and the drawings, the rate evidence, the questions for
  the client, the key dates, the findings in detail, questions to expect, open items, drafts, how the check was
  done, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the user
  can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change the bill, the specification, a drawing, the rate library, a log or any source file, and
  never close or reopen a comment or answer a query in a system.
- Never send, post, submit or upload queries or messages. They are drafts until the user sends them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never price from a superseded revision, and say which file was set aside. Never alter the client's descriptions,
  quantities or units: rates live in the overlay.
- Never use a rate from a past tender that is not approved for reuse, and never use an old rate without its index
  step. Never set margin, risk or the tender price.
- Never invent a quantity, a rate, a date or a reason. Mark what is not supported and name who can confirm it.
- Keep Contoso rates, rate references, internal tender numbers and the bid team's comments out of anything meant for
  the client. Keep personal details out of the pack: a reason for an absence is never repeated.
- The pack is a draft. The commercial manager approves release of the priced bill. Say so.

## Example

**Request:** "Help me get bills of quantities ready for pricing" with the sample files.

**Result** (check values for the sample, never copy them into a pack): revision C of the Riverside Distribution
Centre bill is not ready to price as issued. 14 files read, 12 used, revision B and the guide set aside, and the PDF
matches the Excel copy on all 43 rows. 32 of 43 items are ready, 6 need the client or a decision and 5 need an estimator
rate. Page 5 prints US$1,442,225 but its items add to US$1,452,125, because the page total missed the two dock doors
of Addendum 2, so the summary is US$9,900 short. Item 6.2 still shows 22 dock shelters where Addendum 2 requires 24,
and review comment RC-05 was closed without the fix. Item 4.1 is 640 t where drawing S-201 revision D of Wednesday
18 November 2026 schedules 668 t, worth US$96,600 at the client's estimate. Item 3.5 still describes C32/40 where
Addendum 1 amended clause 3.5 to C35/45. Items 7.1 and 7.2 changed by 500 m2 each way with no addendum. Item 6.4,
US$598,000 with no specification, needs the commercial manager's decision. Item 5.5 has no approved rate because
RL-044 comes from CT-2308. The overlay prices 34 items for US$8,592,578 plus US$500,000 of fixed sums. 26 comments
traced, 6 with a problem, 20 checks with 10 failed, 13 defects, and 6 queries to send before Friday 27 November 2026.
