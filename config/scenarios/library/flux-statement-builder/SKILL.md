---
name: flux-statement-builder
description: |
  Builds the quarterly balance sheet and income statement flux for a revenue and general ledger accountant. Ties the
  trial balance out, applies the approved thresholds at SEC line and GL account, traces every material change to
  journals, sub-ledger reports, deals, reconciliations and owner notes, scans the quarter for offsetting, late and
  cut-off entries, and drafts the commentary and the responses to the auditors' information request with a source for
  every figure. Delivers a workbook that opens on a visual summary with the significant items list, a Word flux
  analysis with explanations and sources, and a one-page web summary. Use when asked to "help me with my quarterly
  balance sheet and P&L flux review", "build the preliminary Q3 flux", "which lines are material this quarter", "find
  the significant items before the audit" or "draft the responses to the auditors' information request". Do NOT use
  for posting, approving or reversing journals, changing the ledger, the mapping or the thresholds, a monthly P&L
  variance against budget, or sending anything to the auditors.
metadata:
  category: finance
  icon: Calculator
  version: "1.0.0"
---

# Quarterly balance sheet and P&L flux review

## Overview

This skill helps a revenue and general ledger accountant build the quarterly flux. Cowork ties out the inputs, ranks
the variances, finds the drivers and drafts the commentary. The accountant stays in charge: they choose the
information and review every explanation, the Controller decides the exceptions and approves the flux, and the chief
accounting officer signs it off. Scripts in `scripts/` do every calculation and build every file, so no figure, status
or date is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do
and why in one sentence at each step, and keep messages short.

## When to use

- The quarter's trial balance has refreshed after the soft close and the preliminary flux has to start the same day.
- Late entries have posted and the flux has to be built again from the latest export, showing what moved.
- The Controller or the auditors ask which lines are material, what is not yet explained or which items are
  significant inside the quarter.
- The auditors' information request has arrived and the responses have to say what is ready.
- Someone wants to try the scenario with the Contoso Technology Group sample files.

## When NOT to use

- Posting, approving or reversing journals, or changing the trial balance, the mapping or the thresholds. The skill
  reports problems and stops, and their owners correct them.
- A monthly management P&L against budget or forecast. That follows the planning team's pack.
- Sending the flux, a notice or a response to account owners, the Controller or the auditors.

## Quick start

```
User: "Help me with my quarterly balance sheet and P&L flux review"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/fsb-inputs/
3. Ties out the inputs       fsb.py load, then fsb.py analyse
4. Ranks the variances       tell the user what is material and what is significant
5. Finds the drivers         read evidence.md, tell the user what is explained and what is open
6. Drafts commentary         write narrative.json, fsb.py check, fsb.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/flux-statement-builder; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/flux-statement-builder 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name flux-statement-builder 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/fsb-skill/`. The references are in `$D/references/`.
2. Check that `fsb.py`, `fsb_load.py`, `fsb_analyse.py`, `fsb_build.py`, `fsb_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Ties out the
   inputs", "Ranks the variances", "Finds the drivers", "Drafts commentary". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If files
   or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use the files
   you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample files",
   or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the sample files.",
   and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I use?"):
   - "Use the sample files": made-up data for Contoso Technology Group, third quarter of fiscal 2026. Your own files
     are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the quarter's trial balance export, the mapping and thresholds, the ledger
     detail and reconciliations, last quarter's approved flux, the auditors' request and the owners' notes, and show
     you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/fsb-inputs/

- Sample files: run `python3 working/fsb-skill/fsb.py sample --out working/fsb-inputs`. Tell the user these are 13
  made-up sources that stand in for what a general ledger accountant uses at quarter end (the ERP trial balance export
  and an earlier one, the mapping and thresholds, journal lines, invoices, reconciliations and deals, the revenue,
  hosting, people cost and cash flow reports, a bonus schedule, a policy memo, last quarter's approved flux with the
  auditors' request, owner notes, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use
  the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/fsb-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you use
  it. Never open an employee-level pay file.

## Step 3: Tie out the inputs (task "Ties out the inputs")

1. Run `python3 working/fsb-skill/fsb.py load --in working/fsb-inputs --work working/fsb-run`.
2. Tell the user in three to five short lines what you found: the company, the quarter and the run date, the trial
   balance export used and its extraction time, which file plays which part, the thresholds, and anything set aside
   and why (an earlier export, a draft memo, a guide file, employee-level rows).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Quarter unclear: ask, then re-run load with `--period YYYY-MM-DD` (the quarter end).
   - The ledger: the flux is Preliminary unless the user confirms the ledger is locked. Then re-run load with
     `--ledger-locked`. Never assume it.
   - No thresholds: offer the typical ones (SEC line 1,000, or 500 and 10 percent, and GL account 250 and 10 percent,
     or 1,000, in thousands) or their own. Use the typical ones only with their agreement, by adding `--typical-thresholds`
     to analyse.
   - The Controller's name, only if no file names one. It goes in the approval block.
   If the load ends with exit code 2, the trial balance or the mapping is missing: say which and stop.
4. Run `python3 working/fsb-skill/fsb.py analyse --work working/fsb-run`.
5. If it ends with exit code 2, stop. The trial balance does not net to zero or an account with a balance has no SEC
   line. Show the entities or accounts and the amounts, say what could explain them (an export taken mid-posting, an
   account opened in the quarter, a wrong period) and wait for the user. Never force the totals.
6. Tell the user in one or two lines what the tie-out found, for example: "The trial balance nets to zero for both
   entities and all 14 tie-out checks pass. The 9 October export is set aside, and only the bonus true-up moved since."

## Step 4: Rank the variances (task "Ranks the variances")

Tell the user in one or two lines how many SEC lines are material and how many GL accounts need an explanation, and
what the in-period scan found, for example: "12 of 24 SEC lines are material and 20 GL accounts need an explanation,
5 of them outside the material lines. The scan found 11 significant items, 3 of them for the Controller to decide."
The accountant confirms the list. Never treat it as final yourself.

## Step 5: Find the drivers (task "Finds the drivers")

1. Read `working/fsb-run/evidence.md` in full. `references/flux-rules.md` explains every rule and status.
2. Tell the user in two or three lines what is explained with records and what is open, and who can answer, for
   example: "Eight of twelve lines are fully explained by records, and two more close once the owners' notes are added.
   Cloud Operations gives 2,300 of double running where the cloud billing export shows 1,150, and research and
   development still has 880 without a source."

## Step 6: Draft the commentary and save (task "Drafts commentary")

1. Write `working/fsb-run/narrative.json` from `narrative_template.json`, following `references/writing-commentary.md`.
   In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - The commentary follows the house style: the change, "primarily due to", "partially offset by", the unexplained
     remainder with its share, and anything significant. Cite sources after every fact.
   - Add an owner driver only from a specific claim with an amount that no record covers, and never from a vague,
     conflicting or double-counted one.
   - Keep every ID, title and status the analysis set. Say plainly where an owner note conflicts with the records.
   - Draft the reply to the auditors' information request for the Controller to send, and one question per owner with
     an open item. They are never sent.
   - Write five to nine questions the Controller or the chief accounting officer is likely to ask, with answers.
   - Never repeat an employee identifier or an individual's pay. Department totals only.
2. Run `python3 working/fsb-skill/fsb.py check --work working/fsb-run` and fix everything it lists.
3. Run:
   `python3 working/fsb-skill/fsb.py build --work working/fsb-run --out working/fsb-out --preparer "<user name and role>" --reviewer "<Controller, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user's name and a short role from their profile (for example "Lily Pyles, GL
   accountant"), else "GL accountant". The reviewer is the Controller named in the files or the user's answer, else
   leave it empty.
4. Publish the three files in working/fsb-out/ to the output folder with CopyArtifact, one call per file, create-only.
   If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/fsb-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the decisions the Controller has to take
   before the ledger locks, the audit requests at risk, which file to open first (the workbook opens on its Summary
   sheet) and that the web page is the one to share with a manager. Offer one next step, such as putting the owner
   questions in the user's Outlook drafts (only when they work on their own data, and never sent) or running the flux
   again after the late-entry window closes.

## Output

- **Flux and significant items workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of how
  much of each material change is explained, the significant items with their status, the checks, how to read the
  workbook and links to every sheet. Then Significant items, Findings, BS Flux and IS Flux (the approved layout, with
  the test tripped and a review status of Needs Review), GL Detail, Drivers, Tie-Out, Reconciliations, Audit requests,
  Run log, Checks, Questions and open items, Drafts (not sent) and Sources. Calculated cells keep their formulas.
- **Flux analysis with sources (Word).** Key figures, the result in brief, the chart, findings at a glance, the
  tie-out and version, the material lines ranked, balance sheet and income statement commentary in house style,
  accounts outside the material lines, the significant in-period items, the audit request responses, findings in
  detail, questions to expect, open items, drafts (not sent), how the flux was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  accountant can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never post, approve or reverse a journal, never change the trial balance, the mapping, the thresholds or a
  reconciliation, never send a message and never set a review status other than Needs Review.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Quarter-end figures are material nonpublic information until the earnings release. Keep every file in the restricted
  working folder and never paste figures into Teams, mail or any place with wider access.
- Never force a tie-out. Stop and report the difference or the unmapped accounts.
- Use the latest export only, never a draft memo or last quarter's wording without current evidence, and say what was
  set aside.
- Never invent a number, a reason or a source. Mark an explanation without evidence Unsupported and name who can
  confirm it. Timing alone is never a reason.
- Privacy: department totals only. Never repeat an employee identifier, an individual's pay or a personal circumstance.
- The flux is Preliminary until the accountant confirms the ledger is locked. The Controller decides the exceptions and
  the chief accounting officer signs it off. Say so.

## Example

**Request:** "Help me with my quarterly balance sheet and P&L flux review" with the sample files.

**Result** (check values for the sample, never copy them into a flux): run date Tuesday 13 October 2026, label
Preliminary. The 13 October export is used and the 9 October export is set aside, because only JE-26-0742 (3,200)
moved since. The trial balance nets to zero and all 14 tie-out checks pass. 12 of 24 SEC lines are material and 20 GL
accounts need an explanation, 5 outside the material lines. 99% of the change is explained: 10 lines are supported,
research and development is partly supported (880 without a source) and cost of revenue is in conflict (Cloud
Operations gives 2,300 of double running, the cloud billing export 1,150, and 2,300 equals the Relecloud fees in
professional services). The scan lists 11 significant items, 3 for the Controller before the lock on Wednesday 14
October: the late true-up JE-26-0742 without approval, a 3,150 integration accrual booked and reversed inside the
quarter behind a 38 net change, and a 238 invoice for October to December services. The accrued bonus reconciliation
shows an 86 difference with no reconciling items, the deferred revenue, non-current reconciliation is as at 31 August,
accounts payable rests on "timing", and A-35 is at risk (report on 6 November, due 30 October). 24 employee-level bonus
rows are kept out. On the app's four files alone, 4 of 12 lines are supported and 54% of the change is explained.
