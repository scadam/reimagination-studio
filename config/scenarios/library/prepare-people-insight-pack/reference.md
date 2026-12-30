# Packaged skill: prepare-people-insight-pack

Scenario page: "Help me build my monthly people insight pack for business leaders" (Insurance; HR business partner).

## SKILL.md

````markdown
---
name: prepare-people-insight-pack
description: |
  Prepares the monthly people insight pack for an HR business partner. Reads the HR system extract, the pulse
  survey, the hiring pipeline and the leaders' notes, builds a pack for each business unit with attrition, regretted
  attrition, absence, engagement and hiring against the thresholds, flags where regretted attrition is likely and
  which leader statements the data does not support, and drafts up to three actions for each leader. Delivers a
  regretted-attrition risk list (Excel) that opens on a visual summary, a Word pack by business unit and a one-page
  web summary. Use when asked to "help me build my monthly people insight pack for business leaders", "prepare the
  monthly people pack for each business unit", "which teams are most at risk of losing people", "check the leaders'
  notes against the HR data" or "draft people actions for each business unit leader". Do NOT use for decisions
  about one employee (performance, pay, discipline or an absence case), for changing HR records, or for sending
  anything to leaders.
metadata:
  category: analysis
  icon: People
  version: "1.0.0"
---

# Monthly people insight pack

## Overview

This skill helps an HR business partner build the monthly people insight pack for business unit leaders and the
Chief People Officer. Cowork reads the HR data, builds each pack, flags the risks and drafts actions. The HR
business partner stays in charge: they choose the information, each leader agrees their own actions, and the Chief
People Officer approves the packs before any leader sees them. Scripts in `scripts/` do every calculation and build
every file, so no number is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what
you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The month has closed, the HR extract is out and the packs are due to the Chief People Officer.
- A corrected extract arrives, or a leader questions a figure, and the pack has to be built again.
- The Chief People Officer asks which teams are most at risk of losing people the business wants to keep.
- Someone wants to try the scenario with the Contoso Insurance sample files.

## When NOT to use

- Decisions about one employee: performance, pay, promotion, discipline, a grievance or an absence case.
- Changing records in the HR system, the survey platform or the applicant tracking system.
- Sending packs, risk lists or messages to leaders. Cowork drafts them, and the user sends them after approval.
- Workforce planning or a reforecast. This skill reports the month against the approved plan.

## Quick start

```
User: "Help me build my monthly people insight pack for business leaders"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/people-inputs/
3. Reads HR data        people.py load, then people.py analyse
4. Builds each pack     read the business unit figures and ratings in evidence.md
5. Flags the risks      write the risk part of narrative.json, people.py check --stage risks
6. Drafts actions       finish narrative.json, people.py check, people.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-people-insight-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-people-insight-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-people-insight-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/people-skill/`. The references are in `$D/references/`.
2. Check that `people.py`, `people_load.py`, `people_analyse.py`, `people_check.py`, `people_model.py`,
   `people_common.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads HR
   data", "Builds each pack", "Flags the risks", "Drafts actions". Move each to in progress and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Insurance, a fictional insurer, for the October 2026 people
     pack. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this month's HR extract, the pulse survey, the hiring pipeline, the
     leaders' notes and related mail and Teams messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/people-inputs/

- Sample files: run `python3 working/people-skill/people.py sample --out working/people-inputs`. Tell the user these
  are 11 made-up sources that stand in for what an HR business partner uses after month-end (the core HR system,
  the survey platform, the applicant tracking system, leader notes, the workforce plan, the reporting standard, last
  month's pack, the retention tracker, operations reports, Outlook and Teams), plus a guide that answers anything you
  would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/people-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it. Save mail, Teams messages and leader notes as that file describes.

## Step 3: Read the HR data (task "Reads HR data")

1. Run `python3 working/people-skill/people.py load --in working/people-inputs --work working/people-run`. For files
   the user chose or found, add `--as-of <today as YYYY-MM-DD>`.
2. Tell the user in three to five short lines what you found: the company and month, which file plays which part,
   where the thresholds come from, and anything set aside and why (a draft plan, a guide file, a column that holds
   health detail).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The month is unclear, or the latest month is not the one to report: ask, then re-run load with
     `--period YYYY-MM`.
   - No thresholds in the files: offer the fallback rules in `references/people-data-rules.md` (attrition 12%,
     regretted attrition 4%, absence 4.0%, reporting minimum 10) or their own, then re-run load with
     `--attrition`, `--regretted`, `--absence` and `--minimum` when they give their own.
   - The Chief People Officer's name, only if no file names one. It goes in the approval block.
   If load ends with exit code 2, the monthly headcount and leaver data is missing. Stop and ask for the HR system
   extract.
4. Run `python3 working/people-skill/people.py analyse --work working/people-run`.

## Step 4: Build each pack (task "Builds each pack")

The analysis builds the figures for each business unit: headcount rolled forward month by month, attrition and
regretted attrition annualised over six months, absence, the survey against the previous one, hiring against the
time-to-fill rules and the key people at risk by employee ID. It rates each unit High, Medium or Low with the rule in
`references/people-data-rules.md`. Tell the user in one or two lines, for example: "3 of 6 business units are rated
high risk: Claims, Customer Service and Technology and Operations. Company regretted attrition is 3.7%, inside the
4% line." If headcount does not roll forward, say so in one line and say it is shown as a check. Never force it.

## Step 5: Flag the risks (task "Flags the risks")

1. Read `working/people-run/evidence.md` in full.
2. Copy `narrative_template.json` to `narrative.json` and fill in the risk part, following
   `references/writing-the-pack.md`: headline, summary, units (commentary and callout), statements (status, shows,
   confirm_with) and findings (status, what, why, action, owner, confirm_with). In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every statement and finding cites its sources (S1, S2 and so on).
   - A leader statement the data contradicts is Conflict, and one that no source can check is Unsupported. Name
     who can confirm it. "Morale is good" is not evidence.
   - Privacy comes first: no employee ID, no name of an employee, no individual pay, no reason for absence and no
     health or family detail. No result for a group below the reporting minimum, even when a leader quotes or
     expects one.
3. Run `python3 working/people-skill/people.py check --work working/people-run --stage risks` and fix everything it
   lists.
4. Tell the user in one or two lines what needs attention first, for example the units above the line and the
   leader statements in conflict with the data.

## Step 6: Draft actions and save (task "Drafts actions")

1. Fill in the rest of `narrative.json`: up to three actions for each leader (each with an owner, a due date after
   the run date and a reason with a citation), the status of last month's actions, five to eight questions the
   Chief People Officer is likely to ask, the drafts (a short note to each leader and one to the Chief People
   Officer, never with an employee ID), the manager note and the next steps.
2. Run `python3 working/people-skill/people.py check --work working/people-run` and fix everything it lists.
3. Run:
   `python3 working/people-skill/people.py build --work working/people-run --out working/people-out --preparer "<user name and role>" --reviewer "<Chief People Officer, if known>" --source-choice "<the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "HR business partner"). The
   reviewer is the Chief People Officer named in the files or in the user's answer, else leave it empty.
4. Publish the three files in working/people-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/people-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, what needs the Chief People Officer's
   decision, which file to open first (the workbook opens on its Summary sheet, and its "Key people at risk" sheet is
   restricted to HR and each leader), and that the web page is the one to share with a manager. Offer one next
   step: to go through the highest-risk unit's pack with them, to build the pack again after a corrected extract
   or, on the user's own data, to put the drafts in their Outlook drafts folder (never sent).

## Output

- **Regretted-attrition risk list (Excel).** Opens on a Summary sheet: key figures, the story of the month,
  regretted attrition by business unit against the threshold, the units for review with their risk rating, what the
  checks found and how to read the workbook. Then Risk by business unit, Findings, Key people at risk (restricted:
  employee IDs and yes or no signals only), Leader statements, Actions for leaders, Business unit figures, Monthly
  trend, Engagement, Hiring, Checks, Questions and open items, Drafts (not sent) and Sources. Calculated cells keep
  their formulas.
- **Monthly people pack by business unit (Word).** Key figures, the result in brief, the chart and the findings at a
  glance, then one pack for each business unit, highest risk first: its key figures against the thresholds, what
  the leader said beside what the data shows, and up to three actions. Then findings in detail, questions to expect,
  last month's actions, drafts (not sent), how the pack was prepared, sources and an approval block. It holds no
  employee IDs and no names of employees.
- **What Cowork did (web page).** One page: the result, the chart, what Cowork did step by step, the items for
  review, how to read the files, the KPI this work moves and a note for the user's manager. No employee IDs.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change a record in the HR system, the survey platform, the applicant tracking system or any
  source file. Never send, post or share a pack, a risk list or a message.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Privacy: employees appear only by employee ID, and only on the restricted sheet. No names of employees, no
  individual pay, no reasons for absence, no health or family detail and no result for a group below the reporting
  minimum. These rules hold even when a leader's note or a source file breaks them.
- Never use a draft plan, survey results more than seven months old or market pay data more than twelve months old,
  and say what was set aside.
- Never force headcount to roll forward or two sources to agree. Show both figures and the difference.
- Never invent a number, a reason or a source. Mark a statement the data cannot check as Unsupported and name who
  can confirm it.
- The pack is a draft until the Chief People Officer approves it. Each leader sees only their own pack and their own
  rows of the risk list. Say so.
- Numbers come from the scripts. Do not copy figures from last month's pack.

## Example

**Request:** "Help me build my monthly people insight pack for business leaders" with the sample files.

**Result** (check values for the sample, never copy them into a pack): October 2026 for Contoso Insurance. Company
regretted attrition is 3.7%, inside the 4% line, but Claims (5.1%), Customer Service (4.4%) and Technology and
Operations (5.9%) are above it, hold 39 of the 46 regretted leavers in six months and are rated high risk.
Distribution is medium, and Personal Lines and Commercial Lines are low with supported notes. The Claims note
conflicts with the data: attrition is 19.3% against 13.3% a year ago, engagement fell 11 points, and the critical
storm response role REQ-4104 has been open 142 days against a 45-day target. Distribution opens October at 237
after closing September at 234, so three transfers are counted twice. Nine key people are at risk. The adviser pay
review needs the Chief People Officer's decision. A draft Q4 reforecast and a March 2025 pay snapshot are set aside,
and two survey teams below 10 responses are not reported.
````

## references/finding-sources.md

````markdown
# Finding the information for the monthly people insight pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything. People data is confidential, so open only what the user
confirms and never read a personnel file, a grievance or a medical record.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | HR system extract: month-end headcount, joiners, leavers, voluntary and regretted leavers by business unit for at least six months | "HR extract", "headcount and attrition", "people data October 2026", "month-end snapshot" | People analytics or HR reporting folder in SharePoint, exported from the core HR system | Required |
| 2 | Definitions and thresholds: attrition basis, regretted leaver, thresholds, reporting minimum | "definitions", "people metrics", a sheet in the HR extract | Same folder as the extract | Advised (else the fallback rules are used and stated) |
| 3 | Absence by business unit: days lost, available days, long-term cases | "absence report", a sheet in the HR extract | HR reporting folder | Advised |
| 4 | Key talent signals by employee ID: rating, critical role, months since promotion, pay position against band midpoint, new manager | "key talent", "talent review", "succession", "flight risk" | Restricted talent folder | Advised (no risk list without it) |
| 5 | Engagement or pulse survey by unit and team, response rates, comment themes and the survey rules | "pulse survey", "engagement survey results", "survey export" | People analytics folder, exported from the employee survey platform | Advised |
| 6 | Hiring pipeline: open requisitions with stage, seats, critical flag, opened and target start dates, approved headcount and time-to-fill rules | "requisitions", "hiring pipeline", "open roles", "recruiting report" | Talent acquisition folder, exported from the applicant tracking system | Advised |
| 7 | The Chief People Officer's request and each leader's note for the month | "leader notes", replies to the request for monthly notes | Outlook or a Word document | Advised (no statements to check without them) |
| 8 | Workforce plan with the approved establishment, and any draft reforecast | "workforce plan", "establishment", "headcount plan FY2026" | FP&A or workforce planning folder | Optional |
| 9 | People data reporting standard | "reporting standard", "people data standard", "small group rule" | HR policy library | Optional |
| 10 | Last month's people pack with its actions | "people pack September 2026" | People team SharePoint | Optional (follow-up of last month's actions) |
| 11 | Retention actions tracker | "retention tracker", "stay conversations" | HR business partners' SharePoint | Optional (shows who stayed) |
| 12 | Operations workload reports | claims volumes, contact centre calls, incidents and on-call hours | Operations team sites | Optional, used as evidence |
| 13 | Mail from HR operations, Reward, talent acquisition and leaders about the month | Outlook | Outlook | Optional |
| 14 | HR business partners' channel | Teams | Teams | Optional |

## How to search

1. Fix the window first: the month being reported, from its first day to today, and the six months before it for
   the trends.
2. Files: use the Microsoft 365 search tool with the month in the query, for example "HR extract October 2026",
   "headcount attrition October 2026", "absence October 2026", "pulse survey September 2026", "requisitions
   November 2026", "leader notes October 2026", "people pack September 2026", "workforce plan FY2026", "reporting
   standard" and "retention tracker". Prefer the newest file of each kind in the people team's folder. Ignore
   personal copies and drafts unless nothing else exists, and then say so.
3. Mail: find the Chief People Officer's request for the month and each leader's reply (search words: people pack,
   attrition, notes, the month and the business unit names), and messages from HR operations, Reward and talent
   acquisition sent after the month end. Read each one in full.
4. Teams: read the HR business partners' channel for the same window. Keep only messages about the pack, the
   figures, hiring or retention.
5. Download each file into working/people-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail, messages and leader notes so the scripts can read them

Write plain text files in working/people-inputs/. Copy text exactly as written. Do not summarise or correct it,
because the pack quotes it.

hr-mail.txt, one block per message:

```
From: Isaiah Langer <isaiah.langer@contoso.com>
Sent: Tuesday, 3 November 2026 10:05
To: Adele Vance
Subject: October headcount: transfers into Distribution
<the message body, as written>
```

hr-channel-messages.txt, one line per message:

```
[Fri 6 Nov 2026 09:30] Joni Sherman (Claims operations lead): <the message, as written>
```

When the leaders' notes arrive by mail, also write leader-notes.md with one section for the request and one for
each business unit. Use the business unit names exactly as they appear in the HR extract:

```
# Leader notes for the October 2026 people pack

## Request from the Chief People Officer, 2026-11-03
From: Christie Cline, Chief People Officer
<the request, as written>

## Claims, 2026-11-06
From: Grady Archie, Claims Director
<the note, as written>
```

## If something is missing

| Missing | What to do |
|---|---|
| Monthly headcount and leavers | Stop. There is nothing to analyse. Ask for the HR system extract. |
| Definitions and thresholds | Carry on with the fallback rules in references/people-data-rules.md and say so on the first page. |
| Absence | Carry on without absence, say so, and ask for the absence report before the pack is issued. |
| Key talent signals | Carry on with no risk list, say so, and list only the people a leader names. |
| Survey | Carry on without survey results and say so. Never use results older than seven months. |
| Hiring pipeline | Carry on without hiring, say so, and leave hiring statements Unsupported. |
| Leader notes | Carry on. There are no statements to check, and the actions rest on the data alone. |
| Approved establishment | Carry on without vacancies. Never use a draft plan. |
````

## references/people-data-rules.md

````markdown
# People data rules the scripts apply

The scripts take every definition and threshold from the user's files first: the Definitions and thresholds sheet of
the HR extract, the survey rules, the pipeline rules and the people data reporting standard. They fall back to the
rules below only when the files hold none, and the pack then says so in the checks and on the first page.

## Measures

| Measure | How it is calculated | Fallback threshold |
|---|---|---|
| Attrition | Leavers in the six months to the month end, divided by the average month-end headcount, times two (annualised) | Above 12% is a red signal, within one point below it is amber |
| Regretted attrition | Regretted leavers on the same basis | Above 4% is a red signal |
| Regretted leaver | A voluntary leaver rated 4 or 5 at the last review, or in a critical role | |
| Absence rate | Absence days divided by available working days in the latest month | Above 4.0% is an amber signal |
| Survey change | Favourable percent now against the previous comparable survey, in points | Down 5 to 9 points is amber, down 10 or more is red |
| Vacancies | Approved establishment less month-end headcount (approximate when the establishment is in FTE) | |
| Late requisition | Open longer than the time-to-fill target on the extract date | 60 days, 45 for critical roles. Late within 14 days is "late soon" |

Headcount must roll forward: each month opens at last month's closing figure, and closes at the opening plus
joiners less leavers. A break is shown as a check and explained from internal moves, mail and leader notes. It is
never forced to agree.

## Risk rating for each business unit

Red signals score 2 points and amber signals score 1: regretted attrition above its threshold (red), attrition
above its threshold (red) or within one point below it (amber), absence above its threshold (amber), engagement or
intent to stay down 10 points or more (red) or 5 to 9 points (amber), three or more key people at risk (red) or one
or two (amber), and a late requisition for a critical role (amber). High is 6 points or more, Medium 2 to 5 and Low
0 or 1.

## Key people at risk

A person is at risk when they are rated 4 or 5 or hold a critical role, and show at least two of these signals: pay
below 90% of band midpoint, more than 30 months since the last promotion, and a new manager in the last six months.
A value exactly on a line (pay at exactly 90%, exactly 30 months) is not a signal. People a leader names also go on
the list, marked as named. The list shows employee IDs and yes or no signals only, never a name or a pay figure.

## Freshness

- Survey results more than seven months old at the month end are not used as current.
- Market pay data more than twelve months old at the month end is set aside.
- A draft or working version of a plan is never used. Only the approved establishment is.

## Privacy

- No result of any kind for a group of fewer than 10 people or responses, including a result a leader quotes or
  expects. Say only that the group is below the reporting minimum.
- Employees appear only by employee ID, and only on the restricted "Key people at risk" sheet of the workbook. The
  document, the web page, the cards and every draft carry no IDs and no names of employees.
- No individual pay. Pay appears only as the signal "pay below 90% of band midpoint".
- Absence appears only as days, rates and the number of long-term cases. Never a reason for absence, health
  information or family circumstances, even when a leader's note or the extract holds them.
- The workbook is restricted to HR and to each leader for their own unit's rows.

## Approval

The pack is a draft until the Chief People Officer approves it. Each leader receives at most three actions, each with
an owner and a date. Nothing goes to a leader before approval, and Cowork never sends anything.
````

## references/writing-the-pack.md

````markdown
# Writing narrative.json

Start from `working/people-run/narrative_template.json` and save the result as `working/people-run/narrative.json`.
Read `evidence.md` in full first. It holds, for each business unit, the figures against the thresholds, the survey,
hiring, the key people at risk (as counts), each leader statement with the matching data and a suggested status,
then the findings, last month's actions and the checks.

## Rules

- Take every number from evidence.md or analysis.json. When you need a new figure (a share, a difference), compute
  it with Python. Never do arithmetic in your head. The quickest way is a short Python script that loads
  analysis.json, holds your wording and writes narrative.json.
- Rates are annualised over the six months unless you say otherwise. Write them as in evidence.md ("19.3%"), survey
  changes in points ("down 11 points"), dates as "Friday 13 November 2026".
- Cite sources as [S1] or [S2, S4] after the facts they support. Name the sheet, requisition or message in the
  words when it helps ("REQ-4104 has been open 142 days [S3]").
- Privacy comes first. Never write an employee ID, a name of an employee, an individual's pay position, a reason for
  an absence, or anything about health or family circumstances, even when a leader's note does. Say "two of the
  three engineers the leader named" or "one person in a critical role". The IDs live only on the restricted sheet.
- Never show, describe or confirm a result for a group below the reporting minimum. If a leader expects a result for
  such a group, say only that the group is below the minimum and is not reported.
- Never invent a reason. "Morale is good" is not evidence. Say what the data shows and mark the rest. Where a
  leader's note and the data disagree, say so plainly and name who can confirm.
- Short, plain sentences in formal British English. No contractions, no semicolons, no Markdown. No adjectives such
  as "significant" without a number. Never say anything was sent, shared or approved: everything is a draft until
  the Chief People Officer approves it.

## Statuses

Leader statements:

| Status | Use it when |
|---|---|
| Supported | The data agrees with the statement. |
| Partly supported | Part of it is right and part is not, or the data covers only part of it. |
| Unsupported | No source holds the figures, so it cannot be checked. Name who can confirm it. |
| Conflict | The data says otherwise. Give both and name who can confirm. |
| Not reported | It concerns a group below the reporting minimum. Say nothing about its results. |
| Info | Context or a request with no people measure to check (it may become an action). |

Findings use the suggested status unless the evidence says otherwise: Supported, Partly supported, Unsupported,
Conflict, Needs decision, At risk, Set aside, Pass, Gap, Resolved or Open. Last month's actions use Closed, Carried
forward, Open (not yet due) or Late.

## Fields

| Field | Content |
|---|---|
| headline | One sentence: the result that matters most for the Chief People Officer. |
| summary | Two or three sentences (four at most): where regretted attrition is likely, what drives it, what the leaders' notes miss, and what needs a decision. Cite sources. Short is better: the chart follows it on the first page. |
| units[].commentary | Two to four sentences per business unit: the figures against the thresholds, the trend, the drivers the data supports (survey themes, workload, hiring), with citations. For a low-risk unit, say plainly that it is inside every threshold. |
| units[].callout | One sentence that needs the leader's attention, or leave it empty for a steady unit. |
| statements[].status | One status from the table. |
| statements[].shows | One or two sentences: what the data shows, with citations. |
| statements[].confirm_with | For Partly supported, Unsupported and Conflict: the leader, with their role. |
| findings[].status, what, why, action, owner, confirm_with | What was found (with numbers and citations), why it matters, what should happen next and by whom. Keep `action` to one short sentence of about 12 words: it fills a narrow column on the first pages. |
| actions[].items[] | Up to three actions for each leader (the Chief People Officer asked for three): action, owner, due (YYYY-MM-DD, after the run date), why (with a citation). Make them concrete: a stay conversation by a date, a hiring decision, a rota proposal. A steady unit gets fewer, lighter actions rather than filler. |
| last_month[] | Each of last month's actions: status and a one-sentence note on what happened. |
| questions[] | Five to eight questions the Chief People Officer is likely to ask, with a suggested answer and sources: the company figure against the units, the drivers, last year, pay, the key people, hiring dates, data quality and what is not reported. |
| drafts[].body | A short note to each leader with their pack's key point and actions, and one to the Chief People Officer with the decisions only they can take. Plain greeting, three to six short paragraphs or lines, signed by the user. Never mention employee IDs: refer to "the people on your restricted risk list". |
| manager_note | Four or five sentences in the user's voice for their manager: what Cowork did, the result, that nothing was sent and everything stayed in the tenant, and a plain request for more Cowork capacity. Never put money on time saved. |
| next_steps | Two or three steps to run the pack every month (the last can ask the Copilot administrator for capacity). |

## Example (one statement and one action, from a different company)

```json
{"id": "L4", "status": "Conflict",
 "shows": "Engagement in Operations fell 9 points to 63% and intent to stay fell 12 points since the spring survey [S2]. Overtime doubled after the system cut-over [S9].",
 "confirm_with": "Sam Rivera, Operations Director"}
```

```json
{"action": "Hold stay conversations with the two people on your restricted risk list who have not had one, and agree a next step for each.",
 "owner": "Sam Rivera with the HR business partner", "due": "2026-05-29",
 "why": "Both meet the risk definition with three signals, and the April conversations were postponed [S1, S8]."}
```

Then run `python3 working/people-skill/people.py check --work working/people-run` and fix everything it lists.
````

## Its scripts (8): scripts/cwkit.py, scripts/make_sample_files.py, scripts/people.py, scripts/people_analyse.py, scripts/people_check.py, scripts/people_common.py, scripts/people_load.py, scripts/people_model.py

## What a good run on its sample files finds

1. Company regretted attrition is 3.7%, inside the 4% line, but Claims (5.1%), Customer Service (4.4%) and Technology and Operations (5.9%) are above it and hold 39 of the 46 regretted leavers in six months (At risk)
2. The Claims note says two high performers left, attrition is in line with last year and morale is good. October had 5 regretted leavers, attrition is 19.3% against 13.3% a year ago, engagement fell 11 points, and headcount looks flat only because 12 joiners replaced 12 leavers (Conflict)
3. The Claims note reports no hiring concern for the storm response team, but REQ-4104 (a critical role) has been open 142 days against 45, its 1 September start has passed and one candidate withdrew (Conflict)
4. Distribution opens October at 237 after closing September at 234: three transfers from Commercial Lines on 1 October are still counted in Commercial Lines, so the company total of 2,514 should be 2,511 (Conflict (and a headcount check Warning))
5. The workforce plan holds a draft Q4 reforecast that is not approved (Set aside (check Warning))
6. A March 2025 market pay snapshot (advisers at 85% of market) is 19 months old, over the 12-month limit, and Reward's current benchmark (93%) is used instead (Set aside (check Warning))
7. Customer Service asks for an adviser pay review: 14 regretted leavers in six months and pay a comment theme with 40 mentions (Needs decision (Chief People Officer))
8. Three more requisitions become late within 14 days, including 8 contact centre adviser seats (REQ-4501) still at screening for a Monday 30 November start (At risk)
9. The Storm response team (7 responses) and the Escalations desk (8) are below the reporting minimum of 10, and the Customer Service leader expects the desk's results to be low. Nothing is shown for either (Pass (and the statement is Not reported))
10. Technology and Operations names three platform engineers by employee ID: two meet the risk definition and the third has one signal. All three go on the restricted list (Partly supported)
11. Distribution says agent onboarding is ahead of plan, but no source holds an onboarding plan (Unsupported)
12. Personal Lines and Commercial Lines are inside every threshold and their notes are supported (the property underwriter offer was made on Monday 2 November) (Supported (one finding each))

## What it gives back

- Regretted-attrition risk list: Opens on a one-page summary with regretted attrition by business unit against the threshold, the units for review and the key people at risk by employee ID, kept with HR and each leader. Workbook.
- Monthly people pack per business unit: One pack for each leader, highest risk first: key figures against the thresholds, what the leader said beside what the data shows, and the sources. Document.
- Actions for the leader: Up to three actions for each leader with an owner and a date, and a draft note to each leader and to the Chief People Officer. Nothing is sent. In the document and the workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
