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
