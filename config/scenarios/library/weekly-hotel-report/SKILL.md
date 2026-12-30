---
name: weekly-hotel-report
description: |
  Prepares the weekly property performance review for a hotel general manager. Reads the rooms and P&L export, the
  supplies and utilities spend, guest feedback and incidents and last week's approved review, recomputes occupancy,
  average daily rate and revenue per available room, compares every supplies and utilities line per occupied room at
  constant activity, checks last week's actions and drafts the review with a source for every figure and actions for
  heads of department. Delivers an Excel workbook that opens on a visual summary, a Word review in the template's
  section order and a one-page web summary. Use when asked to
  "help me with my weekly property performance review", "prepare the hotel manager weekly report",
  "compare this week with the prior week", "reconcile occupancy, ADR and RevPAR",
  "show cost per occupied room at constant activity" or "list the actions for heads of department".
  Do NOT use for month-end accounts, budgets or forecasts, setting room rates, or decisions on staffing and
  purchasing.
metadata:
  category: operations
  icon: Building
  version: "1.0.0"
---

# Weekly property review

## Overview

This skill helps a hotel general manager prepare the weekly property performance review. Cowork reads every source,
reconciles and checks the figures, drafts the review with sources and lists the open questions. The general manager
stays in charge: they choose the information, heads of department agree their actions, and the general manager
approves the review before anyone else sees it. Anything above the general manager's spending authority goes to the
area managing director. Scripts in `scripts/` do every calculation and build every file, so no figure is typed by
hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one
sentence at each step, and keep messages short.

## When to use

- The week has ended, the night audit has closed and the weekly extracts are in the folder.
- The general manager wants to know whether supplies and utilities moved with occupancy or beyond it.
- Occupancy, average daily rate or revenue per available room differ between two reports.
- Last week's actions need chasing before the heads of department meeting.
- Someone wants to try the scenario with the Contoso Harbour Hotel sample files.

## When NOT to use

- Month-end accounts, budgets or forecasts. This skill reviews one week against the week before.
- Setting room rates, approving purchases or changing staffing. The review lists decisions, people take them.
- Several hotels in one run. Run the review once for each hotel.

## Quick start

```
User: "Help me with my weekly property performance review"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/whr-inputs/
3. Reads every source          whr.py load
4. Reconciles and checks       whr.py analyse
5. Drafts with sources         read evidence.md, write narrative.json, whr.py check --stage findings
6. Lists open questions        add actions, questions and drafts, whr.py check, whr.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/weekly-hotel-report; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/weekly-hotel-report 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name weekly-hotel-report 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/whr-skill/`. The references are in `$D/references/`.
2. Check that `whr.py`, `whr_load.py`, `whr_analyse.py`, `whr_build.py`, `whr_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   source", "Reconciles and checks", "Drafts with sources", "Lists open questions". Move each to in progress and
   completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Harbour Hotel, week 46 of 2026 (9 to 15 November). Your own
     files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this week's rooms and P&L export, the supplies and utilities spend, guest
     feedback and incidents, and last week's review, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/whr-inputs/

- Sample files: run `python3 working/whr-skill/whr.py sample --out working/whr-inputs`. Tell the user these are 12
  made-up sources that stand in for what a general manager uses each Monday (the property management system, the
  accounting and purchasing systems, the guest feedback platform and incident log, the energy management system, the
  contract register, last week's review, the group standard, Outlook and Teams), plus a guide that answers anything
  you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/whr-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every source (task "Reads every source")

1. Run `python3 working/whr-skill/whr.py load --in working/whr-inputs --work working/whr-run`.
2. Tell the user in three to five short lines what you found: the hotel, the week and the week it is compared with,
   which file plays which part, where the definitions and the rule come from, and anything set aside and why (an
   earlier extract that stops before the week ends, a draft review, the guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Week unclear (no complete week in the daily rows): ask, then re-run load with `--week <n> --year <yyyy>`.
   - No approved review and no standard: offer the built-in rule (more than 5% in a week or three weeks in a row,
     US$5,000 authority) or their own values, then re-run load with `--pct-week`, `--run-weeks` and `--authority`.
   - The run date, only if the extracts carry no extraction date and the user is not reviewing last week: re-run
     load with `--as-of YYYY-MM-DD`.
   If load ends with exit code 2, the rooms extract or the spend extract is missing: say which one and stop.

## Step 4: Reconcile and check (task "Reconciles and checks")

1. Run `python3 working/whr-skill/whr.py analyse --work working/whr-run`.
2. Tell the user in one or two lines what the checks found, for example: "Occupancy was 80.9% on paid rooms.
   Supplies and utilities cost US$2,134 above constant activity, and two lines broke the rule. 9 of 13 checks passed:
   the room counts disagree, chilled water readings are missing and two of last week's actions are overdue."

## Step 5: Draft with sources (task "Drafts with sources")

1. Read `working/whr-run/evidence.md` in full.
2. Write `working/whr-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-review.md`. In this step fill the headline, the summary, every finding and the five
   sections. In short:
   - Every number comes from evidence.md or a Python calculation, never mental arithmetic.
   - Every point cites its sources (S1, S2 and so on) and names the sheet and row, paragraph or message behind it.
   - Apply the rule line by line. Say when the total is within the rule but a line is not.
   - Test each reason a head of department gives against the meters, invoices and night audit. If the files do not
     support it, mark the finding Unsupported and say what the files do show, without inventing a cause.
   - Where two sources disagree, show both, say which one the review uses under the definitions and who must
     correct the other.
   - Never repeat a room number, telephone number, email address or a staff member's health detail.
3. Run `python3 working/whr-skill/whr.py check --work working/whr-run --stage findings` and fix everything it lists.

## Step 6: List open questions and save (task "Lists open questions")

1. Add to narrative.json, following the writing guide:
   - the status today of each of last week's actions, with one sentence on what happened,
   - the wording of each new action (owner and due date are set by the script),
   - five to eight questions the general manager or the area managing director is likely to ask, with suggested
     answers and sources,
   - one draft message for each head of department with open findings or actions, asking for what the files do not
     settle by the due date. They are drafts and are never sent.
2. Run `python3 working/whr-skill/whr.py check --work working/whr-run` and fix everything it lists.
3. Run:
   `python3 working/whr-skill/whr.py build --work working/whr-run --out working/whr-out --preparer "<user name and role>" --reviewer "<approver, if not the user>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Hotel general manager"). Leave
   the reviewer empty when the user approves the review themselves.
4. Publish the three files in working/whr-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension, so an earlier version is never overwritten.
   Confirm each copy succeeded.
5. Show the result card: pass `working/whr-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, what needs a decision and who decides,
   which file to open first (the workbook opens on its Summary sheet), and that the web page is the one to share
   with a manager. Offer one next step: putting the drafts in the user's Outlook drafts folder (only when they work
   on their own data, and never sent), or drafting the review email to the area managing director, which stays
   unsent until the user approves the review.

## Output

- **Weekly review workbook (Excel).** Opens on a Summary sheet: key figures, the story of the week, a bridge from
  last week's cost to this week's (more rooms sold, then each line), the cost exceptions at constant activity with
  their status, the checks, how to read the workbook and links to every sheet. Then Cost exceptions, Findings, Cost
  by week, Weekly measures, Rooms by night, Invoice line bridge, Guest feedback, Comments, Incidents, Energy and
  meters, Actions for heads of department, Checks, Questions and open items, Drafts (not sent) and Sources. Sheets
  appear only when their source was supplied. Calculated cells keep their formulas.
- **Weekly property review (Word).** Key figures and the result in brief, the cost bridge and the findings at a
  glance, then the template's sections in its order (rooms, cost per occupied room, guest feedback themes, review
  questions and actions for heads of department, unavailable measures), findings in detail with evidence, questions
  to expect, drafts (not sent), how the review was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the cost bridge,
  what Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  general manager can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, post in Teams, approve a purchase, accept a price, change a booking, a rate or an
  order, or change a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Use the latest complete extract of each kind and the latest approved review. Set aside earlier extracts, drafts
  and duplicates, and say why.
- Never estimate a missing measure. List it under unavailable measures and name who can supply it.
- Never invent a number, a cause or a source. Mark a reason the files do not support as Unsupported and name who can
  confirm it.
- Keep guests anonymous: no names, room numbers or contact details. Report a staff absence only as an absence. Keep
  pay at department level.
- The review is a draft until the general manager approves it, and new actions stay proposed until the heads of
  department agree them. Decisions above the general manager's authority belong to the area managing director.
  Nobody receives the review before approval. Say so.
- Numbers come from the scripts. Do not copy figures from last week's review.

## Example

**Request:** "Help me with my weekly property performance review" with the sample files.

**Result** (check values for the sample, never copy them into a review): week 46 occupancy is 80.9% on 1,246 paid
rooms, up 2.9 points, and revenue per available room is US$152.44, up 5.7%. Supplies and utilities cost US$66,270,
US$53.19 per occupied room (+3.3%, within the 5% rule), so the total hides two exceptions: laundry rose 11.8% per
occupied room and electricity rose for a third week. The cost is US$2,134 above constant activity, of which laundry
is US$1,760 (same-day service US$930, a 4% price rise US$597, rewash US$248) and electricity US$557. The weekly
history counts 1,262 rooms because it includes 12 complimentary and 4 house-use rooms. The chief engineer's weather
explanation is unsupported: gas fell per occupied room and the chiller has run 24 hours a day since 29 October.
Laundry's agreement expired on 31 October and the new price came with 7 days of notice against 30. Chilled water
readings are missing for a third week, two of last week's actions are overdue and the check-in action is at risk. A
US$6,800 linen purchase needs the area managing director. The supplies extract of Friday 13 November is set aside.
