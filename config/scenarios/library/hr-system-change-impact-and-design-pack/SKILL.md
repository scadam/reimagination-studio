---
name: hr-system-change-impact-and-design-pack
description: |
  Prepares the design review pack for one HR system change request for an HR systems analyst. Traces each
  numbered requirement to the approved pay policy and country addenda, reads a dated read-only configuration export,
  follows every code the change creates, retires or excludes to the pay rules, mappings and reports that use it,
  checks the regression evidence and the release calendar, and drafts the owner notes and the release note.
  Delivers an Excel test checklist and evidence log that opens on a visual summary, a Word change impact assessment
  and a one-page web summary. Use when asked to "help me with HR system change intake and release checks",
  "prepare the design review pack for this HR system change request", "check this change request against the pay
  policy and the configuration", "show the disagreements first, with both sources", "which pay rules, mappings and
  reports does this change touch" or "build the test checklist for this change". Do NOT use for Microsoft 365 or
  other IT changes, for making or moving configuration in the HR system, or for deciding pay policy.
metadata:
  category: hr
  icon: ClipboardTask
  version: "1.0.0"
---

# HR system change impact and design pack

## Overview

This skill helps an HR systems analyst take one change request, such as a new allowance or an eligibility rule, to
the design review. Cowork reads the request, reads the configuration, traces the impact and drafts the pack. The
analyst stays in charge: they choose the information, policy owners settle policy questions and the HR systems lead
approves the design. Scripts in `scripts/` do every check and build every file, so no number or status is typed by
hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one
sentence at each step, and keep messages short.

## When to use

- A change request to the HR system has been approved for design and the design review pack is due.
- The request must be checked against the approved pay policy and each country addendum before anything is built.
- A pay, time or allowance change must be traced to every rule, mapping and report it touches, with the tests that
  prove it.
- Someone wants to try the scenario with the Contoso Health Services sample files.

## When NOT to use

- Changes to Microsoft 365 services or other IT systems.
- Building, moving or switching on configuration in the HR system. This skill reads a dated export only.
- Deciding pay policy. The pack shows where the request departs from policy and names who decides.
- Reading individual employee records. Aggregated counts are enough.

## Quick start

```
User: "Help me with HR system change intake and release checks"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/hrc-inputs/
3. Reads the request          hrc.py load
4. Reads the configuration    hrc.py analyse
5. Traces the impact          read evidence.md, write narrative.json, hrc.py check
6. Drafts the pack            hrc.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/hr-system-change-impact-and-design-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/hr-system-change-impact-and-design-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name hr-system-change-impact-and-design-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/hrc-skill/`. The references are in `$D/references/`.
2. Check that `hrc.py`, `hrc_load.py`, `hrc_analyse.py`, `hrc_build.py`, `hrc_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   request", "Reads the configuration", "Traces the impact", "Drafts the pack". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Health Services, a fictional hospital group, for a pay change
     due in December 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the change request, the configuration export, the test evidence, the
     release notes and the messages about the request, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/hrc-inputs/

- Sample files: run `python3 working/hrc-skill/hrc.py sample --out working/hrc-inputs`. Tell the user these are 12
  made-up sources that stand in for what an HR systems analyst uses before a design review (the service request,
  the HR system configuration export, the test tool, the release folder, the policy library, HR analytics, Outlook
  and Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork
  asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/hrc-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the request (task "Reads the request")

1. Run `python3 working/hrc-skill/hrc.py load --in working/hrc-inputs --work working/hrc-run`.
2. Tell the user in three to five short lines what you found: the change request and its number of requirements,
   the countries, the target release with the design review and freeze dates, which file plays which part, and
   anything set aside and why (a draft policy version, an employee-level list, a guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - More than one change request: ask which, then re-run load with `--cr "<ID>"`.
   - No change calendar: ask for the freeze date of the target release, then re-run load with
     `--freeze YYYY-MM-DD`.
   - No countries in the request: ask, then re-run load with `--countries UK,IE`.
   - The HR systems lead's name, only if no file names one. It goes in the approval block.
   If load ends with exit code 2, the change request or the configuration export is missing. Stop and say which,
   and what it should contain.

## Step 4: Read the configuration (task "Reads the configuration")

1. Run `python3 working/hrc-skill/hrc.py analyse --work working/hrc-run`.
2. Tell the user in one or two lines what the configuration shows, for example: "The export of 17 November 2026
   holds 10 pay rules, 8 mappings and 4 reports. The change touches 23 of them, and 13 have an open finding."
   Mention any check that is a Warning or a Fail in one more line.

## Step 5: Trace the impact (task "Traces the impact")

1. Read `working/hrc-run/evidence.md` in full.
2. Write `working/hrc-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-pack.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every fact cites its source (S1, S2 and so on). A Conflict shows both sources side by side.
   - Keep every finding's id, status and severity. Never decide a policy question: give the options and name the
     owner.
   - Describe test data by role and condition. Never copy an employee identifier or an individual's pay.
   - Write five to eight questions the HR systems lead is likely to ask, with suggested answers and sources.
   - Write the owner notes the template lists and the release note draft. They are drafts and are never sent.
3. Run `python3 working/hrc-skill/hrc.py check --work working/hrc-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/hrc-skill/hrc.py build --work working/hrc-run --out working/hrc-out --preparer "<user name and role>" --reviewer "<HR systems lead, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "HR systems analyst"). The
   reviewer is the HR systems lead named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/hrc-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/hrc-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the decisions needed and who takes
   them, which file to open first (the workbook opens on its Summary sheet, the change impact assessment is for the
   design review) and that the web page is the one to share with a manager. Offer one next step, such as putting
   the owner notes into the user's Outlook drafts when they worked on their own data (as drafts only, never sent),
   or re-running after a decision is recorded.

## Output

- **Test checklist and evidence log (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the
  objects the change touches and which have an open finding, the items for review with their status, the checks
  and how to read the workbook. Then the Impact matrix (disagreements first), Findings, Test checklist (new tests
  and the regression selection), Evidence log, Requirements trace, Decision log, Workforce in scope, Checks,
  Questions and open items, Drafts (not sent) and Sources.
- **Change impact assessment (Word).** Key figures, the result in brief, findings at a glance, who is affected by
  country, requirements against policy, the impact matrix, tests and evidence, release dates, the decision log, the
  release note draft, findings in detail, questions to expect, drafts, how the pack was prepared, sources and an
  approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the picture of
  the impact, the steps, the items for review, how to read them, the KPI this work moves and a note the analyst can
  send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never open, change, move or switch on anything in the HR system, never send a message and never
  change a source file. The configuration comes from a dated export.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never use a draft or consultation version of a policy as policy. Name the version that was set aside.
- Never decide policy or resolve a disagreement between the request, the policy and the configuration. Show both
  sources and name who decides.
- Never invent a number, a date, a reason or a source. Mark what the files do not support and name who can
  confirm it.
- Keep people out of the pack: aggregated counts only, test data by role and condition, never an employee
  identifier or an individual's pay.
- Owner notes and the release note are drafts until the user sends them. Nothing is sent by Cowork.
- The pack is a draft until the HR systems lead approves the design. Say so.

## Example

**Request:** "Help me with HR system change intake and release checks" with the sample files.

**Result** (check values for the sample, never copy them into a pack): CR-2026-118 has 9 requirements and touches
23 configuration objects, 13 of them with an open finding. 11 findings: 5 conflicts or gaps, 6 decisions. The
request starts the allowance in Ireland on 1 January 2027 but the approved addendum starts it on 1 February 2027,
and retiring ALW-WKD-OLD on 1 January would leave the 410 Irish ward nurses with no weekend pay for 5 weekends.
PAY-040 would prorate the hourly allowance again for 520 part-time staff, EARN-0215 takes a flat amount, no test
covers weekend on-call hours, RPT-044 still reads the retired code, and night hours (35,050 of 116,450 weekend hours
in October) need a policy decision. 28 tests are needed (14 new, 14 regression), and 10 of the 14 regression results
are current. Only 5 working days lie between the design review and the freeze. The draft Ireland addendum and an
employee-level list were set aside.
