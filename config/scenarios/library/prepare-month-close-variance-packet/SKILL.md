---
name: prepare-month-close-variance-packet
description: |
  Builds the month-close variance packet for a health plan FP&A and MLR analyst. Ties out the close workbook against
  the enrollment extract and the signed actuarial reserve memo, ranks premium, medical cost and MLR variances by the
  approved materiality rules within each line of business, finds the driver behind each one (membership,
  utilisation, unit cost, one-time items, new drugs and reserve movements) with its source, and drafts the commentary
  and the questions for business owners. Delivers a material items workbook that opens on a visual summary, a Word
  variance packet with commentary and sources, and a one-page web summary. Use when asked to "help me build my
  month-close variance packet", "which variances are material this month", "build the variance packet from the close
  workbook", "check the variance commentary against the actuarial reserve memo" or "draft the questions for the
  business owners". Do NOT use for posting journals, setting reserves or IBNR, building a forecast, or a P&L
  commentary for a bank or a corporate.
metadata:
  category: finance
  icon: Calculator
  version: "1.0.0"
---

# Month-close variance packet

## Overview

This skill helps a health plan FP&A and MLR analyst build the month-close variance packet. Cowork ties out the
inputs, ranks the variances, finds the drivers and drafts the commentary. The analyst stays in charge: they choose
the information, the FP&A manager confirms the material items list and settles rule questions, and the CFO reviews
the packet at the close review. Scripts in `scripts/` do every calculation and build every file, so no figure,
status or date is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are
about to do and why in one sentence at each step, and keep messages short.

## When to use

- The books have closed, Finance has registered the variance workbook and the draft commentary is due to the FP&A
  manager (business day 6 in a typical close calendar).
- The signed actuarial memo or a late owner answer has arrived and the packet has to be produced again.
- The FP&A manager or the CFO asks which variances are material, which are not yet explained or which notes
  conflict with the memo.
- Someone wants to try the scenario with the Contoso Health Plan sample files.

## When NOT to use

- Posting, proposing or reversing journals, or changing Finance's workbook. The skill reports figures that do not add
  up and leaves them for FP&A.
- Setting reserves, IBNR or completion factors. The actuarial team owns them and the signed memo is the authority.
- Building or changing a forecast, or a P&L variance commentary for a bank or a corporate.

## Quick start

```
User: "Help me build my month-close variance packet"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/mcvp-inputs/
3. Ties out the inputs      mcvp.py load, then mcvp.py analyse
4. Ranks the variances      tell the user what is material and what is held
5. Finds the drivers        read evidence.md, tell the user what is explained and what is open
6. Drafts commentary        write narrative.json, mcvp.py check, mcvp.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-month-close-variance-packet; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-month-close-variance-packet 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-month-close-variance-packet 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/mcvp-skill/`. The references are in `$D/references/`.
2. Check that `mcvp.py`, `mcvp_load.py`, `mcvp_analyse.py`, `mcvp_build.py`, `cwkit.py` and `make_sample_files.py`
   are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the
   skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Ties out the
   inputs", "Ranks the variances", "Finds the drivers", "Drafts commentary". Move each to in progress and completed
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
   - "Use the sample files": made-up data for Contoso Health Plan, October 2026 close. Your own files are not
     touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the registered variance workbook, the close reference files, the signed
     actuarial memo, last month's packet and the owners' replies, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/mcvp-inputs/

- Sample files: run `python3 working/mcvp-skill/mcvp.py sample --out working/mcvp-inputs`. Tell the user these are
  11 made-up sources that stand in for what a health plan analyst uses at month end (the registered variance
  workbook, the close reference files, the signed actuarial memo and a draft of it, last month's packet, the medical
  economics, enrollment and pharmacy benefit manager reports, the variance commentary standard, Outlook and Teams),
  plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/mcvp-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Tie out the inputs (task "Ties out the inputs")

1. Run `python3 working/mcvp-skill/mcvp.py load --in working/mcvp-inputs --work working/mcvp-run`.
2. Tell the user in three to five short lines what you found: the company and the close month, the run date and why,
   which file plays which part, the materiality rules and when they were approved, and anything set aside and why
   (a draft memo, a guide file, an older copy).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Close month unclear: ask, then re-run load with `--period YYYY-MM`.
   - Run date: the load says how it chose it. If the user is rehearsing an earlier close or the date looks wrong,
     ask, then re-run load with `--as-of YYYY-MM-DD`.
   - No materiality rules: offer the typical rules (500 or more, 150 and 5 percent, 50 basis points on the MLR, 100
     on a reserve-sensitive line) or their own file. Use the typical rules only with their agreement, by adding
     `--typical-rules` to analyse.
   - The FP&A manager's name, only if no file names one. It goes in the approval block.
   If the load ends with exit code 2, the variance workbook is missing: say so and stop.
4. Run `python3 working/mcvp-skill/mcvp.py analyse --work working/mcvp-run`.
5. If it ends with exit code 2, the workbook does not add up (actual or plan lines against their subtotals). Stop.
   Show the lines and the differences, say what could explain them (a late journal, a line mapped twice, a wrong
   version) and wait for the user. Never force the totals to agree.
6. Tell the user in one or two lines what the tie-out found, for example: "Every tie-out passes except one: Medicaid
   other medical shows a variance of 203, but actual minus plan is 230."

## Step 4: Rank the variances (task "Ranks the variances")

Tell the user in one or two lines how many variances are material by line of business, what is held for a decision
and any rule question, for example: "15 variances are material (Commercial 5, Medicare Advantage 7, Medicaid 2,
administrative services 1). One more is held because its supplied figure does not add up, and rule 2 states no
comparison basis, so Medicaid pharmacy is material on plan only." The FP&A manager confirms the list. Never treat it
as final yourself.

## Step 5: Find the drivers (task "Finds the drivers")

1. Read `working/mcvp-run/evidence.md` in full. `references/variance-rules.md` explains every rule and status.
2. Tell the user in two or three lines what is explained and what is open, and who can answer, for example: "12 of
   15 are explained with a source. The Commercial inpatient note conflicts with the data and the memo, the memo gives
   no driver for the Commercial change in IBNR, and only 176 of the 520 administrative fee shortfall has a source."

## Step 6: Draft the commentary and save (task "Drafts commentary")

1. Write `working/mcvp-run/narrative.json` from `narrative_template.json`, following
   `references/writing-commentary.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every paragraph, finding and answer cites its sources (S1, S2 and so on).
   - Keep every id, title and status the analysis set. Say plainly where a note conflicts with the data or the memo.
   - Reserve-sensitive lines rest on the signed memo only. Never use a draft memo or last month's wording without
     current evidence.
   - Write one question for each owner and draft each message, to go only after the FP&A manager confirms the list.
     They are never sent.
   - Write five to seven questions the CFO is likely to ask, with suggested answers and sources.
   - Never repeat member identifiers or clinical detail. Use the aggregated figures.
2. Run `python3 working/mcvp-skill/mcvp.py check --work working/mcvp-run` and fix everything it lists.
3. Run:
   `python3 working/mcvp-skill/mcvp.py build --work working/mcvp-run --out working/mcvp-out --preparer "<user name and role>" --reviewer "<FP&A manager, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "FP&A and MLR analyst"). The
   reviewer is the FP&A manager named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/mcvp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/mcvp-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, what still needs an owner answer and
   the decisions for the FP&A manager, which file to open first (the workbook opens on its Summary sheet) and that the
   web page is the one to share with a manager. Offer one next step, such as putting the owner questions in the
   user's Outlook drafts (only when they work on their own data, and never sent) or running the packet again when the
   answers arrive.

## Output

- **Material items list (Excel).** Opens on a Summary sheet: key figures, the story, a bridge of medical cost against
  plan, the material items ranked within each line of business with their status, the checks, how to read the
  workbook and links to every sheet. Then Material items, Findings, All variances, MLR by line of business (with a
  chart), Drivers, No longer material, Owner questions, Rules applied, Checks, Questions and open items, Drafts (not
  sent) and Sources.
- **Variance packet with commentary and sources (Word).** Key figures, the result in brief, the chart, findings at a
  glance, the MLR by line of business, one section per line of business with sourced commentary, reserve lines
  against the signed memo, lines that no longer qualify, questions for business owners, decisions for the FP&A
  manager, findings in detail, questions to expect, open items, drafts (not sent), how the packet was prepared,
  sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the bridge, what
  Cowork did step by step, the items for review, how to read the files, the KPI this can move and a note the analyst
  can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never post, propose or reverse a journal, never change Finance's workbook or a reserve, never send a
  message and never approve the list.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Read Finance's figures as given. Report a figure that does not add up and hold the line for a decision rather than
  correcting it.
- Never use a memo that is not signed off, a superseded version or last month's wording without current evidence, and
  say what was set aside.
- Never force a tie-out. Stop and report the difference.
- Never invent a number, a reason, a rule or a source. Mark a variance without evidence Unsupported and name who can
  confirm it.
- Privacy: aggregated figures only. Never repeat member identifiers, names, dates of birth or clinical detail, and
  never repeat a reason for a colleague's absence.
- The packet is a draft until the FP&A manager confirms the list. The CFO reviews it at the close review. Say so.

## Example

**Request:** "Help me build my month-close variance packet" with the sample files.

**Result** (check values for the sample, never copy them into a packet): run date Monday 9 November 2026. The MLR is
87.04% against 85.29% plan (+175 basis points). Medical cost is 2,800 over plan and premium 2,280 under (US dollars
thousands). 15 variances are material: Commercial 5, Medicare Advantage 7, Medicaid 2, administrative services 1.
12 are explained. Commercial inpatient claims (+520) is Conflict: the owner's note repeats September's "higher
admissions, with membership stable", but admissions are 61.4 against 61.5 per 1,000, member months are 2.9% below
plan and the signed memo puts it on cost per admission. The Commercial change in IBNR (+160) is Unsupported. Fee
revenue (-520) is Partly supported (membership explains 176) and its owner, Lee Gu, is away until 16 November, after
the 11 November deadline, so the question goes to Diego Siciliani. Medicaid other medical is held: supplied 203,
actual minus plan 230. Rule 2 has no basis, so Medicaid pharmacy is material on plan only. Medicare outpatient
(-420) hides a one-time recovery of 610. Two September lines no longer qualify, the draft memo v0.9 is set aside and
a member's details in an owner reply are kept out. On the app's four files alone, 9 of the 15 are explained.
