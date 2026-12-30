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
