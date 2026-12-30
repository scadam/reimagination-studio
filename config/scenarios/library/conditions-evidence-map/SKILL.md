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
