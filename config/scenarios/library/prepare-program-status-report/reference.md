# Packaged skill: prepare-program-status-report

Scenario page: "Help me write my weekly program status report" (Manufacturing; Program and project manager).

## SKILL.md

````markdown
---
name: prepare-program-status-report
description: |
  Prepares the weekly program status report and the escalation list for a program or project manager. Reads the
  plan and tracker, the risk, issue, change and escalation logs, the customer commitments, the week's meeting notes,
  mail and the team channel, measures every milestone against the approved baseline, applies the week's decisions,
  checks each customer date and cost line, applies the escalation rules to every weekly update, and drafts the
  report with a source behind every rating. Delivers an Excel escalation list that opens on a visual summary, a
  Word status report and a one-page web summary. Use when asked to "help me write my weekly program status
  report", "prepare this week's program status report", "which milestone slips need escalating this week",
  "rate the workstreams against the baseline" or "check the tracker against this week's decisions". Do NOT use for
  building or re-baselining a schedule, changing the tracker or the logs, or sending the report or any message to
  a customer or supplier.
metadata:
  category: reporting
  icon: CalendarClock
  version: "1.0.0"
---

# Weekly program status report

## Overview

This skill helps a program or project manager write the weekly status report and the escalation list for the VP
operations. Cowork reads every source, reconciles and checks them, drafts the report with sources and lists the
open questions. The user stays in charge: they choose the information, owners confirm their dates, and the VP
operations decides the escalations and approves any message to the customer. Scripts in `scripts/` do every rating,
date, count and amount and build every file, so no figure is typed by hand. This may be the user's first time
with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep messages
short.

## When to use

- Every week after the Friday cut-off, once the tracker and the logs are exported, before the Monday report.
- The tracker, the meeting decisions and the mail may disagree, and the report must say which date it uses.
- Someone asks which slips meet the escalation rule and how long they have waited.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Building, re-planning or re-baselining a schedule. This skill measures against the approved baseline.
- Changing the tracker, the logs or the commitments register, or closing actions in a system.
- Sending the report, an escalation or any message to a customer or supplier. This skill drafts only.

## Quick start

```
User: "Help me write my weekly program status report"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/psr-inputs/
3. Reads every source        psr.py load, confirm the week, baseline and cut-off only if unsettled
4. Reconciles and checks     psr.py analyse
5. Drafts with sources       read evidence.md, write narrative.json, psr.py check
6. Lists open questions      questions and drafts in narrative.json, psr.py check, psr.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-program-status-report; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-program-status-report 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-program-status-report 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/psr-skill/`. The references are in `$D/references/`.
2. Check that `psr.py`, `psr_load.py`, `psr_analyse.py`, `psr_findings.py`, `psr_build.py`, `psr_common.py`,
   `make_sample_files.py` and `cwkit.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the ratings.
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
   - "Use the sample files": made-up data for Contoso Manufacturing, week 47 of 2026. Your own files are not
     touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this week's tracker export, the risk, issue and change logs, the
     customer commitments, the meeting notes and the program mail and channel, and show you what I find before I
     use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/psr-inputs/

- Sample files: run `python3 working/psr-skill/psr.py sample --out working/psr-inputs`. Tell the user these are 12
  made-up sources that stand in for what a program manager reads each week (the tracker export, the RAID log, the
  meeting notes and mail, the reporting standard, last week's report, the steering committee minutes, the contract
  abstract, the ERP purchase orders, supplier and customer mail, the Teams channel and a draft plan), plus a guide
  that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/psr-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three files offered on the scenario page work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads every source (task "Reads every source")

1. Run `python3 working/psr-skill/psr.py load --in working/psr-inputs --work working/psr-run`.
2. Tell the user in three to five short lines what you found: the company, program and week, the cut-off, which
   file plays which part, anything set aside and why (a draft, an exact copy, an older tracker, the guide), and which
   optional sources are missing and what that limits.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions, offering
   the value the load used as the first option:
   - Reporting week or cut-off, when the tracker has no export time: re-run load with `--week 47` or
     `--cutoff "YYYY-MM-DD HH:MM"`.
   - The baseline, when there is no baseline register and the rules do not name one, or when they disagree: re-run
     load with `--baseline "<name>"`.
   - The report date, when it is not the Monday after the cut-off: re-run load with `--report-date YYYY-MM-DD`.
   With the sample files the guide settles all three, so do not ask. If load stops with exit code 2, there is no
   tracker with milestones, baselines and forecasts: say so and ask for it.

## Step 4: Reconciles and checks (task "Reconciles and checks")

1. Run `python3 working/psr-skill/psr.py analyse --work working/psr-run`.
2. Tell the user in one or two lines what the checks found, for example: "The program is Red. Seven items meet the
   escalation rule and four of them met it in an earlier week. The tracker still uses the old baseline for four rows
   and misses one decision." The rules and their defaults are in `references/reporting-rules.md`.
3. If the user says a forecast change was matched wrongly, or names one the files hold but the script missed, re-run
   analyse with `--ignore-change M14` or `--forecast-change M14=2026-12-09`.

## Step 5: Drafts with sources (task "Drafts with sources")

1. Read `working/psr-run/evidence.md` in full.
2. Copy `narrative_template.json` to `working/psr-run/narrative.json` and fill the headline, the summary, one
   sentence per workstream, the decision asked for each escalation, every finding (title, what, why, action), next
   week, and the drafts, following `references/writing-the-status-report.md`. In short:
   - Every number and date comes from evidence.md or analysis.json, never from mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on). Keep ids, statuses and ratings as they are.
   - Ratings are against the baseline in force. Where the tracker and the week's decisions disagree, say which date
     the report uses and why.
   - Contract terms are "on the contract abstract", and the commercial manager advises on notices.
   - Personal details are withheld in evidence.md. Never write them. Report the effect on capacity only.
   - Drafts are notes to people and are never sent. A message to the customer is for the VP operations to approve.
3. Run `python3 working/psr-skill/psr.py check --work working/psr-run` and fix everything it lists.

## Step 6: Lists open questions (task "Lists open questions")

1. Add to narrative.json five to eight questions the VP operations is likely to ask, each with a short answer from
   evidence.md and its sources, then the manager note and two or three next steps.
2. Run `python3 working/psr-skill/psr.py check --work working/psr-run` and fix everything it lists.
3. Run:
   `python3 working/psr-skill/psr.py build --work working/psr-run --out working/psr-out --preparer "<user name and role>" --reviewer "<VP operations, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Program manager"). The
   reviewer is the VP operations named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/psr-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/psr-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the overall rating and the slip that matters most, what the VP
   operations must decide first and by when, which file to open first (the status report is the one to issue, the
   escalation list opens on its Summary sheet), and that the web page is the one to share with a manager. Offer one
   next step: list the actions and owners here in the chat, go through the questions, put the drafts in the user's
   Outlook drafts folder when they work on their own data (never send them), or re-run after a late update.

## Output

- **Weekly status report (Word).** Page one holds the key figures, the result in brief and the escalation chart.
  Then the findings at a glance, the workstream ratings with a source for each, the escalation list with the
  decision asked and the date, the milestones against the baseline with the slip history, the customer commitments,
  risks, issues and changes, cost against budget with a chart, actions and owners, next week, the findings in
  detail, questions to expect, open items, drafts (not sent), how the report was prepared, sources and approval.
- **Escalation list (Excel).** Opens on a Summary sheet: key figures, the story, a chart of items meeting the
  escalation rule week by week, the escalations with their status, the checks and how to read the workbook. Then
  Escalation list, Findings, Workstream ratings, Milestones, Customer commitments, Slip history, Risks issues and
  changes, Cost, Actions and owners, Checks, Questions and open items, Drafts (not sent) and Sources. Calculated
  cells keep their formulas.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the escalation
  chart, the steps, the items for review, how to read the files, the KPI this work supports and a note for a
  manager.
- **Actions and owners (in the chat).** When asked, list the open and proposed actions from the Actions and owners
  sheet with owner, date and status.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post, submit, approve or change anything, and never change a source file, the tracker or a
  log. Drafts stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Rate only against the approved baseline in force. Never use a draft or unapproved plan, and say which file was set
  aside and why.
- Apply the cut-off. Later mail and messages are listed, never used.
- Never invent a number, a date, a reason or a source. Mark a forecast without a confirmation Unsupported and name
  who can confirm it.
- Privacy: no health information, no reasons for absence, no employee IDs and no comments on individual
  performance. Report the effect on capacity. Customers' staff appear as the files name them.
- Contract terms come from the contract abstract and the commercial manager advises on notices. Never say the
  company is in breach.
- The report is a draft until the program manager issues it, and the VP operations decides the escalations. Say
  so.
- Numbers come from the scripts. Do not copy figures from last week's report.

## Example

**Request:** "Help me write my weekly program status report" with the sample files.

**Result** (check values for the sample, never copy them into a report): program SK-26 is Red for week 47, against
Amber last week. Seven items meet the escalation rule and four of them met it one to three weeks earlier without an
escalation: batch 1 delivery (M19) since week 44, the motors (M07) and batch 2 frames (M11) since week 45 and the
revised delivery plan (CC-10, 14 days overdue) since week 46. Batch 1 delivery is forecast for 16 December against
the 11 December contract date: US$21,840 of liquidated damages at the forecast and US$30,576 if the planned gaps
hold. Decision D-14 moved the witnessed test of skid 1 to 9 December while the tracker shows 2 December, and the
reply of 19 November told the customer both dates stand. The 27 November motor date is unsupported. Four rows rated
on Baseline 1 are corrected. Cost is 1.8% over, but Manufacturing and assembly is 4.9%, US$0.5K below its Red line,
and CR-05 (US$48K) is missing from the budget. A draft delivery plan was set aside, a channel message after the
cut-off was not used, and a welder's health detail stays out of the report.
````

## references/finding-sources.md

````markdown
# Finding the information for the weekly status report

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Program plan and tracker: milestones with the approved baselines, forecast, actual, status, the weekly forecast history, the budget and forecast at completion, the baseline register | "tracker", "milestone plan", "schedule export", "master schedule", "plan and tracker" | Program site in SharePoint or Teams Files, exported from the scheduling tool or the tracker workbook | Required |
| 2 | RAID log: risks, issues, change log, escalation log, and the customer commitments register | "RAID log", "risk register", "issue log", "change log", "commitments register" | Program site | Required |
| 3 | This week's program meeting notes, with decisions and actions | "weekly meeting notes", "program meeting", "minutes week 47" | Program site, OneNote or Teams meeting notes | Required |
| 4 | Program reporting standard: ratings, escalation rule, cost tolerance, personal information | "reporting standard", "PMO standard", "status reporting policy" | PMO policy library | Advised (else the reporting rules in the notes, else the defaults in reporting-rules.md) |
| 5 | Last week's issued status report | "status report week 46", "weekly status" | Program site, reports folder | Advised (ratings and escalations made last week) |
| 6 | Steering committee minutes that approved the current baseline | "steering committee minutes", "SteerCo" | Program site, governance folder | Advised |
| 7 | Contract abstract: key dates, notice periods, liquidated damages | "contract abstract", "contract summary", "key terms" | Commercial team, document management system | Advised (money at stake and notice deadlines) |
| 8 | Purchase order status for the program | "PO status", "open purchase orders", "ME2N", "purchasing report" | ERP report, saved by the procurement lead | Optional (supplier confirmations) |
| 9 | Mail with the customer and suppliers about dates | Subjects with the program code, "delivery", "test", "dates", the supplier's name | Outlook | Optional, used as evidence |
| 10 | Program team channel | The program's General channel | Teams | Optional, used as evidence |

## How to search

1. Fix the window first: the reporting week (Monday to the Friday cut-off), and the last six weeks for the
   forecast history.
2. Files: use the Microsoft 365 search tool with the program code, for example "SK-26 tracker", "SK-26 RAID log",
   "SK-26 meeting notes week 47", "SK-26 status report week 46", "steering committee minutes SK-26", "SK-26 contract
   abstract", "program reporting standard". Prefer the newest export of each kind in the program site. Ignore personal
   copies and drafts unless nothing else exists, and then say so.
3. Mail: messages in the reporting week with the program code in the subject or from the customer's and suppliers'
   domains. Read each one in full, with the message it quotes.
4. Teams: the program channel for the reporting week. Keep only messages about the program.
5. Download each file into working/psr-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each mail as an .eml file when the tool allows it. Otherwise write one text file for mail and one for Teams
messages in working/psr-inputs/.

program-mail.txt, one block per message:

```
From: Sam L. <sam.l@alpineskihouse.com>
To: Irvin Sayers <irvin.sayers@contoso.com>
Date: 2026-11-18 09:12
Subject: SK-26 delivery and factory test dates
<the message body, as written>
```

program-channel.txt, one line per message:

```
[Thu 19 Nov 2026 16:00] Megan Bowen (Documentation lead): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the findings quote it. Copy personal details as
written too, because the scripts find them and keep them out of every output.

## If something is missing

| Missing | What to do |
|---|---|
| Tracker with milestones, baselines and forecasts | Stop. There is nothing to rate. Ask for it. |
| Baseline register or rules naming the baseline | Use the latest baseline column, mark it "to confirm" and ask the user which baseline the steering committee approved. |
| Forecast history | Carry on. Rate this week only and say that the weeks an item has waited cannot be counted. |
| Customer commitments | Carry on, rate milestones on days only and say that no commitment could be checked. |
| Reporting rules and standard | Use the defaults in reporting-rules.md and say so on the first page. |
| Escalation log and last week's report | Carry on. Count the weeks since the rule applied, but do not say an item was never escalated. |
| Contract abstract | Carry on without liquidated damages and notice dates, and say so. |
| Budget and forecast at completion | Carry on without the cost rating, and say so. |
````

## references/reporting-rules.md

````markdown
# Reporting rules the scripts apply

The scripts read the rules from the sources first: the reporting rules in the meeting notes and the program
reporting standard (numbered clauses). Where a rule is missing they use the default below and say so in
evidence.md, on the Checks sheet and in the report.

## Baseline

- Every milestone is measured against the latest baseline the steering committee approved, from its effective date
  (the baseline register in the tracker, else the rules, else the latest baseline column, marked "to confirm").
- A row whose "variance basis" names another baseline is re-measured and reported as Corrected.
- `--baseline "Baseline 2"` on load overrides the choice when the user confirms another one.

## Ratings (defaults)

| Rating | Rule |
|---|---|
| Green | The forecast is within 3 calendar days of the baseline. |
| Amber | The forecast is 4 to 10 calendar days later. |
| Red | More than 10 days later, or a customer commitment linked to the milestone is forecast after its due date. |

- A commitment with no milestone that is past its due date and not met is Overdue and counts as Red.
- A workstream takes the worst rating of its open milestones and their commitments. The program takes the worst
  workstream. Commitments with no milestone form the "Program management" line.

## Forecasts used

- The tracker forecast, unless this week's sources move it: a decision ("move the test from 2 December to
  9 December"), or two sources that agree (an issue note and a mail saying "can be tested from 9 December").
  `--forecast-change M14=2026-12-09` adds one and `--ignore-change M14` drops one.
- A forecast that equals a date someone asked a supplier for, with no supplier confirmation of that date after the
  request, is Unsupported. A purchase order confirmation whose date has passed with quantity still open is stale.
- "If planned gaps hold" keeps the baseline gap between each milestone and its predecessors. It is a check on the
  plan, never a forecast. A successor that keeps less than its planned gap is listed on the Checks sheet.

## Escalation (defaults)

- Escalate to the VP operations: any Red, any Amber for two weeks in a row, and any change above US$50K.
- The rule is applied to every Friday update in the forecast history since the baseline took effect, with this
  week's corrected forecasts for the current week.
- Weeks late is the current week minus the first week the rule applied in an unbroken run. An item escalated in the
  escalation log or in last week's report since then is not late. Without either record the report says the files
  hold no record, rather than that the item was never escalated.
- Decide by: the earliest contract notice date still ahead for the item (the report date if one has passed), else
  the next steering committee, else two working days after the report date.

## Cost (defaults)

- Forecast at completion against the approved budget plus approved changes, by workstream and in total.
- Green within 2%, Amber over 2% and up to 5%, Red over 5% (the standard's clause overrides these).
- Room to the next line is how much the forecast can rise before the rating gets worse. A cost that a message
  says is not yet in the forecast is added to show where the rating would land.
- Approved changes in the change log must match the budget's approved changes. A difference that equals one or two
  approved changes names them.

## Contract (from the contract abstract only)

- Liquidated damages: the rate times the batch price for each day late, capped, at the forecast and at the
  projection.
- Notice of an expected delay: the given number of working days after the team first knew (the first statement of
  the change, or the first Friday update that showed the forecast after the customer date).
- Notice of a witnessed test date: the given number of working days before the new date.
- The commercial manager advises on notices. The report never says the company is in breach.

## Privacy

- Status reports name people by role or name and contain no health information, no reasons for absence, no
  employee IDs and no comments on individual performance. The effect on capacity is reported instead.
- The scripts list the terms found in the sources, withhold them in evidence.md and the check blocks them in
  narrative.json.

## Cut-off and set-aside files

- The cut-off is the export time in the tracker (else Friday 17:30 of the reporting week). Mail and messages after
  it are listed and not used.
- Files marked DRAFT, "not approved" or "v0.x" are set aside with the reason. Exact copies are set aside. Of two
  trackers the older is set aside.
````

## references/writing-the-status-report.md

````markdown
# Writing narrative.json for the weekly status report

Start from working/psr-run/narrative_template.json and save the result as working/psr-run/narrative.json. Read
evidence.md in full first. It holds the baseline and the rules, the escalation list, the workstream ratings and,
for every finding, the facts, the numbers, the quotes from mail and Teams and the source locators. The scripts have
already decided every rating, date, count, status and owner. You write the words.

## Rules

- Take every number and date from evidence.md or analysis.json. If you need a new figure, compute it with Python
  from analysis.json. Never do arithmetic in your head. The quickest way is a short Python script that loads the
  template, fills it with your wording and saves narrative.json.
- Cite every fact as [S1] or [S2, S7], with the source ids from evidence.md. A quote from mail or Teams cites the
  export it came from.
- Keep every id, status and rating from the template. You may sharpen a finding's title, but keep its point.
- Write for the VP operations, who reads the first page in two minutes: the point first, then the date and the
  owner. Short sentences. No adjectives such as "significant" or "critical" without a number.
- Formal British English, full sentences, no contractions, no semicolons, no Markdown. Dates as "Monday
  23 November 2026" or "Wednesday 9 December". Money as "US$21,840", "US$48K" or "US$2.2 million". Percentages
  as "4.9%". Name milestones by id and plain name ("M19, batch 1 delivery").
- Ratings are measured against the baseline in force. Never quote a variance measured against a superseded
  baseline except to say that it was corrected.
- Say plainly where two sources disagree (the tracker says 2 December, the decision says 9 December) and who can
  settle it. Never pick a winner the evidence does not support.
- A forecast that is only the date someone asked a supplier for is Unsupported. Say so, and say when the supplier
  will confirm.
- Projections ("if the planned gaps hold") are checks on the plan, never forecasts. Say so when you use one.
- Items after the cut-off are listed, never used. You may say that a later message may settle a point.
- Never say that anything was sent, approved, notified or changed by Cowork. Drafts are drafts. The VP operations
  decides the escalations and approves any message to the customer about a contractual date.
- Avoid the words "promise" and "guarantee" (the check reads them as commitments made by Cowork). Write "said
  again", "gave the date again" or "committed to" instead.
- Privacy: evidence.md withholds personal details. Never write a health detail, a reason for an absence or an
  employee ID, and never guess them. Report the effect on capacity only ("one welder is away until 4 December,
  which reduces weekend capacity"). Name colleagues by name and role, customers' staff as the files do ("Sam L.").
- Contract terms come from the contract abstract. Say "on the contract abstract" and name the commercial manager as
  the person who advises on notices. Never say the company is in breach.

## Statuses (set by the scripts, explained by you)

| Status | Meaning |
|---|---|
| Late | A customer commitment is forecast after its due date. Give both dates, the days and what it costs under the contract. |
| Conflict | The tracker and this week's decisions or messages disagree. Quote both and say which the report uses. |
| Needs decision | Only the VP operations can decide, and a contract or customer deadline is close. Name the deadline. |
| Overdue | A commitment or action is past its due date and still open. Say how long and how often the date was given again. |
| Escalate | The escalation rule applies (any Red, any Amber two weeks in a row). Say since which week. |
| Unsupported | A forecast or claim has no confirmation behind it. Say what is missing and who can confirm. |
| Corrected | The tracker used a superseded baseline or an old forecast. Give the old and the corrected figure. |
| At risk | Within tolerance today, but close to the line or exposed to a known cost or capacity loss. |
| To confirm | Two figures differ and the files do not say which is right. Name who can confirm. |
| Pass, On track | A check that passed. One or two sentences, so the reader sees what is fine. |

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most 300 characters: the overall rating, the slip that matters most with its customer date, the most urgent decision with its deadline, and how many escalations there are and how many are late. |
| summary | Two to four sentences, at most 110 words in all, each with citations: what is late against the customer, what the customer was told, what must be escalated and since when, and the cost picture. With the key figures and the chart it makes the first page, so it must stand on its own. |
| workstreams[].comment | One sentence of at most 230 characters per workstream: why it has this rating, naming the milestone or commitment that sets it, with a citation. Mention a change from last week's rating and why. |
| escalations[].decision | One sentence of at most 230 characters per item: the decision asked of the VP operations and the date, for example "Decide by Monday 23 November whether to accept 9 December and approve the notice to Alpine Ski House." |
| findings[].title | At most 115 characters, stating the point in plain words. |
| findings[].what | Two to four sentences with the facts, numbers and citations. |
| findings[].why | One or two sentences on what it means for the customer, the contract, the cost or the other milestones. |
| findings[].action | One sentence of at most 220 characters: who does what, by when. Use the owner and the act-by date in evidence.md. It becomes the proposed action in the Actions and owners list. |
| next_week | Two to five short lines: the decisions, deadlines and meetings of next week, with dates. |
| questions[] | Five to eight questions the VP operations is likely to ask, each with a short answer from evidence.md and its citations, and the source ids in sources. Cover why slips were not escalated earlier, what late delivery costs, whether the customer date can still be held, who tells the customer and when, how firm the supplier date is and whether cost is under control. |
| drafts[] | One message per draft in the template, from the program manager: to, cc, subject and body (at most 260 words, line breaks allowed). The escalation note lists each item with the decision and date. The customer message is for the VP operations to approve, states the new test date, offers to move the bookings, and leaves the delivery date to the revised plan unless the VP decides otherwise. The other notes ask one person for one thing by one date. They are never sent. |
| manager_note | Four or five sentences in the user's voice, at most 130 words: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |
| next_steps | Two or three steps to run the report every week (the last one usually asks the Copilot administrator for capacity). |

## Example (one finding and one escalation, from a different program)

```json
{
  "id": "F2",
  "status": "Conflict",
  "title": "The site acceptance test has moved to 14 January, but the tracker still shows 7 January",
  "what": "Decision D-31 of Tuesday 15 December moved the site acceptance test from 7 January to 14 January because the customer's crane is not free [S3]. The tracker still shows 7 January and Green, and the row was last updated on 4 December [S1].",
  "why": "On the moved date the test is 7 days late against Baseline 3 and after the commitment CC-04, so it is Red and must go to the VP operations this week.",
  "action": "Lee Gu, Test lead, to update M22 to 14 January and re-plan the two tests that follow by Friday 18 December."
}
```

```json
{"id": "M22", "decision": "Decide by Thursday 17 December whether to accept 14 January and approve the notice to the customer, which is due under clause 6.1 that day."}
```

Then run `python3 working/psr-skill/psr.py check --work working/psr-run` and fix everything it lists.
````

## Its scripts (8): scripts/cwkit.py, scripts/make_sample_files.py, scripts/psr.py, scripts/psr_analyse.py, scripts/psr_build.py, scripts/psr_common.py, scripts/psr_findings.py, scripts/psr_load.py

## What a good run on its sample files finds

1. Batch 1 delivery (M19) is forecast for 16 December against the 11 December contract date (CC-01 and CC-09). It has met the escalation rule since week 44, the escalation log has no entry since then and last week's report escalated nothing. Liquidated damages are US$21,840 at the forecast and US$30,576 if the planned gaps between milestones hold, and notice of the delay was due on 6 November (Late)
2. Decision D-14 moved the witnessed factory test of skid 1 (M14) to 9 December, as issue I-03 and the test lead's mail confirm, but the tracker still shows 2 December and Green and CC-02 still says On track (Conflict)
3. The reply of 19 November told Alpine Ski House that both dates stand, two days after the test moved. The customer has booked the witness's flights and a crane, A-31 is overdue, notice of the delay is due on 23 November and of the new test date on 25 November, and only the VP operations can approve the correction (Needs decision)
4. The revised delivery plan (CC-10) is 14 days overdue and its date was given again twice. The draft plan v0.3 is not approved and still shows the old test date, so it is set aside (Overdue)
5. Four Amber milestones meet the two-week escalation rule: the motors (M07) and the batch 2 frames (M11) since week 45, batch 1 assembly (M12) and shipping (M18) this week (Escalate)
6. The 27 November motor date is the date Contoso asked for (D-16). The purchase order's confirmation for 20 November has passed with four motors open, and the supplier only says it will do its best (Unsupported)
7. Four tracker rows are rated against the superseded Baseline 1: on Baseline 2, M07 is 7 days late rather than 35, M12 4 rather than 11, M16 0 rather than 7 and M18 5 rather than 10 (Corrected)
8. Program cost is 1.8% over budget and approved changes, but Manufacturing and assembly is 4.9%, US$0.5K below its 5% Red line, and the second weekend shift (US$9K) would take it to 6.4% (At risk)
9. The change log holds US$304K of approved changes and the budget US$256K: CR-05 (US$48K, approved on 10 November) is missing (To confirm)
10. A channel message gives a welder's health detail and employee ID. The report says only that one welder is away until 4 December, which puts the batch 2 frame recovery at risk, and the privacy check passes (At risk (privacy check Pass))
11. No change above US$50K waits for a decision (CR-06 US$22K, CR-07 US$15K) (Pass)
12. Manuals, operator training and batch 2 delivery are on track against Baseline 2 (M16, M17, CC-03, CC-04, CC-06) (On track)

## What it gives back

- Weekly status report with RAG and sources: Every workstream rating with its source, the escalations with the decision asked and the date, and an approval block. Document.
- Escalation list: Opens on a one-page summary with the escalation chart, then every milestone, commitment, risk, cost line and owner. Workbook.
- Actions and owners: The open and proposed actions with owners and dates, in the workbook and listed in the chat when you ask. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
