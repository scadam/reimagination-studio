---
name: review-pack-draft
description: |
  Prepares the monthly group finance and planning review pack for an FP&A manager. Ties plant and division results
  to the consolidation control totals, confirms the approved plan version for the month, separates exchange rates
  and posted one-offs, checks every figure and claim in the controllers' commentary, ranks the issues for review by
  exception, and drafts challenge questions for division heads and queries to controllers that are never sent.
  Delivers a reconciliation workbook that opens on a visual summary, a Word review pack with the commentary as
  submitted and a source for every figure, and a one-page web summary. Use when asked to "help me with my monthly
  group finance and planning review pack", "draft our monthly review pack", "put the division pages into our house
  template", "check the division commentary against the approved plan", "list the issues for the review" or
  "reconcile the plant results to the control totals". Do NOT use for board or investor reporting, building or
  approving a forecast, changing a plan version or posting journals.
metadata:
  category: finance
  icon: DocumentEdit
  version: "1.0.0"
---

# Monthly group finance and planning review pack

## Overview

This skill helps an FP&A manager turn the month's plant and division files into the group review pack. Cowork reads
every source, reconciles and checks the figures, drafts the pack with a source for every figure, and lists the open
questions. The FP&A manager stays in charge: they choose the information, the head of management planning reviews
the pack by exception, and the chief financial officer decides. Scripts in `scripts/` do every calculation and build
every file, so no number is retyped by hand. This may be the user's first time with Cowork, so be welcoming, say
what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The ledger is locked, the commentary is in (or late) and the pack is due for the review with the head of
  management planning.
- A late commentary or a corrected extract arrived and the pack has to be drafted again.
- The reviewer wants the ranked issues list before reading the pack.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Board or investor reporting, which follows its own template and sign-off.
- Building, reviewing or approving a forecast. The pack shows the latest forecast as submitted.
- Changing a plan version, the ledger or a mapping, or posting, parking or reversing a journal.

## Quick start

```
User: "Help me with my monthly group finance and planning review pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/rpd-inputs/
3. Reads every source          rpd.py load
4. Reconciles and checks       rpd.py analyse
5. Drafts with sources         read evidence.md, write narrative.json
6. Lists open questions        finish narrative.json, rpd.py check, rpd.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/review-pack-draft; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/review-pack-draft 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name review-pack-draft 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/rpd-skill/`. The references are in `$D/references/`.
2. Check that `rpd.py`, `rpd_load.py`, `rpd_analyse.py`, `rpd_findings.py`, `rpd_build.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page:
   "Reads every source", "Reconciles and checks", "Drafts with sources", "Lists open questions".
   Move each to in progress and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Manufacturing, October 2026 close. Your own files are not
     touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this month's plant results, the plan versions, the division
     commentary, last month's pack and the close messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/rpd-inputs/

- Sample files: run `python3 working/rpd-skill/rpd.py sample --out working/rpd-inputs`. Tell the user these are 14
  made-up sources that stand in for what an FP&A manager uses after the close (the ledger extract with its maps,
  control totals, rates, calendar, tracker and one-off register, the planning export, last month's pack, the
  division commentary, the journal listing, the plan approval minutes, the reporting manual, an HR support schedule,
  Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If
  Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/rpd-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose. The four files on the scenario page (plant results, plan and KPIs, last month's pack and the
  division commentary) are enough on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every source (task "Reads every source")

1. Run `python3 working/rpd-skill/rpd.py load --in working/rpd-inputs --work working/rpd-run`.
2. Tell the user in three to five short lines what you found: the company and the month, which file plays which
   part, the plan versions in the register, the materiality rule and where it comes from, and anything set aside and
   why (a draft outlook, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No approved plan version for the month, or more than one: ask which, then re-run load with
     `--plan-version "<version>"`.
   - Month unclear: ask, then re-run load with `--period YYYY-MM`.
   - No house rules: offer the fallback (above 250 and above 5% of plan, both) or their own rule, and pass it to
     analyse with `--amount` and `--pct`.
   - The names of the head of management planning and the chief financial officer, only if no file names them. The
     roles are fine if the user prefers. They go in the approval block.
   If load ends with exit code 2, a required source is missing (the ledger extract, the plan, the profit centre map
   or the account map): say which one and stop.

## Step 4: Reconcile and check (task "Reconciles and checks")

1. Run `python3 working/rpd-skill/rpd.py analyse --work working/rpd-run`.
2. If it ends with exit code 2, stop. Either the division results do not agree with the consolidation control
   totals and no identified item explains why, or no approved plan applies to the month. Show the differences, say
   what could explain them (a journal after the extract, a profit centre missing from the map, a wrong month) and
   wait for the user. Never force the totals to agree.
3. Tell the user in one or two lines what the checks found, for example: "All divisions tie to the control totals
   after 2 identified items. V2 is the approved plan, but one commentary and the variance template still use V1, and
   one one-off has no posted journal."

## Step 5: Draft with sources (task "Drafts with sources")

1. Read `working/rpd-run/evidence.md` in full.
2. Write `working/rpd-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-narrative.md`. In this step write the headline, the summary, the group, bridge, division,
   KPI and forecast paragraphs and every finding. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on) and names the sheet, journal, paragraph or message behind it.
   - Keep the proposed status of each issue unless the evidence says otherwise, and choose only from its allowed
     list. `references/review-pack-rules.md` has the rules.
   - Never rewrite a controller's commentary. The pack shows it word for word. Say how it checks out beside it.
   - Say where sources disagree and which figure the pack uses.

## Step 6: List the open questions and save (task "Lists open questions")

1. Add to narrative.json the challenge questions for the division heads, four to eight questions the chief financial
   officer or the head of management planning is likely to ask (with suggested answers and sources), the controller
   queries as drafts (one per controller with an issue, each asking for a reply before the pack review), and the
   manager note. Drafts are never sent.
2. Run `python3 working/rpd-skill/rpd.py check --work working/rpd-run` and fix everything it lists.
3. Run:
   `python3 working/rpd-skill/rpd.py build --work working/rpd-run --out working/rpd-out --preparer "<user name and role>" --reviewer "<head of management planning, if known>" --decider "<chief financial officer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "FP&A manager"). Leave reviewer
   and decider empty when no file or answer names them.
4. Publish the three files in working/rpd-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/rpd-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the issues that need a reply before the
   pack review and who owns them, which file to open first (the workbook opens on its Summary sheet), and that the
   head of management planning reviews the pack by exception before it goes to the chief financial officer. Offer one
   next step, such as putting the controller queries in the user's Outlook drafts (only when they work on their own
   data, and never sent) or drafting the pack again when the late commentary arrives.

## Output

- **Reconciliation workbook (Excel).** Opens on a Summary sheet: key figures, the story of the month, the bridge
  from plan to actual EBIT, the issues for the review with their status, the checks, how to read the workbook and
  links to every sheet. Then Issues for the review, Findings, Reconciliation (every division and measure against the
  control totals), Variance by division, Plan versions, Template check (the variance template against the approved plan), Commentary check, Challenge
  questions, Forecast, Plant KPIs, Ledger detail, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Review pack (Word).** Key figures and the result in brief, the bridge, the issues at a glance, the group and
  segment summary, the bridge with exchange rates and one-offs on their own lines, a page for each division with its
  commentary word for word and what the check found, plant KPIs, the forecast as submitted, challenge questions for
  division heads, missing items and version stamps, the house rules applied, the findings in detail, questions to
  expect, open items, drafts (not sent), how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the EBIT bridge,
  what Cowork did step by step, the issues for the review, how to read the files, the KPI this work moves and a note
  the FP&A manager can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or submit anything, never change the ledger, a plan version, a mapping or a source
  file, and never post, park or reverse a journal.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Compare only with the approved plan version for the month. Set aside drafts, outlooks and full-year-only versions,
  and say which.
- Never force a tie-out. Stop and report the difference.
- Never rewrite, shorten or correct a controller's commentary. Show it as submitted and raise a query.
- Never invent a number, a reason or a source. Mark what is not supported and name who can confirm it. A one-off
  without a posted journal stays Unsupported.
- Keep restructuring and pay at site level. Never show an employee ID, an individual amount or a personal reason for
  a delay.
- The pack is a draft. The head of management planning reviews it by exception and the chief financial officer
  decides. Cowork makes no business decision. Say so.
- Numbers come from the scripts. Do not copy figures from last month's pack. State what is missing rather than
  leaving a blank that could be read as zero.

## Example

**Request:** "Help me with my monthly group finance and planning review pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): October group EBIT is 8,844 against 9,050
in the revised plan V2, 206 below plan (2.3%). Revenue is 59,522, 322 above plan, but exchange rates add 389, so at
plan rates revenue is 67 below. All 24 control totals agree after two identified items: DOC-2610-021 (1,150) was in
the extract twice, and new profit centre PC-3301 (revenue 212) is not in the map and needs a mapping decision.
Industrial Drives EBIT is 430 below plan (15.6%), the only material division variance, and it is partly
supported: Cedar on-time delivery of 90.8% agrees with the KPI report, but the 300 warranty provision release is
parked (PK-2610-0014) rather than posted, so it is unsupported. The Flow Systems commentary and the variance
template use the superseded annual budget V1: against V2 Flow Systems revenue is 380 above plan rather than 970
below. The Aftermarket Services commentary was due on 6 November and is expected on 11 November, the day of the
pack review. The Industrial Drives forecast 10+2 cuts full-year EBIT to 28,600, 2,400 below plan, and both of
September's issues are overdue. The Elm restructuring provision of 180 is posted and agrees with the HR support
total, and the draft 9+3 outlook is set aside. On the four files of the scenario page alone the same 11 issues are
found, with 16 control totals tied.
