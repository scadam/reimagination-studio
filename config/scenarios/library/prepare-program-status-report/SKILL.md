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
