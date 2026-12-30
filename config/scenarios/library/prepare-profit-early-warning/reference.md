# Packaged skill: prepare-profit-early-warning

Scenario page: "Help me catch profit risks early on my projects" (Engineering, construction and real estate; Project commercial manager).

## SKILL.md

````markdown
---
name: prepare-profit-early-warning
description: |
  Prepares the monthly profit early-warning report for a project commercial manager. Freezes the month's cost
  reports and registers, reconciles non-recoverable cost by project and cost code with the recoverability workbook,
  variations, client letters, subcontract statements and site reports, flags the projects whose non-recoverable cost
  is increasing, works out the recovery route and notice deadline for each cost, and drafts recovery actions with
  owners, questions for the project teams and messages that are never sent. Delivers an Excel workbook that opens on
  a visual summary, a Word report and a one-page web summary. Use when asked to "help me catch profit risks early on
  my projects", "prepare the monthly profit early-warning report", "which projects show increasing non-recoverable
  cost, and what is driving it?", "flag the notice deadlines on my projects" or "draft recovery actions for each
  warning". Do NOT use for answering one profit question, changing a classification or provision, posting to the
  cost system, or sending notices to clients or subcontractors.
metadata:
  category: analysis
  icon: Warning
  version: "1.0.0"
---

# Monthly profit early-warning report

## Overview

This skill helps a project commercial manager catch profit risks while the cost can still be recovered. Cowork
freezes the inputs, reconciles the changes, flags the early warnings and drafts the brief. The commercial manager
stays in charge: they choose the information, the financial controller agrees the treatment of each cost and the
operations director decides every recovery action. Scripts in `scripts/` do every calculation and build every file,
so no amount or date is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you
are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The month-end cost reports are in and the profit review is coming up.
- A project's non-recoverable cost has jumped and the user wants to know what drives it and what can be recovered.
- The operations director asks which notice deadlines fall this month.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Answering one question about one project's profit. This skill reviews the whole portfolio.
- Changing a classification, a provision or the forecast. The financial controller decides treatment.
- Posting to the cost system, or sending notices, claims or back-charges. The drafts stay drafts.

## Quick start

```
User: "Help me catch profit risks early on my projects"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/pew-inputs/
3. Freezes the inputs       pew.py load
4. Reconciles changes       pew.py analyse
5. Flags early warnings     read evidence.md, write the warnings into narrative.json
6. Drafts the brief         finish narrative.json, pew.py check, pew.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-profit-early-warning; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-profit-early-warning 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-profit-early-warning 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/pew-skill/`. The references are in `$D/references/`.
2. Check that `pew.py`, `pew_load.py`, `pew_analyse.py`, `pew_build.py`, `pew_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Freezes the
   inputs", "Reconciles changes", "Flags early warnings", "Drafts the brief". Move each to in progress and completed
   as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Construction, September 2026 month-end. Your own files are
     not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this month's cost reports, the variation and recoverability registers,
     subcontract statements, site reports and the contract notice register, and show you what I find before I use
     it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/pew-inputs/

- Sample files: run `python3 working/pew-skill/pew.py sample --out working/pew-inputs`. Tell the user these are 11
  made-up sources that stand in for what a commercial manager uses at month end (the project cost system and finance
  signal register, the commercial management system, the subcontract and payment system, site diaries, the contract
  and notice register, the commercial procedure, last month's report, Outlook and Teams), plus a guide that answers
  anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/pew-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Freeze the inputs (task "Freezes the inputs")

1. Run `python3 working/pew-skill/pew.py load --in working/pew-inputs --work working/pew-run`.
2. Tell the user in three to five short lines what you found: the company and the reporting period with its
   comparison, the run date, which file plays which part, the increase rule and where it comes from, anything set
   aside and why (a draft re-forecast, a guide, a duplicate), and a report dated before the period end.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The period is unclear: ask, then re-run load with `--period YYYY-MM`.
   - The run date is unclear (deadlines are counted from it): ask, then re-run load with `--as-of YYYY-MM-DD`.
   - No file names the operations director or the financial controller: ask for the names (the user may skip),
     then re-run load with `--ops-director "<name>"` and `--controller "<name>"`.
   If load ends with exit code 2, the cost reports are missing: say what is needed and stop.

## Step 4: Reconcile the changes (task "Reconciles changes")

1. Run `python3 working/pew-skill/pew.py analyse --work working/pew-run`.
2. Tell the user in one or two lines what the reconciliation shows, for example: "Recognised gross profit
   recomputes for all 10 projects. The recoverability workbook disagrees with the cost report on one cost code, and
   P-109 is left out because its report is dated 24 September."
3. If it ends with exit code 2, no usable cost report was found. Stop, show what is missing and wait for the user.

## Step 5: Flag the early warnings (task "Flags early warnings")

1. Tell the user in one or two lines which projects carry a warning and which deadline cannot wait, for example:
   "3 of 10 projects carry a warning. The window to notify the client on P-103 closes today."
2. Read `working/pew-run/evidence.md` in full.
3. Copy `narrative_template.json` to `narrative.json` and write the warnings, following
   `references/writing-the-report.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on) and names the cost code, notice, letter or message behind it.
   - Keep the finding ids, titles and statuses. Write why each finding matters now and what to do, by whom.
   - Write a note for each project listed: what drives its non-recoverable cost, the route to recover each part,
     and the deadline.
   - Write one direct question for each team question, to the person named.
   - Keep personal details out: no employee IDs, no health details, no individual pay. Cost totals only.
   `references/early-warning-rules.md` explains the periods, the rule, the routes, the deadlines and the levels.

## Step 6: Draft the brief and save (task "Drafts the brief")

1. Finish `narrative.json`: close or carry forward each of last month's actions with the evidence, write five to
   seven questions the operations director or financial controller is likely to ask with suggested answers, the
   drafts listed under "Drafts to write" in evidence.md (never sent), the headline, the summary and a short note the
   user can send to their manager.
2. Run `python3 working/pew-skill/pew.py check --work working/pew-run` and fix everything it lists.
3. Run:
   `python3 working/pew-skill/pew.py build --work working/pew-run --out working/pew-out --preparer "<user name and role>" --reviewer "<operations director, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Project commercial manager").
   The reviewer is the operations director named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/pew-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/pew-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the decision that cannot wait and who
   takes it, which file to open first (the workbook opens on its Summary sheet), that the report is for the profit
   review and the web page is the one to share with a manager. Offer one next step, such as putting the drafts in
   the user's Outlook drafts folder (only when they work on their own data, and never sent) or running the report
   again when a missing period-end report arrives.

## Output

- **Early-warning workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of how
  non-recoverable cost moved by cost code, every project with its warning level, the checks, how to read the
  workbook and links to every sheet. Then Projects, Findings, Recovery actions (owner, due date, working days left),
  Cost code drivers (cost report against recoverability workbook, route and deadline), Non-recoverable trend, Profit
  and margin (recognised profit recomputed, margin at completion), Variations and claims, Subcontract accounts
  (back-charges and security), Team questions, Frozen inputs (file fingerprints), Checks, Questions and open items,
  Drafts (not sent) and Sources.
- **Profit early-warning report (Word).** Key figures and the result in brief, the findings at a glance, the
  projects with a warning and what drives them, the route to recover each cost with its deadline, recovery actions
  and owners, questions for the project team, what the portfolio total hides, projects left out or on watch,
  findings in detail, questions to expect, last month's actions, the drafts (not sent), how the report was prepared,
  sources and an approval block for the financial controller and the operations director.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the user
  can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a notice, a claim, a back-charge or a message, never post to the cost system, and never
  change a classification, a forecast or a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Use only cost reports dated at the period end and signals that are reviewed or validated. Report anything else as
  not assessed, and say why.
- Never use a draft re-forecast or a superseded file, and say which file was set aside.
- Never invent an amount, a date, a route, a reason or a person. Mark what is not supported and name who can confirm
  it.
- Keep personal details out of every output: no employee IDs, no health or injury details, no individual pay or
  rates. Cost totals only.
- The financial controller decides treatment and the operations director decides recovery. The report is a draft
  until they approve it. Say so.
- Numbers come from the scripts. Do not copy figures from last month's report.

## Example

**Request:** "Help me catch profit risks early on my projects" with the sample files.

**Result** (check values for the sample, never copy them into a report): 3 of 10 projects carry an early warning
for September 2026: P-101 Riverside, P-102 Eastgate and P-103 Hillview, whose non-recoverable cost rose US$300K to
US$795K, two months running. US$735K of it still has a recovery route. The window to notify Tailspin Education Trust
of the late asbestos survey behind P-103's night shifts (US$120K) closes today, Monday 12 October 2026, and the
project manager's verbal agreement is unsupported. Relecloud Health Trust will value variation V-101-07 at US$150K
unless the breakdown arrives by Friday 16 October, with US$210K of cost pending. The facade rework and protection on
P-101 (US$350K) can be back-charged to Fabrikam Cladding before the 28 October certificate, but no amount has been
raised. The crane standing time on P-102 (US$60K) is missing from the Tailspin Steel back-charge, notice due Friday
23 October, and the replacement steel (US$205K) is classed non-recoverable while its back-charge is open with only
US$95K of security. The facade rework is US$260K in the cost report but US$225K in the recoverability workbook, which
matches a draft re-forecast that was set aside. P-109 is left out because its report is dated 24 September.
Recognised profit rose US$494K while the forecast margin at completion fell US$1,550K. P-105 recovered US$15K by a
credit note. Personal details in two messages are kept out. With only the app's four files, the same three projects
carry a warning and the same conflict, gap and back-charge questions appear, but no deadline can be worked out
because the notice periods are not in those files.
````

## references/early-warning-rules.md

````markdown
# How the scripts decide: periods, the increase rule, routes, deadlines and warning levels

Read this when the user asks why a project got its warning level, or when a result looks wrong on their own files.
Every rule below is applied by `pew_analyse.py`. Where the user's files state a rule (the data dictionary, the
commercial procedure or the contract register), the files win and the report cites them.

## Periods and evidence

- The reporting period is the latest period in the cost reports. The comparison period is the month before, and the
  month before that gives the trend. The user can set the period with `load --period YYYY-MM`.
- A cost report is used for the period end only when its source date is on or after the last day of the period. An
  earlier extract leaves the project "Not assessed". Its figures appear in the evidence only as an early extract.
- Only signals with the status Reviewed or Validated count. A signal awaiting review is listed and not used.
- Files whose name or title says draft, superseded or not approved are set aside, with the reason. So are
  duplicates and the guide to the sample files.
- The run date is the latest evidence date in the files (a report, a register, a message), or `load --as-of`.

## The increase rule

Taken from the data dictionary row "Increasing", else from the procedure, else the usual rule: non-recoverable cost
is increasing when it has risen in two consecutive periods, or by more than US$50K or 10% in one period. A rise from
zero is measured by the amount, never as a percentage.

## Reconciliation

- Recognised gross profit is recomputed as cost to date divided by forecast final cost, times contract value less
  forecast final cost, and must agree within the tolerance (US$1K unless the procedure says otherwise).
- The cost report and the recoverability workbook must agree for each cost code within the tolerance. When they do
  not, the scripts show both and test which one adds up to the project's non-recoverable cost.
- The cost codes classed non-recoverable must add up to each project's non-recoverable cost.
- Every non-recoverable classification needs a reference. A site report on its own is a weak reference.

## Recovery routes, tested in this order

1. Pending: the cost waits on a variation. It is at risk when the client has asked for something that is still
   outstanding, has set a date ("unless we receive ... by ..."), or has not responded for 28 days.
2. Part recovered: the reference cites a credit note or a recovery.
3. Contra-charge notified: a notice to a subcontractor names the cost code. When no amount has been raised, it is
   due before the subcontractor's next payment certificate.
4. Back-charge raised: the subcontract statement shows a back-charge for the cost. The security is the certified
   but unpaid sum. Cost classed non-recoverable while a back-charge is open is a question of treatment.
5. Contra-charge possible: a subcontract of a matching trade on the same project, and either rework, a failed
   inspection or a defect, or cost after the subcontract was terminated. Notice is due within the contra-charge
   period of the contract register (42 days unless stated) from the first linked site event.
6. Client notice possible: no reference, and a linked site event points to the client (the client's late survey,
   information, drawings, instruction or access). Notice is due within the client notice period (56 days unless
   stated) from the first linked site event, which is the cautious date.
7. No other route: the client rejected the claim and nothing else is found. The financial controller agrees the
   treatment.

A cost is linked to site events and subcontracts by shared words in its description (with a few synonyms, such as
night shifts for out-of-hours working). Cost codes that rest on the same client letter share the best route.

## Warning levels

| Level | When |
|---|---|
| Act now | The increase rule is met and a recovery deadline falls within five working days of the run date, or has passed. |
| Review | The increase rule is met. |
| Not assessed | No cost report dated at the period end. |
| Watch | The forecast margin at completion fell by more than 10% in the month, or recognised gross profit fell with no reviewed signal. |
| Clear | None of the above. |

Projects are ranked by level, then by non-recoverable cost. Working days are Monday to Friday. Public holidays are
not known to the scripts, so a deadline near a holiday should be confirmed.

## Values shown

- Non-recoverable cost on the projects with a warning, and its rise in the month.
- With a recovery route found: the non-recoverable cost on those projects whose route is notified, raised or still
  possible, leaving out any route whose notice deadline has passed. It is a route, never a forecast of what will be
  recovered.
- Pending cost at risk: pending cost whose variation is at risk.
- Fall in margin at completion: the change in contract value less forecast final cost across the projects with a
  period-end report, set against the change in recognised gross profit.

## Who decides

The financial controller decides treatment: classification, recognition and provisions. The operations director
decides recovery: notices, claims, contra-charges and escalation. The project commercial manager prepares the report
and the drafts. Nothing is sent until the decider agrees.
````

## references/finding-sources.md

````markdown
# Finding the information for the profit early-warning report

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large contractor uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Monthly project cost reports: contract value, cost to date, forecast final cost, recognised gross profit, non-recoverable cost and source date, by project and period, with the cost-code detail | "cost report", "CVR", "cost value reconciliation", "project cost report", "month-end cost" | Month-end folder in SharePoint or Teams Files, exported from the ERP project cost system | Required |
| 2 | Finance signal register and data dictionary | "signal register", "early-warning signals", "data dictionary" | Finance or commercial SharePoint site | Strongly advised (the dictionary holds the increase rule) |
| 3 | Recoverability workbook: each cost code classed Recoverable, Pending or Non-recoverable, with its reference | "recoverability", "risk and opportunity register", "CVR adjustments" | Commercial folder of each project | Strongly advised |
| 4 | Variation and claim register, with the client letters | "variation register", "change register", "claims log", "client letters" | Commercial management system or document control | Advised |
| 5 | Subcontract statements: value, certified, retention, paid, back-charges, status | "subcontract statement", "subcontract ledger", "payment certificates", "contra-charges" | Subcontract and payment system | Advised |
| 6 | Site reports and diaries: dated events on instructions, delays, inspections and out-of-hours working | "site diary", "site report", "weekly progress report" | Field management system or project site | Advised |
| 7 | Contract and notice register: notice periods per contract, and the log of notices issued | "contract register", "notice log", "notices issued" | Contract management system or a SharePoint list | Advised (without it no deadline can be worked out) |
| 8 | Commercial procedure for profit early warning | "commercial procedure", "profit early warning", "CVR procedure" | Document management system | Advised (warning levels and notice rules) |
| 9 | Last month's approved report | "profit early-warning report <previous month>" | Commercial SharePoint site | Optional (last month's actions) |
| 10 | Project team replies | Replies to the month-end queries | Outlook | Optional |
| 11 | Commercial team channel | Month-end and profit review messages | Teams | Optional |

## How to search

1. Fix the window first: the reporting month, from its first day to today.
2. Files: use the Microsoft 365 search tool with the month in the query, for example "cost report September 2026",
   "recoverability September 2026", "variation register", "subcontract statement September 2026", "site diary
   September 2026", "notice log", "commercial procedure profit early warning", "profit early-warning report August
   2026". Prefer the newest file of each kind in the month-end folder. Ignore personal copies and drafts unless
   nothing else exists, and then say so.
3. Mail: find the month-end queries to the project teams and their replies, and any client or subcontractor mail
   about variations, claims, back-charges or notices sent after the month closed. Read each message in full.
4. Teams: read the commercial or month-end channel for the same window. Keep only messages about the projects.
5. Download each file into working/pew-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each mail as an .eml file if the tool allows it. Otherwise write one Word or text file for mail and one for
Teams messages in working/pew-inputs/.

project-team-mail.txt, one block per message:

```
From: Isaiah Langer <isaiah.langer@contoso.com>
To: Aaron Reid <aaron.reid@contoso.com>
Sent: Wednesday, 7 October 2026 10:12
Subject: RE: September cost report queries
<the message body, as written>
```

commercial-channel-messages.txt, one line per message:

```
[Mon 5 Oct 2026 09:10] Christie Cline (Financial controller): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the report quotes it. The scripts remove personal
details (employee IDs, health information, individual pay) before anything is used.

## If something is missing

| Missing | What to do |
|---|---|
| Cost reports | Stop. There is nothing to analyse. Ask for them. |
| Data dictionary or procedure | Use the usual rule (up two periods running, or by more than 50 or 10% in one period) and say so. |
| Recoverability workbook | Carry on with the cost reports, say that no classification could be checked, and ask for it. |
| Notice register | Carry on, say that no deadline could be worked out, and ask the commercial team for the notice periods. |
| A project's period-end report | Report the project as not assessed, never use an early extract for the period end. |
| Explanations from the project teams | Mark the point as a question for the project team and name who can answer it. |
````

## references/writing-the-report.md

````markdown
# Writing narrative.json for the profit early-warning report

Start from working/pew-run/narrative_template.json and save the result as working/pew-run/narrative.json. Read
evidence.md in full first. It lists the run, the rules, every project with a warning and its cost codes, the site
events, notices, subcontracts and messages behind each cost, the findings with their facts, the recovery actions,
the gaps for the project teams, last month's actions and the drafts to write.

## Rules

- Take every number from evidence.md or analysis.json. When you need a new figure (a share, a sum, a difference),
  compute it with Python and check that the result appears in the evidence, or leave it out. Never do arithmetic in
  your head.
- Amounts are US dollars in thousands, written as US$410K. Write dates as "Monday 12 October 2026".
- Cite the source of each fact as [S1] or [S2, S5], with the ids from evidence.md.
- Keep the finding ids, titles and statuses exactly as in the template. The scripts set them from the evidence.
- A forecast final cost is the project team's forecast, never a fact. Say "the project team forecasts".
- Never invent a reason, a route, a date or a person. If the evidence does not show why a cost arose or whether it
  can be recovered, say so and ask the project team.
- Say plainly where sources disagree (the cost report and the recoverability workbook) and which one ties to the
  totals.
- Treatment (classification, recognition, provisions) belongs to the financial controller. Recovery (notices,
  claims, contra-charges, escalation) belongs to the operations director. Write "for the operations director to
  decide", never "we will".
- Nothing is sent. Never write that a notice or message was sent, approved or agreed by Cowork.
- Personal details stay out: no employee IDs, no health or injury details, no individual pay, rates or hours.
  Use cost totals only.
- Formal British English, short full sentences, no contractions, no semicolons, no Markdown, no exclamation marks.
  No adjectives such as "significant" without a number.

## Fields

| Field | Content |
|---|---|
| headline | One sentence of at most 300 characters: how many projects carry a warning, their non-recoverable cost and its rise, and the most urgent deadline. |
| summary | Three or four sentences: the projects with a warning and what drives them, the cost that still has a recovery route, what the portfolio total hides, and what was left out and why. Cite sources. |
| findings[].why | One or two sentences: why it matters now, in money and time (the deadline, the security, the effect on the margin). |
| findings[].action | One or two sentences: what to do next, by whom and by when, using the owner and due date from evidence.md. For a decision, name who decides. |
| project_notes[].note | Two to four sentences for each project listed: what is driving the non-recoverable cost (the cost codes and their movement), the route to recover each part, and the deadline. For a project not assessed or on watch, say why and what is needed. |
| previous_actions[] | Each of last month's actions: status "Closed" or "Carried forward", and a note of one sentence on what the evidence shows, with its source. |
| team_questions[].question | One direct question for the person named, ending with a question mark. Ask for a document, a date or a fact, never for an opinion. |
| questions[] | Five to seven questions the operations director or the financial controller is likely to ask at the profit review, each with a suggested answer from the evidence and its sources. Cover the most urgent deadline, the cost with no route, the treatment questions, the project left out and what the portfolio total hides. |
| drafts[] | Keep to, cc and purpose. Write a subject and a short body for each. The decision note to the operations director lists the decisions with their deadlines, soonest first. The note to the financial controller lists the treatment points. The message to the project teams asks the team questions, one block per project, with a reply date before the profit review. A draft notice to a client states the event, its date, the clause, the cost so far and that records follow, for the operations director to approve. Sign as the user. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never present time saved as money. |

## Status words (set by the scripts, explained here)

| Status | Meaning |
|---|---|
| Unsupported | The cost or the claim about it rests on nothing in writing, such as a verbal agreement. |
| At risk | A recovery route exists but a deadline is close or a client request is outstanding. |
| Needs decision | A route exists and someone with authority must decide: the operations director on recovery, the financial controller on treatment. |
| Conflict | Two sources give different figures for the same cost. |
| Gap | The evidence needed for the period end is missing, so the project is left out. |
| Open | A route may exist, but the files hold no notice or deadline. |
| Watch | A pattern to watch, such as profit rising in total while the margin falls. |
| Resolved | Cost was recovered and two sources confirm it. |
| Pass | A clean result that needs no action. |

Warning levels for projects: Act now (the increase rule is met and a recovery deadline falls within five working
days, or has passed), Review (the rule is met), Not assessed (no period-end report), Watch (margin or profit falling
without the rule being met) and Clear.

## Example (one project note and one finding, from a different company)

```json
{
  "project_notes": [{"project": "J-204", "note": "Non-recoverable cost on the Harbour Wall Repair rose US$85K to US$240K, two months running [S1]. Diver standby time drives US$60K of the rise after the client's late possession of the berth [S1, S4]. No notice has gone to the client, and the 56-day window closes on Friday 6 November 2026 [S5]. The other US$25K is concrete rework that the supplier has accepted [S3]."}],
  "findings": [{"id": "F2", "status": "At risk", "title": "...", "why": "If no notice reaches the client by Friday 6 November 2026, the US$60K of standby time stays with the company and the forecast margin falls by the same amount [S5].", "action": "Kat Larsson, the quantity surveyor, prepares the notice with the diving logs by Wednesday 4 November 2026, for the operations director to decide."}]
}
```

Then run `python3 working/pew-skill/pew.py check --work working/pew-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/pew.py, scripts/pew_analyse.py, scripts/pew_build.py, scripts/pew_common.py, scripts/pew_load.py

## What a good run on its sample files finds

1. P-103 Hillview night shifts: US$120K of out-of-hours working has no instruction or reference, the project manager relies on a verbal assurance, and the 56-day window to notify Tailspin Education Trust of the late asbestos survey closes on the run date, Monday 12 October 2026 (Unsupported (project: Act now))
2. P-101 Riverside variation V-101-07: the client will assess it at US$150K rather than the US$260K quoted unless the breakdown arrives by Friday 16 October 2026, with US$210K of cost pending (At risk (project: Act now))
3. P-101 facade rework and temporary protection (US$350K): the client rejected the claim, but the fixings were out of tolerance and a contra-charge notice went to Fabrikam Cladding on 20 August. No amount has been raised before the certificate of 28 October (Needs decision)
4. P-101 facade rework is US$260K in the cost report but US$225K in the recoverability workbook. The cost report figure ties to the project's US$410K, and the US$225K matches the draft re-forecast (Conflict)
5. P-102 Eastgate crane standing time (US$60K) is missing from the Tailspin Steel back-charge, and the contra-charge notice is due on Friday 23 October 2026 (At risk (project: Review))
6. P-102 replacement steel erection (US$205K) is classed as non-recoverable while its back-charge is open, with only US$95K of retention as security (Needs decision)
7. P-109 Seaview's report was extracted on 24 September, before the period end, and its signal is awaiting review, so the project is left out (Gap (project: Not assessed))
8. Recognised gross profit rose US$494K while the project teams' forecast margin at completion fell US$1,550K (Watch)
9. P-105 Northpoint non-recoverable cost fell US$15K after credit note CN-0912, confirmed by the subcontract statement and the site report (Resolved)
10. Six projects do not meet the increase rule, and recognised gross profit recomputes for all ten projects (Pass)
11. The draft P-101 re-forecast is set aside because the project director has not approved it (Check: Pass)
12. Employee IDs, individual pay rates and an injury in the night-shift timesheets and a Teams post are kept out of every output (Check: Pass)

## What it gives back

- Early-warning workbook: Opens on a one-page summary with every project's warning, a chart of what moved and the checks. Workbook.
- Profit early-warning report: Findings with sources, recovery actions and owners, questions for the project team and an approval block. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
