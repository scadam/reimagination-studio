# Packaged skill: weekly-hotel-report

Scenario page: "Help me with my weekly property performance review" (Retail, consumer and hospitality; Hotel general manager).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for the weekly property review

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a hotel uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Rooms extract by night and the weekly history: rooms available, rooms sold, room revenue, with the reported occupancy, average daily rate and revenue per available room | "rooms and P&L", "daily statistics", "manager's report", "weekly statistics", "flash" | Weekly reports folder in SharePoint or Teams Files, exported from the property management system | Required |
| 2 | Supplies and utilities spend by category and week, ideally with the invoice and accrual lines | "supplies and utilities", "spend by week", "cost report", "AP lines", "utility accruals" | Weekly reports folder, exported from the purchasing or accounting system | Required |
| 3 | Weekly P&L flash | "weekly P&L", "flash P&L", "GOP" | Weekly reports folder, from the accounting system | Required by most templates |
| 4 | Guest feedback with themes and ratings, and the incident log | "guest feedback", "survey", "reviews", "incident log", "duty manager log" | Exported from the feedback platform and the duty manager's log | Required |
| 5 | Last week's approved review: figures, themes, actions, template, definitions and the checklist of required sources | "weekly review week <n>", "property review" | Weekly reports folder | Required (else the built-in definitions are used and stated) |
| 6 | Night audit statistics: paid, complimentary and house-use rooms | "night audit", "manager's flash", "daily revenue report" | Property management system reports | Advised, explains a room count difference |
| 7 | Meter readings, meter status, plant schedule changes and tariffs | "energy report", "meter readings", "BMS export", "utility tariff" | Engineering site, exported from the building energy management system | Advised, tests the reasons for utility costs |
| 8 | Supplier agreements: dates, status, notice for price changes | "contract register", "supplier agreements" | Purchasing site or the procurement system | Optional |
| 9 | The group's reporting standard: definitions, thresholds, owners of feedback themes, spending authority, privacy | "reporting standard", "weekly review standard", "operating standard" | Group policy library | Optional (last week's review usually holds the core) |
| 10 | Heads of department replies to the request for updates, and supplier notices | Replies to "week <n> review", price notices | Outlook | Advised |
| 11 | Heads of department channel | Messages about the week: faults, staffing, deliveries | Teams | Advised |

## How to search

1. Fix the window first: the review week (Monday to Sunday) and the week before it, then up to today.
2. Files: use the Microsoft 365 search tool with the week in the query, for example "rooms and P&L week 46",
   "supplies and utilities week 46", "guest feedback week 46", "weekly review week 45", "night audit week 46",
   "meter readings week 46", "reporting standard weekly review". Prefer the newest complete extract of each kind in
   the weekly reports folder. When two extracts of the same data exist, keep both: the scripts use the one that
   covers the whole week and say why the other was set aside.
3. Mail: find the request for weekly updates and its replies, sent after the week ended (search words: the week
   number, "weekly review", "updates", the action IDs such as A-45-1), and any supplier price notices from the last
   six weeks. Read each message in full.
4. Teams: read the heads of department channel for the review week. Keep only messages about the hotel's operations.
5. Download each file into working/whr-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Write one text file for mail and one for Teams messages in working/whr-inputs/. An .eml file saved from Outlook
also works as it is.

department-replies.txt, one block per message, a blank line between blocks:

```
From: Nestor Wilke <nestor.wilke@contoso.com>
Sent: Monday, 16 November 2026 07:48
To: Isaac Fielder
Subject: RE: Week 46 review: your updates by 08:30 on Monday
<the message body, as written>
```

heads-of-department-channel.txt, one line per message:

```
[Mon 9 Nov 2026 07:52] Adele Vance (Front office manager): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the review quotes it. The scripts mask room numbers,
telephone numbers, email addresses and health details before anything reaches the outputs.

## If something is missing

- Rooms extract or spend extract: stop and ask for it. There is nothing to review without them.
- Last week's review: say so. The scripts use the built-in definitions and rule (more than 5% in a week or three
  weeks in a row) and show "Rules from built-in defaults" so the user can correct them.
- A measure on the checklist (for example chilled water readings): the scripts list it under unavailable measures
  and never estimate it.
- Mail and Teams: the review still runs. Reasons for cost movements then stay as questions for the heads of
  department.
````

## references/review-rules.md

````markdown
# Rules the scripts apply in the weekly property review

These are the defaults. The scripts take the definitions, the rule and the checklist from last week's approved
review and from the group's reporting standard when the files hold them, and say where each rule came from.

## Definitions

- Rooms available: rooms that could be sold each night, including rooms out of order.
- Rooms sold: paid room nights. Complimentary and house-use rooms are not rooms sold. When the daily rows and the
  weekly history disagree, the review uses the daily rows and shows both counts.
- Occupancy is rooms sold divided by rooms available. Average daily rate is room revenue divided by rooms sold.
  Revenue per available room is room revenue divided by rooms available.
- Cost per occupied room: the category cost divided by rooms sold, for each supplies and utilities line.
- Cost at constant activity: last week's cost per occupied room multiplied by this week's rooms sold. The amount
  above it is the part of the cost that the extra rooms do not explain.

## The rule for cost lines

- Exception: the line's cost per occupied room rose more than 5% in a week, or rose three weeks in a row.
- A rise counts when the line is more than 0.5% above the week before, so rounding does not count as a rise.
- Watch: the line rose this week within the rule, or rose two weeks in a row.
- Steady: flat or down. Missing: a measure on the checklist has no data. It is never estimated.
- The rule is applied to each line, not only to the total, because a total within the rule can hide a line that
  broke it.

## What the scripts check

1. Every source on the checklist in last week's review is present, including measures such as chilled water
   readings.
2. When two extracts hold the same data, the one that covers the whole week and was taken last is used.
3. Every extract covers the whole week and was taken after the week ended.
4. Rooms sold agree between the daily rows and the weekly history. A difference with the same revenue is rooms with
   no revenue, and the night audit shows whether they are complimentary or house-use rooms.
5. Room revenue agrees across the daily rows, the weekly history and the P&L.
6. Reported occupancy, average daily rate and revenue per available room recompute from their own parts.
7. Spend categories add up to the weekly totals, and the P&L supplies and utilities line agrees with them.
8. Invoice and accrual lines add up to each category, so the rise can be split into price, volume per room and new
   charges.
9. Utility spend equals metered use at the contract tariffs, so a rise in use is told apart from a rise in price.
10. Last week's figures in the approved review agree with this week's extracts.
11. Guest comments hold no names, room numbers or contact details, and staff messages no health details.
12. Last week's actions are closed or on track. An action past its due date is overdue until it is closed.

## Owners

- Cost lines: laundry, guest supplies and cleaning chemicals belong to housekeeping (the executive housekeeper),
  electricity, gas, water and chilled water to engineering (the chief engineer).
- Feedback themes: the owner table in the reporting standard. Without one, last week's actions, then a role by
  theme (check-in to the front office manager, cleanliness to the executive housekeeper, breakfast to the food and
  beverage manager, Wi-Fi to the IT manager, heating to the chief engineer), marked "Owner proposed" for the general
  manager to confirm.
- A purchase above the general manager's authority (US$5,000 by default) goes to the area managing director. A
  supplier's price change on an expired agreement goes to area procurement before it is accepted.
- New actions are due on the Friday before the next review and stay "Proposed" until the heads of department agree
  them.
````

## references/writing-the-review.md

````markdown
# Writing narrative.json for the weekly property review

Start from working/whr-run/narrative_template.json and save the result as working/whr-run/narrative.json. Read
evidence.md in full first. It holds every figure, the two room counts, the cost per occupied room for six weeks, the
invoice-line bridge for each line that broke the rule, the meters and tariffs, the supplier agreements, the guest
feedback themes with their owners, last week's actions, every relevant message and the findings to write, in order.

## Rules

- Take every number from evidence.md. When you need a new figure (a sum, a share, a difference), compute it with
  Python and check that it is in evidence.md, because the check rejects numbers that are not. Never do arithmetic
  in your head. A short Python script that reads analysis.json, holds your wording and writes narrative.json is the
  quickest way.
- Cite the sources as [S1] or [S2, S9] after the fact they support, and name the sheet and row, the paragraph or the
  message ("Megan Bowen's reply of Monday 16 November [S9]"). Put no [S] tags inside drafts.
- Never invent a cause. When a head of department gives a reason, test it against the files. If the meters, the
  invoices or the night audit do not support it, say so plainly and mark the finding Unsupported. Describe what the
  files do show without turning it into a cause, and name who must confirm it.
- Say where two sources disagree, show both figures, say which one the review uses and why (the definitions in the
  template or the standard), and name who must correct the other one.
- A total can hide a line. Apply the rule line by line, and say so when the total is within the rule but a line is
  not.
- Cost at constant activity is last week's cost per occupied room times this week's rooms sold. Use the phrase "above
  constant activity" for the amount the extra rooms do not explain.
- Privacy: never repeat a guest name, room number, telephone number or email address, even when a comment holds one.
  Report a staff absence only as an absence, with no health reason. Pay stays at department level.
- Never say that anything was sent, approved, agreed or changed. Actions are proposed until the heads of department
  agree them, and the review is a draft until the general manager approves it.
- Plain formal British English: full sentences, no contractions, no semicolons, no Markdown, no slogans. No
  adjective such as "significant" without a number. Money as US$1,760 or US$13.40 per occupied room. Dates as
  "Friday 20 November 2026". Use the line and theme names exactly as the files do.

## Statuses

| Item | Status | Use it when |
|---|---|---|
| Cost finding | Exception | The line broke the rule and the files do not explain why. |
| Cost finding | Needs decision | The files explain the rise and someone must decide something (a purchase above the general manager's authority, accepting a price). |
| Cost finding | Unsupported | A reason was given but the files do not support it, or contradict it. |
| Cost finding | Partly supported | The files explain part of the rise and not the rest. |
| Cost finding | Explained | The files explain the rise and nothing needs deciding. |
| Room counts | Conflict | Two room counts disagree. Keep it, even when the night audit explains the difference. |
| Agreement | Needs decision | A price changed on an agreement that has expired or broke its notice period. |
| Missing measure | Gap | A measure on the checklist was not supplied. Never estimate it. |
| Top feedback theme | Open, At risk or On track | At risk when a reply gives a date later than the action's due date. |
| Rising theme | Open or Owner proposed | Owner proposed when no standard or action names the owner. |
| Last week's action | Overdue, Open, At risk, On track or Closed | Overdue when past its due date and still open, even if a late reply came in. Closed only when the files show it was done. |

## Fields

| Field | Content |
|---|---|
| headline | One sentence: the cost above constant activity and the lines behind it, with occupancy. At most 300 characters. |
| summary | Two to four short sentences with citations: rooms and revenue, the cost story, what needs a decision, the feedback story. |
| findings.F#.title | A plain title that states the point, at most 90 characters ("Laundry rose 11.8% per occupied room in one week"). |
| findings.F#.status | One of the allowed statuses (see above). |
| findings.F#.what | What the files show, with figures and citations. Two to four sentences. |
| findings.F#.why | Why it matters to the hotel: money, guests, the area report or the rules. One or two sentences. |
| findings.F#.action | What should happen next and who does it, by when. One or two sentences. |
| sections.rooms | Heading starting "Rooms: " and the point. One or two paragraphs. A callout when the room counts disagree. |
| sections.costs | Heading starting "Cost per occupied room: " and the point. One or two paragraphs on the bridge from last week's cost, and bullets for each line that broke the rule. A callout when the total hides a line. |
| sections.feedback | Heading starting "Guest feedback themes: " and the point. One or two paragraphs: the top theme, what rose, links to incidents, owners. |
| sections.actions | One short paragraph that introduces the actions table: how many carried, how many overdue, how many new, the due date. |
| sections.unavailable | Heading starting "Unavailable measures". Say what is missing, for how long, why, and that it is not estimated. |
| actions.<last week's id>.status and note | The status today and one sentence on what happened (a reply, a later date). |
| actions.<new id>.text | The action in one sentence, starting with a verb, at most 160 characters. The owner and due date are set. |
| questions | Five to eight questions the general manager or the area managing director is likely to ask, each with a suggested answer and citations. Cover the cost above constant activity, each exception, the room count, the missing measure, the top theme and any decision above authority. |
| drafts | At least three messages, one for each head of department with open findings or actions. to, cc, subject, purpose and body. Polite, specific, with the figures and the date you need an answer by, signed with the general manager's first name. They stay drafts. |
| manager_note | Four or five sentences in the user's voice for their own manager: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a request for Cowork capacity. Never put a money value on time saved. |
| closing | Optional. The message under the result card, at most 120 words. |

## Example (from a different hotel)

```json
"F1": {
  "title": "Laundry rose 9.4% per occupied room in one week",
  "status": "Needs decision",
  "what": "Laundry cost US$12.65 per occupied room against US$11.56 a week earlier, US$1,240 above constant activity [S2]. The invoice lines show US$760 of express service on two days and a 3% price rise worth US$480 [S2, S8]. Linen per occupied room was flat.",
  "why": "Express service continues until linen stock is back to standard, so the cost recurs every week.",
  "action": "Lynne Robbins, Executive housekeeper, to confirm the linen stock plan by Friday 4 December 2026. The purchase of US$7,200 needs the area managing director's approval."
}
```

A draft body: "Hello Lynne,\n\nLaundry cost US$12.65 per occupied room in week 48, up from US$11.56. Express service on
two days added US$760.\n\nCould you send me the linen stock count and the date the new stock arrives by Friday 4
December 2026, so that I can ask the area managing director to approve the purchase?\n\nThank you,\nIsaac"
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/whr.py, scripts/whr_analyse.py, scripts/whr_build.py, scripts/whr_common.py, scripts/whr_load.py

## What a good run on its sample files finds

1. The supplies and utilities extract of Friday 13 November stops before the week ends and is set aside. Monday's extract is used (Set aside (check C2))
2. The weekly history shows 1,262 rooms sold (81.9% occupancy, average daily rate US$186.01) against 1,246 paid rooms in the daily rows (80.9%, US$188.40), with the same room revenue. The night audit shows 12 complimentary and 4 house-use rooms, which the definitions exclude (Conflict (check C4 Fail))
3. Supplies and utilities per occupied room rose 3.3%, within the 5% rule as a total, while laundry and electricity broke the rule line by line (Found (two Exception lines))
4. Laundry rose from US$11.99 to US$13.40 per occupied room (+11.8%), US$1,760 above constant activity: same-day service US$930, the 4% price rise US$597 and a rewash US$248, with linen per room flat. Two pars of king sheets at US$6,800 are above the general manager's US$5,000 authority (Needs decision)
5. Fabrikam's laundry agreement LSA-2024-07 expired on 31 October 2026, and the new price came with 7 days of notice against the 30 the agreement required (Needs decision)
6. Electricity rose for a third week (US$17.80 in week 43 to US$18.95), US$557 above constant activity this week. The chief engineer gives the weather as the reason, but gas per occupied room fell and chiller CH-1 has run 24 hours a day since 29 October (Unsupported)
7. Chilled water readings, required by the checklist, are missing for a third week: meter CHW-01 has been offline since 28 October, 13 working days against a 5-day fault response, and action A-45-3 is overdue (Gap (check C1 Fail), action Overdue)
8. Check-in waiting time leads with 13 of 36 comments (9 in week 45). Action A-45-2 is due on Friday 20 November, but the third agent starts on Monday 23 November (At risk)
9. Heating and temperature rose from 1 to 3 comments with an open fault on fourth floor east and no action. The standard names the chief engineer as owner (Open (Owner proposed on the app's four files))
10. Three guest comments still hold two room numbers and a telephone number although the extract says they were removed, and a Teams message gives a health reason for an absence. None of it reaches the outputs (Check C12 Warning)
11. Room revenue agrees across the daily rows, the weekly history and the P&L (US$234,750), and the P&L supplies and utilities line agrees with the spend extract (US$66,270) (Pass (checks C5 and C8))
12. The week 45 figures in the approved review agree with this week's extracts (78.0%, US$184.90, US$144.20 and US$51.47 per occupied room) (Pass (check C11))

## What it gives back

- Weekly property review: The review in last week's template, with key figures, a source for every finding, actions for heads of department and an approval block. Document.
- Cost exceptions at constant activity: Opens on a one-page summary with the cost bridge from last week and every supplies and utilities line per occupied room, with owners. Workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
