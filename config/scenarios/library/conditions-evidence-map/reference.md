# Packaged skill: conditions-evidence-map

Scenario page: "Help me with my approval conditions compliance report" (Manufacturing; Environmental approvals specialist (mining)).

## SKILL.md

````markdown
---
name: conditions-evidence-map
description: |
  Prepares the evidence-mapped compliance assessment pack for one environmental approval and one reporting year,
  for an environmental approvals specialist. Maps every condition in the register to its evidence, checks every
  monitoring result against its limit, every series for missing results and every notice, report and dated
  obligation against its due date, proposes a status in the register's own terms, and drafts the compliance report
  in last year's layout with evidence per condition, the gaps and owner list, and unsent queries and regulator
  letters. Delivers an Excel workbook that opens on a visual summary, a Word report draft and a one-page web
  summary. Use when asked to "help me with my approval conditions compliance report", "prepare the compliance
  assessment pack for this approval", "which conditions have no evidence yet this year", "were all trigger
  exceedances reported in time", "map each condition to its evidence" or "draft the annual compliance report". Do
  NOT use for assessing a new regulation against policies and controls, collecting field data, or deciding a final
  compliance status or whether to notify the regulator.
metadata:
  category: risk
  icon: ClipboardTask
  version: "1.0.0"
---

# Approval conditions compliance report

## Overview

This skill helps an environmental approvals specialist prepare the annual compliance report for one approval.
Cowork reads the rules, maps every condition to its evidence, checks the dates and gaps, and drafts the pack. The
specialist stays in charge: they choose the information, the owners answer the queries, and the Head of environment
decides every status and signs the report. Scripts in `scripts/` do every check and build every file, so no count,
date or status is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are
about to do and why in one sentence at each step, and keep messages short.

## When to use

- The reporting year has ended and the annual compliance report is due to the regulator.
- A readiness review is wanted before a regulator's audit, or part way through the year.
- The specialist asks which conditions have no evidence yet, or whether every exceedance was reported in time.
- A management plan was revised and the conditions it supports have to be checked again.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Assessing a new or changed regulation against policies and controls (use impact-assessment-pack).
- More than one approval or site in one run. Run the pack once for each approval, with its own clock.
- Deciding a final status or whether an event must be notified. The Head of environment decides.
- Collecting field data, or changing an export, a register or the evidence index.

## Quick start

```
User: "Help me with my approval conditions compliance report"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/cem-inputs/
3. Reads the rules            cem.py load
4. Maps to evidence           cem.py analyse
5. Checks dates and gaps      read evidence.md, write narrative.json, cem.py check
6. Drafts the pack            cem.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/conditions-evidence-map; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/conditions-evidence-map 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name conditions-evidence-map 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/cem-skill/`. The references are in `$D/references/`.
2. Check that `cem.py`, `cem_load.py`, `cem_analyse.py`, `cem_build.py`, `cem_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   rules", "Maps to evidence", "Checks dates and gaps", "Drafts the pack". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Manufacturing, a quarry at Site North, for the reporting year
     ending 30 September 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the conditions register, the monitoring and incident exports, the
     evidence index, last year's report and the related mail and Teams messages, and show you what I find before I
     use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/cem-inputs/

- Sample files: run `python3 working/cem-skill/cem.py sample --out working/cem-inputs`. Tell the user these are 11
  made-up sources that stand in for what an approvals specialist uses (the conditions register, the monitoring,
  incident and clearing exports, the evidence index and correspondence register, last year's report, the
  regulator's guideline, the as-cleared survey, Outlook and Teams, and a draft left in the folder), plus a guide that
  answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/cem-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the rules (task "Reads the rules")

1. Run `python3 working/cem-skill/cem.py load --in working/cem-inputs --work working/cem-run`.
2. Tell the user in three to five short lines what you found: the approval and site, the reporting period, the
   deadline and who signs, how many conditions and status terms the register holds, which file plays which part, and
   anything set aside and why (a draft rolled forward from last year, an older register, a guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No reporting period: ask, then re-run load with `--period-from YYYY-MM-DD --period-to YYYY-MM-DD`.
   - No statutory deadline: ask, then re-run load with `--deadline YYYY-MM-DD`.
   - Files for more than one approval or site: ask which one, keep only its files and re-run load with
     `--approval "<name, reference>"`.
   - A check during the year rather than after it: ask whether this is the annual report or a readiness review, and
     pass `--purpose "Readiness review"` for the second.
   - The name of the person who signs, only if no file names one (`--signer "<name>"`). If the answer is a role,
     leave it out.
   With the sample files, the guide answers all of these, so do not ask. If load ends with exit code 2, a required
   source is missing: say which one and stop. Never list conditions from memory or from last year's report.

## Step 4: Map to evidence (task "Maps to evidence")

1. Run `python3 working/cem-skill/cem.py analyse --work working/cem-run`.
2. Tell the user in one or two lines how the conditions map, for example: "20 of 22 conditions rest on evidence on
   file. 15 are proposed as compliant, 5 are potential non-compliances, and C-09 and C-15 need evidence before
   sign-off."

## Step 5: Check dates and gaps (task "Checks dates and gaps")

1. Tell the user in one or two lines what the checks found: readings above a limit, results missing from a series,
   late notices or reports, evidence dated outside the year, plan revisions without evidence and dates already
   passed.
2. Read `working/cem-run/evidence.md` in full.
3. Write `working/cem-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-report.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on) and names the row, page, letter or message behind it.
   - Keep the proposed statuses and explain them by the rules in `references/compliance-rules.md`. The Head of
     environment decides.
   - For each condition that is not fully compliant, give the cause if the files give it, the corrective action,
     its owner and a date. Never invent a cause.
   - Write five to nine questions the Head of environment is likely to ask, with suggested answers and sources.
   - Draft one query for each gap, to the owner named in the register, asking for a reply by the date evidence.md
     gives, and the letters to the regulator for the Head of environment to sign. They are drafts and are never sent.
   - Cite incidents by id. Never copy an employee id, an injury or a first-aid detail.
4. Run `python3 working/cem-skill/cem.py check --work working/cem-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/cem-skill/cem.py build --work working/cem-run --out working/cem-out --preparer "<user name and role>" --reviewer "<Head of environment, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Environmental approvals
   specialist"). The reviewer is the Head of environment named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/cem-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/cem-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, what must be settled before sign-off
   and who decides, the reply-by date and the deadline, which file to open first (the workbook opens on its Summary
   sheet), and that the web page is the one to share with a manager. Offer one next step, such as putting the queries
   in the user's Outlook drafts folder (only when they work on their own data, and never sent) or running the pack
   again when the owners reply.

## Output

- **Conditions evidence workbook (Excel).** Opens on a Summary sheet: key figures (conditions evidenced, potential
  non-compliances, days to the deadline, records checked, queries and letters), the story, the proposed status by
  condition group, the items for review with their status and owner, the checks, how to read the workbook and links
  to every sheet. Then Evidence map (the audit table: every condition with its evidence, evidence date, assessment
  and owner), Findings, Gaps and owners, Monitoring results (every reading against its limit), Series counts (every
  required result, found or missing), Dated obligations (notices, reports and due dates), Plan revisions, Last
  year's actions, Status by group, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Compliance report draft (Word).** In last year's layout: key figures and the result in brief, the findings at a
  glance, status by condition group against last year, exceedances and notifications, the conditions that are not
  fully compliant with cause, corrective action, owner and date, other matters for the signer, last year's actions,
  the sign-off checklist, the status terms and the audit table, then questions to expect, open items, the drafts
  (not sent), how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the status by
  condition group, what Cowork did step by step, the items for review, how to read the files, the KPI this can move
  and a note the specialist can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, contact the regulator, lodge a report, or change a register, an export, the
  evidence index or a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- One approval and one reporting year per run. Never mix approvals, sites or periods.
- Never decide a final status or whether an event must be notified: propose it, show the evidence and name who
  decides.
- Never fill a gap in a monitoring series by averaging or by carrying a value forward. Show the gap.
- Never invent a number, a cause, a date, an owner or a source. A condition without cited evidence is "No evidence
  supplied", and an owner's statement without a document, record or receipt is a claim to confirm.
- Set aside drafts rolled forward from last year and older versions, and say so. Statuses come from this year's
  evidence, never from last year's report.
- Keep personal details out of every output: cite incidents by id, never an employee id, an injury or a member of
  the public.
- The pack is a draft until the Head of environment decides the statuses and signs it. Say so.

## Example

**Request:** "Help me with my approval conditions compliance report" with the sample files.

**Result** (check values for the sample, never copy them into a pack): the Site North Environmental Approval
(SN-APP-01) has 22 conditions for 1 October 2025 to 30 September 2026, due by Tuesday 15 December 2026. 20 of 22
conditions rest on evidence and 5 are potential non-compliances: 15 Compliant, 2 Partially compliant, 3 Not
compliant, 1 No evidence supplied and 1 Not applicable this period. Night noise at R1 read 46.0 dB(A) on 14 May 2026
against 45, although the export's note says the annual mean of 42.0 is within the limit (C-01). The as-cleared
survey shows 0.5 ha of A5 outside the Stage 2 footprint while the clearing log says inside (C-09, a conflict for the
Head of environment). The INC-03 written report took 9 days against 7 (C-11), GW3 and GW4 missed the April to June
round (C-07, 14 of 16 results), the weed survey was not done in the year (C-18), the dust plan evidence cites Rev 3
only (C-15) and the offset report receipt OMR-2026-0412 was found in mail rather than in the index (C-20). A draft of
this year's report rolled forward from last year is set aside. 149 records checked, 7 of 15 checks pass, and 5
queries and 2 regulator letters are drafted, with replies asked by Friday 27 November 2026.
````

## references/compliance-rules.md

````markdown
# The rules the scripts apply

The scripts propose a status for every condition from the evidence. These are the rules they follow, taken from
the usual annual compliance reporting guidelines for environmental approvals. When the user supplies the regulator's
own guideline, its clauses are listed at the end of evidence.md and take precedence: tell the user where they
differ. The Head of environment (or the senior officer who signs) decides every final status.

## Status terms

The register's own status terms are used. Without them, the five usual terms are used:

| Status | Meaning |
|---|---|
| Compliant | Evidence on file shows the condition was met in the period. |
| Partially compliant | The condition was met in part, or met late. |
| Not compliant | Evidence shows the condition was not met. |
| No evidence supplied | No evidence is on file for the period. |
| Not applicable this period | The obligation did not arise in the period. |

## How a status is proposed

| Situation | Proposed status | Shown as |
|---|---|---|
| A result above its limit at any time in the year, even when notified on time or when the annual mean is within the limit | Not compliant | Exceedance |
| The owner confirms the duty was not done in the year | Not compliant | Not done |
| Two records disagree (for example the clearing log and the as-cleared survey) | The status the better record supports, with a decision for the signer | Conflict |
| A notice, report or plan lodged after its due date | Partially compliant | Late |
| A monitoring series with fewer results than the approval requires | Partially compliant | Gap |
| Evidence missing for a plan revision that was in force during the year | No evidence supplied | Plan revision |
| Evidence dated outside the reporting year and nothing else on file | No evidence supplied | Stale evidence |
| Nothing on file | No evidence supplied | Gap |
| Evidence found in mail or Teams with a receipt or reference, but not in the evidence index | Compliant | Found in mail |
| Evidence supports the status, but incidents or events need a judgement | The status the evidence supports | Needs decision |
| Nothing fell due in the year, but a date in the next year has passed or is close | Not applicable this period | At risk |

## Evidence rules

- Compare every reading with the limit in the same unit. Convert units (square metres to hectares, for example)
  before comparing, and say so.
- Count every monitoring series against the required frequency, month by month or quarter by quarter. Never fill a
  missing result by averaging or by carrying a value forward.
- Notices and written reports run from the date and time of the event. Quarterly summaries run from the quarter end.
  One-time duties are tested against the trigger, such as the first clearing date.
- An obligation belongs to the reporting year in which it falls due.
- Evidence must be dated within the reporting year and rely on the plan revision in force on its date.
- A message with a receipt, a reference or a document number and a date is evidence. A message that only says
  something was done is a claim to confirm. A message that says it was not done is evidence that it was not met.
- Cite every piece of evidence by document and row or page.
- Keep personal details out of the pack: employee ids, injuries, first aid and members of the public.

## Decisions only people make

- The final status of every condition, and whether a potential non-compliance must be notified to the regulator:
  the Head of environment.
- The cause and the corrective action for a condition that is not fully compliant: its owner.
- Whether the report is signed and lodged: the Head of environment. Cowork never contacts the regulator.
````

## references/finding-sources.md

````markdown
# Finding the information for the approval conditions compliance report

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Conditions register: every condition with its type, limit or due date, supporting plan, owner and the status terms | "conditions register", "obligations register", "approval conditions", "compliance register" | Approvals site in SharePoint, exported from the environmental compliance management system | Required |
| 2 | Monitoring and incident exports for the reporting year, with the extraction date and the period covered | "monitoring export", "noise results", "dust results", "groundwater results", "incident register", "clearing log" | Environment team site, exported from the monitoring database, the incident system and the operations clearing log | Required |
| 3 | Evidence index, management plan revisions and the regulator correspondence register | "evidence index", "evidence register", "plan register", "correspondence register", "letters register" | Approvals site, from the document management system | Required |
| 4 | Last year's lodged report, in the regulator's template | "annual compliance report", "annual environmental report", "AEMR", the previous year | Approvals site | Strongly advised (template, status terms, actions carried forward) |
| 5 | The regulator's reporting guideline | "reporting guideline", "compliance reporting requirements" | Approvals reference library or the regulator's website | Optional (the rules in references/compliance-rules.md are used otherwise) |
| 6 | As-cleared survey and rehabilitation register | "as-cleared survey", "disturbance survey", "rehabilitation register" | Survey and GIS team site | Optional, a cross-check on clearing |
| 7 | Replies from owners about specific conditions | Replies to the evidence request, mail naming condition ids | Outlook (the user's mailbox or the approvals mailbox) | Advised |
| 8 | Environment channel messages for the year | Messages about incidents, monitoring, clearing and evidence | Teams | Advised |

## How to search

1. Fix the scope first: one approval and one reporting year. Never mix approvals or sites in one run.
2. Files: use the Microsoft 365 search tool with the approval reference and the year, for example "SN-APP-01
   conditions register", "monitoring export FY2026", "evidence index FY2026", "annual compliance report FY2025",
   "as-cleared survey 2026". Prefer the newest version of each file in the approvals folder. Ignore personal copies
   and drafts of this year's report.
3. Mail: search for replies that name a condition id or the approval reference, sent from the start of the
   reporting year to today. Read each one in full and keep any receipt or reference number.
4. Teams: read the environment channel for the reporting year and the weeks since. Keep only messages about the
   conditions, incidents, monitoring and evidence.
5. Download each file into working/cem-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Mail can be saved as .eml files. Otherwise write one text file for mail and one for Teams messages in
working/cem-inputs/.

owner-replies.txt, one block per message:

```
From: Lee Gu <lee.gu@contoso.com>
Sent: Thursday, 12 November 2026 09:14
To: Kat Larsson
Subject: C-07 groundwater results April to June
<the message body, as written>
```

environment-channel.txt, one line per message:

```
[Fri 25 Sep 2026 11:47] Miguel Garcia (Survey and GIS Lead): <the message, as written>
```

Copy text exactly as written, with every receipt and reference number. Do not summarise or correct it.

## If something is missing

| Missing | What to do |
|---|---|
| Conditions register | Stop. Conditions are never listed from memory or from last year's report. Ask for it. |
| Monitoring and incident exports | Stop and ask for them. Without them no limit or frequency can be checked. |
| Evidence index | Stop and ask for it, or for the folder of evidence it would list. |
| Last year's report | Carry on, say that last year's actions and layout could not be compared, and use the regulator's layout. |
| Reporting period or deadline | Ask, then re-run load with --period-from, --period-to and --deadline. |
| An export that does not cover the whole year | Carry on, show it in the checks and ask the data owner for the rest. |
| Replies from owners | Mark the condition with what the files show and draft the query to its owner. |
````

## references/writing-the-report.md

````markdown
# Writing narrative.json

Start from working/cem-run/narrative_template.json and save the result as working/cem-run/narrative.json. Read
working/cem-run/evidence.md in full first. It lists the headline figures, every finding with its facts and source
locations, every condition with what the checks found, the notices and dated obligations, last year's actions, the
drafts to write, the messages read and the rules of the regulator's guideline.

The quickest way to write it is a short Python script that reads analysis.json for the figures, holds your wording
and writes narrative.json. Then run `python3 working/cem-skill/cem.py check --work working/cem-run` and fix every
line it prints.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure (a difference, a count),
  compute it with Python. Never do arithmetic in your head.
- Cite the sources after each fact as [S2] or [S2, S6]. Name the row or page in words ("row 9 of the Noise sheet
  [S2]"). Never write a locator inside the brackets: "[S2 sheet Noise row 9]" is rejected by the check.
- Keep the ids, owners, statuses and drafts of the template. The scripts propose each status from the evidence by
  the rules in references/compliance-rules.md. You explain it. The Head of environment decides it.
- Never invent a cause, a corrective action, a date or an owner. When the files do not give the cause, say that it
  is to be confirmed and who is asked for it, by the reply-by date in evidence.md.
- A statement that something was done is not evidence without a document, record or receipt. Say so where an owner
  claims compliance without one, and keep the proposed status.
- Where two records disagree, say what each shows and which one the proposed status rests on.
- Never copy personal details from the records: no employee ids, injuries, first aid or contact details of members
  of the public. Cite incidents by their id (INC-02).
- Never write that anything was sent, lodged or approved by you or by Cowork. Past events are written in the passive
  voice ("the written report was lodged on 23 May 2026").
- Dates in prose look like "Friday 27 November 2026". Plain British English, short sentences, full stops rather than
  semicolons, no contractions, no Markdown.

## Fields

| Field | Content |
|---|---|
| headline | One sentence: the conditions evidenced out of the total, the potential non-compliances, the most serious item and what must be settled before the signer signs by the deadline. |
| summary | Two to four sentences with citations: the exceedances and late items, the conflicts and gaps, and the reply-by date. |
| findings[].what | What the files show, with the numbers, the dates and a citation after each fact. |
| findings[].why | Why it matters for the report, usually the rule of the guideline that applies. |
| findings[].action | What happens next, who does it (by name) and by when. "No action needed." for a file set aside. |
| assessments[].text | For each condition in the template: what the evidence shows, the cause if the files give it, the corrective action, and the owner by name and role with a date (the date of the action or the reply-by date). The check asks for the owner and a date for every condition that is not fully compliant. |
| report.groups | The status mix against last year's report, naming the conditions that changed. |
| report.exceedances | Every limit exceeded, and every notice and report against the time allowed. |
| report.actions | What happened to each of last year's actions, in one paragraph. |
| actions[].note | For each of last year's actions: what this year's evidence shows, with citations. Keep the status. |
| questions[] | Five to nine questions the Head of environment is likely to ask, each with a suggested answer and its sources. Cover any exceedance, any conflict and whether the regulator must be told, any condition without evidence, late items, dates already passed and the time left before the deadline. |
| drafts[] | Subject, purpose and body for each draft. Queries go from the user to one owner each and ask for one thing by the reply-by date. Letters to the regulator are written for the Head of environment to sign. The advice on a potential non-compliance is only for the Head of environment to decide on. Never put a status in a regulator letter that the signer has not decided. |
| manager_note | Four or five sentences in the user's voice, at most 120 words: what Cowork did, what it found before sign-off, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never show time saved as money. |
| next_steps | Two or three steps to run the work regularly. The last one usually asks the Copilot administrator for capacity. |

## Example (one assessment from a different approval)

```json
{
  "condition": "C-31",
  "status": "Partially compliant",
  "text": "Eleven of the 12 monthly turbidity results are on file. The March 2026 sample at SW2 was not taken because the creek was dry, as row 4 of the Surface water sheet records [S2]. No other sampling point was used, and the procedure does not say what to do when the creek is dry [S5]. Megan Bowen, Water Coordinator, is asked by Friday 4 December 2026 for the corrective action and the date by which the procedure will cover a dry creek."
}
```

Then run `python3 working/cem-skill/cem.py check --work working/cem-run` and fix everything it lists.
````

## Its scripts (7): scripts/cem.py, scripts/cem_analyse.py, scripts/cem_build.py, scripts/cem_common.py, scripts/cem_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. C-09, clear only inside the Stage 2 footprint: the drone survey of 24 September 2026 shows 0.5 ha of area A5 outside the footprint (measured in square metres), while the operations clearing log records A5 as cleared inside it (Conflict (proposed Not compliant, for the Head of environment to decide, with a draft advice to the regulator))
2. C-01, night noise: 46.0 dB(A) at R1 on 14 May 2026 against the 45 dB(A) limit. The export's note gives an annual mean of 42.0 dB(A) and calls it within the limit, which hides the exceedance (Not compliant)
3. C-18, weed and hygiene survey: the owner confirms it was not done before 30 September 2026 (it ran from 19 to 21 October 2026), and the evidence index cites a survey dated 28 August 2025, before the year. Last year's action A2 is overdue (Not compliant)
4. C-11, written reports within 7 days: the INC-03 report was lodged on 23 May 2026, 9 days after the event (Late (Partially compliant))
5. C-07, quarterly groundwater sampling: GW3 (pump failure, work order WO-26-1187) and GW4 (dry) missed the April to June round, so 14 of 16 results are on file, and last year's resample step was never added to the procedure. Last year's action A1 is still open (Gap (Partially compliant))
6. C-15, Dust Management Plan: the evidence cites Rev 3 only, but Rev 2 was in force from 1 October 2025 to 31 January 2026. A Teams message points to Binder D-1, pages 2 to 19 (No evidence supplied (plan revision))
7. C-20, offset management annual report: lodged on the portal on 30 September 2026 at 16:42 with receipt OMR-2026-0412, found in mail rather than in the evidence index (Compliant (found in mail, add to the index))
8. C-16, Water Management Plan: two incidents, an overflow after 96 mm of rain against the 78 mm design storm and a diesel spill, both notified and reported on time (Compliant, Needs decision)
9. C-17, rehabilitation within 12 months: nothing fell due in the year, but A1 was due on 17 November 2026 and is 6 days past it, and A2 is due on 2 December 2026 (Not applicable this period, At risk)
10. A draft of this year's report left in the folder, rolled forward from last year, says no limit was exceeded (Set aside)
11. The incident export holds an employee id and a first-aid note for INC-02. The pack cites the incident by its id only (Pass)
12. Clean passes: the noise and dust series are complete (C-02, C-03, C-05), dust and nitrate stay within their limits (C-04, C-06), 38.6 ha cleared against 42 ha (C-08), three first notices within 24 hours (C-10), four complaints summaries within 14 days (C-12), and C-13, C-14, C-19, C-21 and C-22 are met on dated evidence (Compliant)

## What it gives back

- Conditions evidence workbook: Opens on a one-page summary with the status by condition group and the items for review, then the evidence map of every condition and the gaps and owner list. Workbook.
- Compliance report draft: The report in last year's layout with the evidence for every condition, the sign-off checklist, and the queries and regulator letters as unsent drafts. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
