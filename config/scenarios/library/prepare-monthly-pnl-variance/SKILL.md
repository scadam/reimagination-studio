---
name: prepare-monthly-pnl-variance
description: |
  Prepares the monthly P&L variance pack for an FP&A analyst. Ties the close extract out to the reported P&L, ranks
  variances against the approved budget and the materiality rule, finds the drivers in ledger detail, journals, driver
  reports and budget owner notes, and drafts commentary in which every explanation cites its source. Delivers an Excel
  workbook that opens on a visual summary, a Word commentary and a one-page web summary. Use when asked to "help me
  write my monthly P&L variance commentary", "prepare the monthly P&L variance pack", "explain this month's P&L
  against budget", "which variances are material this month" or "flag unsupported variances". Do NOT use for balance
  sheet flux analysis, building a forecast or posting journals.
metadata:
  category: analysis
  icon: DataPie
  version: "1.0.0"
---

# Monthly P&L variance pack

## Overview

This skill helps an FP&A analyst write the monthly P&L variance commentary. Cowork ties out the inputs, ranks the
variances, finds the drivers and drafts the commentary. The analyst stays in charge: they choose the information,
and the P&L reviewer approves the pack. Scripts in `scripts/` do every calculation and build every file, so no number
is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and
why in one sentence at each step, and keep messages short.

## When to use

- The ledger has closed and the commentary is due for the CFO review.
- A late journal changed the result and the pack has to be produced again.
- The reviewer asks which variances have no supported explanation.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Balance sheet or quarterly flux analysis.
- Building or changing a forecast. This skill explains actual results.
- Posting, proposing or reversing journals.

## Quick start

```
User: "Help me write my monthly P&L variance commentary"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/pnl-inputs/
3. Ties out the inputs      pnl.py load, then pnl.py analyse
4. Ranks the variances      read the items for the review
5. Finds the drivers        read evidence.md, write explanations.json, pnl.py check
6. Drafts commentary        pnl.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-monthly-pnl-variance; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-monthly-pnl-variance 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-monthly-pnl-variance 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/pnl-skill/`. The references are in `$D/references/`.
2. Check that `pnl.py`, `pnl_load.py`, `pnl_analyse.py`, `pnl_excel.py`, `pnl_word.py`, `pnl_page.py`, `pnl_common.py`,
   `cwkit.py` and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx"` works.
   If not, tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Ties out the
   inputs", "Ranks the variances", "Finds the drivers", "Drafts commentary". Move each to in progress and completed
   as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock to "I will use the files you
   attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information"):
   - "Use the sample files": made-up data for Contoso Financial Services, October 2026. Your own files are not
     touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this month's close files, budget owner emails and Teams messages.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/pnl-inputs/

- Sample files: run `python3 working/pnl-skill/pnl.py sample --out working/pnl-inputs`. Tell the user these are 13
  made-up sources that stand in for what an analyst uses at month end (ledger, planning and reporting systems, finance
  policy, treasury, risk, HR and operations reports, Outlook and Teams), plus a guide that answers anything you would
  otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/pnl-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Tie out the inputs (task "Ties out the inputs")

1. Run `python3 working/pnl-skill/pnl.py load --in working/pnl-inputs --work working/pnl-run`.
2. Tell the user in three to five short lines what you found: the period and company, which file plays which part,
   the comparator and the forecast shown alongside, the materiality rule, and anything set aside and why (a draft plan
   version, balance sheet rows, a guide file).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No approved comparator, or more than one: ask which, then re-run load with
     `--comparator "<name>" --comparator-status "Approved, confirmed by <user>"`.
   - Period unclear: ask, then re-run load with `--period YYYY-MM`.
   - No materiality rule: offer the fallback (above 50 and above 5% of budget, both) or their own rule, and pass it to
     analyse with `--amount` and `--pct`.
   - The P&L reviewer's name, only if no file names one. It goes in the approval block.
   If the ledger extract or the comparator is missing, stop and say what is needed.
4. Run `python3 working/pnl-skill/pnl.py analyse --work working/pnl-run`.
5. If it ends with exit code 2 the tie-out failed. Stop. Show the lines that do not tie and the differences, say
   what could explain them (a journal posted after the extract, an account missing from the mapping, a wrong period)
   and wait for the user. Never force the totals to agree.

## Step 4: Rank the variances (task "Ranks the variances")

The analysis lists the items for the review: lines material this month, lines material only year to date, offsetting
movements hidden inside a small net variance, journals posted after the extract, unmapped accounts and accounts with
no budget. Tell the user in one or two lines, for example: "6 of 11 lines are material this month, one more is
material year to date, and the checks found 3 further items."

## Step 5: Find the drivers (task "Finds the drivers")

1. Read `working/pnl-run/evidence.md` in full.
2. Write `working/pnl-run/explanations.json` from `explanations_template.json`, following
   `references/writing-explanations.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every driver cites its sources (S1, S2 and so on) and names the account, journal or message behind it.
   - Drivers add up to the variance. What evidence does not explain is an "unexplained" driver.
   - Status is Supported, Partly supported or Unsupported. A vague owner note is not support.
   - Say where sources disagree or an owner's note is incomplete.
   - Close or carry forward each of last month's open items.
   - Write five to nine questions the CFO is likely to ask, with suggested answers and sources.
   - Short sentences with full stops rather than semicolons and no contractions. Never write that anything was sent,
     approved or promised. The check flags all three.
3. Run `python3 working/pnl-skill/pnl.py check --work working/pnl-run` and fix everything it lists.

## Step 6: Draft the commentary and save (task "Drafts commentary")

1. Run:
   `python3 working/pnl-skill/pnl.py build --work working/pnl-run --out working/pnl-out --preparer "<user name and role>" --reviewer "<reviewer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "FP&A analyst"). The reviewer is
   the P&L reviewer named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/pnl-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/pnl-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the explanations to confirm and who
   can confirm them, which file to open first (the workbook opens on its Summary sheet), and that the web page is
   the one to share with a manager. Offer one next step, such as drafting messages to the people who need to confirm
   items (as drafts only, never sent) or re-running after a late journal.

## Output

- **Variance workbook (Excel).** Opens on a Summary sheet: key figures, the story of the month, the tie-out result,
  a bridge from budget to actual profit, the items for the review with their status, how to read the workbook and
  links to every sheet. Then Items for review, P&L vs budget (month, forecast, prior year and year to date, with a
  chart), Drivers, Questions and open items, Checks and tie-out, Account detail and Sources. Green helps profit, red
  hurts it. Calculated cells keep their formulas.
- **Commentary (Word).** Key figures, headline, material variances at a glance, what moved and why with sources,
  items found in the checks, explanations to confirm, questions to expect, open items, how the pack was prepared,
  sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, a profit bridge,
  what Cowork did step by step, the items for the review, how to read the results, the KPIs this can drive and a note
  the analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never post, propose or reverse a journal, never send a message and never change a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never use a plan or forecast version that is not approved, and say which version was set aside.
- Never force a tie-out. Stop and report the difference.
- Never invent a number, a reason or a source. Mark an explanation without evidence Unsupported and name who can
  confirm it.
- Keep pay at cost-centre level. Never show an individual's salary or bonus.
- The pack is a draft until the P&L reviewer approves it. Say so.
- Numbers come from the scripts. Do not copy figures from last month's pack.

## Example

**Request:** "Help me write my monthly P&L variance commentary" with the sample files.

**Result** (check values for the sample, never copy them into a pack): October profit before tax is 26,780, which is 4,220 below budget. Six of eleven lines are material.
The tie-out passes after two identified items: a 300 provision top-up posted after the extract and a new account
(6890) missing from the mapping. Fee income is 1,850 above budget (supported). Net interest income is 2,080 below
budget and partly supported, because Retail Banking says lending was on budget but the treasury report shows it 300
million below. Legal fees are 850 above budget and unsupported, so the General Counsel is named to confirm. A draft
Q4 forecast in the planning export was not used because it is not approved.
