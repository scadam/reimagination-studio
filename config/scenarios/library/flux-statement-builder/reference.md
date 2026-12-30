# Packaged skill: flux-statement-builder

Scenario page: "Help me with my quarterly balance sheet and P&L flux review" (Technology and IT services; Revenue and general ledger accountant).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for the quarterly flux

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move or send anything. Quarter-end figures are material nonpublic information until the
earnings release, so search the restricted flux folder first and never copy figures into Teams or mail.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Trial balance export by entity and GL account, with current and comparative balances and the extraction time | "trial balance", "TB", "GL-TB", "flux export" | Restricted flux folder, exported from the ERP general ledger | Required |
| 2 | GL account to SEC line mapping with owner teams | "mapping", "SEC line mapping", "reporting hierarchy" | Same workbook or the controllership site | Required |
| 3 | Thresholds (SEC line materiality, GL explanation) | "thresholds", "materiality", "flux policy" | Thresholds sheet approved by the chief accounting officer | Required |
| 4 | Flux policy and close calendar | "flux policy", "close calendar", "late-entry window" | Accounting policy library | Advised |
| 5 | Journal lines with entry dates and approval references | "journal lines", "JE detail", "manual journals" | ERP export | Advised |
| 6 | Supplier invoices with service periods | "AP invoices", "procurement", "invoice register" | Procure-to-pay export | Advised |
| 7 | Account reconciliations with status and balance date | "reconciliations", "account recs" | Reconciliation system export | Advised |
| 8 | Deal register: acquisitions, customer contracts, debt, policy starts | "deals", "transactions", "deal log" | Controllership or corporate development | Advised |
| 9 | Sub-ledger analyses: revenue bridge, deferred revenue, receivables, people cost by department, hosting cost by tag, fixed assets, cash flow | "revenue bridge", "deferred revenue roll-forward", "people cost", "cloud billing", "fixed asset roll-forward", "cash flow summary" | Team sites, exported from the billing, HR and payroll, cloud billing and consolidation systems | Optional evidence |
| 10 | Approved prior quarter flux commentary and its open items | "flux commentary Q2", "approved flux" | Approved flux folder | Advised |
| 11 | The auditors' information request | "information request", "PBC list", "Q3 review" | Outlook, from the audit firm | Advised |
| 12 | Owner notes, mail and Teams messages on the quarter | Replies to the flux request, the close channel | Outlook and Teams | Advised |
| 13 | Policy memos for new accounting (for example capitalized software) | "technical accounting memo", "policy memo" | Policy library | Optional |

## How to search

1. Fix the window first: the quarter end and today. Search the restricted flux folder before anything else.
2. Files: use the Microsoft 365 search tool with the quarter in the query, for example "trial balance Q3 FY26",
   "flux Q3 FY26", "SEC line mapping", "thresholds", "close calendar Q3", "reconciliations September 2026",
   "approved flux Q2 FY26", "deferred revenue September 2026", "people cost by department". Prefer the newest export
   and say if an earlier one exists, because the skill sets it aside.
3. Mail: the auditors' information request and its replies, and the owners' replies to the flux request (search words:
   flux, explanation, variance, the quarter, the line names) sent after the quarter end. Read each in full.
4. Teams: the close channel for the same window. Keep only messages about the quarter.
5. Download each file into working/fsb-inputs/ with the file tool. Keep the original names.
6. Before reading in depth, show the user the list (file names, mail and messages by sender and date) and ask them to
   confirm. Drop anything they remove. Never open an employee-level pay file: ask for the department summary instead.

## Saving mail and messages so the scripts can read them

Save mail as .eml files, or write one text file in working/fsb-inputs/ with one block per message:

```
From: Joni Sherman, Head of Cloud Operations  To: Lily Pyles  Date: 2026-10-09  Subject: Hosting cost
<the message body, as written>
```

Teams messages, one line each, in a second text file:

```
[Thu 8 Oct 2026 10:40] Miriam Graham (Payroll manager): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the commentary quotes it and the checks test its amounts.

## If something is missing

| Missing | What to do |
|---|---|
| Trial balance | Stop. There is nothing to analyse. Ask for the export. |
| Mapping | Stop and name the file expected. Never map accounts from memory. |
| Thresholds | Ask. Offer the typical thresholds only with the user's agreement. |
| Journal lines | Carry on. Say the in-period scan covers only what the files hold. |
| Reconciliations | Carry on and list the flagged balance sheet accounts with no reconciliation. |
| Sub-ledger analyses | Carry on. Lines without records are Partly supported or Unsupported, with the owner named. |
| Audit request | Carry on without the responses section. |
````

## references/flux-rules.md

````markdown
# Flux rules the scripts apply

Read this when the user asks why a line is material, why an item is in the register or why a status was given.

## Comparisons and signs

- Balance sheet: the quarter-end balance against the prior fiscal year end. Income statement: year to date against
  the prior year to date. These come from the trial balance export (its Basis column or export notes).
- Presentation sign follows each SEC line: liabilities, equity and revenue lines are shown as positive amounts, asset
  and expense lines as positive amounts, and a contra account (allowance, accumulated depreciation, interest income
  inside "interest expense, net") is negative inside its line. The nature of a line comes from the account types in it.
- Change is current minus comparative in that sign. Percent change is the change over the absolute comparative. It is
  "n/m" (not meaningful) when the comparative is zero or the sign flips, and then only the amount-alone test applies.
- Units: everything is converted to US dollars, thousands. A source in whole dollars (a cloud billing export) is
  divided by 1,000 and the load step says so.

## Thresholds

Read from the thresholds sheet on every run, never from memory. A SEC line is material when its change trips either
test. A GL account needs an explanation when it trips either GL test, even when its SEC line is not material. The test
tripped is recorded ("Amount alone", "Amount and percent" or "Both tests"). Without a thresholds sheet the run stops.
The typical thresholds (SEC line 1,000, or 500 and 10%, and GL account 250 and 10%, or 1,000) are used only when the
user agrees (`--typical-thresholds`).

## Tie-out (hard stops)

The run stops (exit code 2) and builds nothing when the trial balance does not net to zero for an entity or in total,
or when an account with a balance has no SEC line. It never forces the totals. Other tie-outs are reported: the
comparative balance sheet balances, assets equal liabilities, equity and year-to-date net income, the count of accounts
equals the count mapped, journal detail agrees to the trial balance, opening and closing levels in a sub-ledger agree,
and the balances that moved since an earlier export equal the journals entered after it.

## Versions

When two exports of the same quarter exist, the one with the latest extraction time is used and the other is set
aside with the reason. Draft memos are set aside. The flux is "Preliminary" until the accountant confirms the ledger is
locked (`--ledger-locked`).

## Drivers and status

Record drivers come from journals (grouped by supplier and narration, period words removed, a reversal grouped with the
entry it names), sub-ledger driver tables, monthly cost detail compared year to date by tag, deals (acquisition
components, a prepaid subscription split into the next 12 months and later, a loan principal) and the other side of a
journal whose words and amount match an account with no other driver. Two sources with the same amount for the same
account are merged, the second recorded as corroboration.

Owner claims are clauses with amounts in notes, mail and Teams, linked to accounts by name. A claim that names the same
driver as a record with a different amount is a conflict. A claim whose amount equals a record driver booked in another
income statement account is a possible double count.

| Status | Rule |
|---|---|
| Supported | Drivers cover at least 90% of the change and records at least 50% |
| Partly supported | Drivers cover at least 25% |
| Unsupported | Drivers cover less than 25% |
| Conflict | Two sources disagree on a driver |

The unexplained remainder is always stated. Above 10% of the change the owner is asked (flux policy).

## Significant in-period items

The scan reads entries posted inside the quarter, not period-end balances alone:

- Offsetting pairs: two entries in one account inside the quarter, opposite sides, the same amount within 1%, each at
  least the GL amount threshold, linked by reference or within 45 days. An accrual and its reversal needs the
  Controller's decision (was anything owed at the quarter end?). A reclass and its correction is supported when both
  sides are approved. Two automatic entries are routine and are left out.
- Late entries: entered after the soft close for a posting date inside the quarter. Inside the late-entry window with an
  approval reference they are supported. After the window closes they need the Controller's recorded approval before the
  ledger locks.
- Large manual entries of at least the GL amount threshold that are not already listed.
- Cut-off: a supplier invoice for a service period that starts after the quarter end, expensed inside the quarter.
- Deals dated in the quarter, entries that belong to them, and suppliers set up this year that invoice in the quarter.

Order: Needs decision, then Conflict and Exception, Gap, At risk, To confirm, then Supported, larger amounts first.

## Reconciliations

Each reconciliation is checked for certification, a balance date at the quarter end, agreement to the ledger and an
unexplained difference. A difference with no reconciling items is an Exception, and the evidence is searched for the
same amount (for example a schedule note). A reconciliation as at an earlier date is Stale.

## Audit requests

Each request is matched by its words: the flux (ready when every material line is supported), late manual journals
(listed with their approvals, not ready while one lacks it), capitalized software (memo and first postings), a named
reconciliation (not ready while it has an exception), and acquisition workpapers (at risk when the files give a later
date for the evidence). Anything else is a gap with "the files do not show whether this is ready".
````

## references/writing-commentary.md

````markdown
# Writing narrative.json for the quarterly flux

Start from `working/fsb-run/narrative_template.json` and save the result as `working/fsb-run/narrative.json`. Read
`evidence.md` in full first. It lists, for every material SEC line and every flagged GL account outside them, the
accounts, the record drivers the scripts already counted, the owner claims you may use, the conflicts, the significant
items, the reconciliations and the owner to confirm with.

The quickest way to write it is a short Python script that reads `analysis.json` for the numbers, holds your wording and
writes `narrative.json`. Never do arithmetic in your head: compute shares, sums and roundings in Python.

## Rules for every text

- Formal British English, full sentences, no contractions, no semicolons, no Markdown. Plain titles that state the point.
- Every figure comes from `evidence.md` or `analysis.json`. Cite the source after each fact: `[S2]` or `[S2, S11]`.
- Amounts in commentary are US$ millions with one decimal ("US$2.3 million"), and below 100 thousand in thousands
  ("US$86 thousand"). Percentages to the nearest whole number or one decimal ("28 percent" or "28.3%").
- Dates in prose like "Wednesday 14 October 2026".
- Use the line and account names exactly as in the trial balance and mapping.
- Never name an individual's pay, an employee identifier or a personal circumstance. Department totals only.
- Never say that anything was sent, posted, approved or changed. Drafts are drafts. Quarter-end figures are confidential
  until the earnings release, so nothing leaves the restricted folder.

## House style for the commentary (from the approved prior quarter)

Answer four questions for each material line: what changed, where, why, and anything significant. In this order:

1. The change: "<Line> increased US$6.8 million (20 percent) to US$40.3 million from 31 December 2025 [S1]." For an
   income statement line: "<Line> was US$71.6 million year to date, up US$9.2 million (15 percent) on the prior year to
   date [S1]."
2. The drivers, largest first: "It was primarily due to <driver> (US$4.0 million) [S11] and <driver> (US$2.4 million)
   [S11], partially offset by <driver> (US$0.4 million) [S11]." Name the event, the document or the supplier.
3. The remainder: "US$0.2 million (3 percent) remains unexplained." When it is above 10 percent of the change, add that
   the question is with the named owner.
4. Anything significant inside the line: a late entry, an offsetting pair, a reconciliation exception, a conflict. Point
   to the significant item ID or the finding.

Timing alone is never a reason: name the event, the amount and the period in which it reverses. An owner note without an
amount ("the rest is growth", "timing of the payment run") is not support. Say where two sources disagree and give both
figures with both sources.

## Owner drivers

The scripts count only records (journals, sub-ledger reports, deals, reconciliations). An owner's specific statement with
an amount can explain what no record covers. Add it to the item's `owner_drivers` only when:

- the claim in `evidence.md` is not marked vague, does not restate the whole change and does not already corroborate a
  record driver,
- it is not involved in a conflict or a double count (those are for the owner to resolve),
- you give the claim ID, the account key from this item, the amount exactly as the claim states it, signed in the
  direction of the change, and a short label.

```json
{"claim": "C21", "account": "US01-2110", "amount": 700, "label": "Nine unpaid working days at the quarter end against five at year end"}
```

`check` recomputes the coverage with your owner drivers and tells you the status the evidence supports.

## Status

| Status | When |
|---|---|
| Supported | Drivers cover at least 90% of the change and records cover at least half of it. |
| Partly supported | Drivers cover at least 25% of the change, or the main driver rests on an owner statement. |
| Unsupported | Drivers cover less than 25% of the change. |
| Conflict | Two sources give different amounts for the same driver. Keep it until the owner resolves it. |

You may choose a lower status than the evidence supports (for example when a supported amount looks provisional), never a
higher one. For Partly supported, Unsupported and Conflict, fill `to_confirm` (one sentence on what is not yet supported)
and `confirm_with` (the owner from `evidence.md`, name and role).

## Fields

| Field | Content |
|---|---|
| headline | One sentence of at most 300 characters: the tie-out, how many lines are material, how much of the change is explained, and the significant items that need a decision. |
| summary | Three or four sentences: the largest movements and their drivers, what is not yet explained, the decisions before the ledger locks, and the audit requests at risk. Cite sources. |
| lines[] | For each material line: `status`, `owner_drivers`, `commentary` (the house style paragraph), `to_confirm`, `confirm_with`. |
| accounts[] | For each flagged GL account outside the material lines: `status`, `owner_drivers`, `explanation` (two or three sentences with the change, the driver or the gap, and the source), `to_confirm`, `confirm_with`. |
| findings[] | Keep `id`, `title` and `status`. `what`: what Cowork found, with figures and citations. `why`: why it matters for the flux, the audit or the close. `action`: what should happen next, by whom and by when. |
| audit_requests[] | Keep `id` and `status`. `response`: one or two sentences for the auditors, saying what will be provided and when, or what is still being completed. Never promise a date the files do not support. |
| open_items[] | Each of last quarter's open items: `status` Closed or Carried forward, and a `note` on what happened this quarter. |
| questions[] | Five to nine questions the Controller or the chief accounting officer is likely to ask, each with a suggested answer and its sources. Cover the largest movements, every conflict and unsupported line, the decisions before the lock and the audit requests. |
| drafts[] | At least: the reply to the auditors' information request, addressed to the auditor and prepared for the Controller to send after review, and one draft per owner with an open question. Use `to`, `cc`, `subject`, `purpose` and a short `body`. They are never sent. |
| manager_note | Four or five sentences in the accountant's voice: what Cowork did, the result, that everything stayed in the restricted folder and nothing was sent, and a plain request for more Cowork capacity. Never present time saved as money. |

## Example (one line, from a different company)

```json
{
  "id": "L4",
  "line": "Accrued expenses and other current liabilities",
  "status": "Partly supported",
  "owner_drivers": [],
  "commentary": "Accrued expenses and other current liabilities increased US$2.1 million (18 percent) to US$13.8 million from 31 December 2025 [S1]. It was primarily due to the bonus accrual for the year (US$3.0 million) [S2], partially offset by the payment of last year's bonus in March (US$1.6 million) [S2]. US$0.7 million (33 percent) remains unexplained, mostly accrued payroll in the second entity, and the question is with the Payroll manager. The bonus true-up was entered after the late-entry window and needs the Controller's approval (SI-01).",
  "to_confirm": "Why accrued payroll in the second entity rose US$0.7 million.",
  "confirm_with": "Kayo Miwa, Payroll manager"
}
```

Then run `python3 working/fsb-skill/fsb.py check --work working/fsb-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/fsb.py, scripts/fsb_analyse.py, scripts/fsb_build.py, scripts/fsb_common.py, scripts/fsb_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Two trial balance exports exist: the one of 9 October is set aside and the flux uses the one of 13 October. The only balances that moved between them are the 3,200 of JE-26-0742 (Set aside, Resolved)
2. JE-26-0742, the 3,200 bonus true-up, was entered on 13 October after the late-entry window closed on 12 October, with no approval reference, and the ledger locks on Wednesday 14 October (Needs decision)
3. An integration cost accrual of 3,150 for Litware Analytics was booked on 26 August and fully reversed on 3 September, inside other accrued liabilities that moved only 38 (Needs decision)
4. Cloud Operations gives 2,300 of hosting double running, the cloud billing export shows 1,150, and 2,300 equals the Relecloud migration fees booked in professional services (Conflict)
5. The accrued bonus reconciliation is certified with an 86 difference and no reconciling items. The bonus schedule shows 86 still accrued for three leavers, so request A-34 is not ready (Exception)
6. The deferred revenue, non-current reconciliation is as at 31 August, before the 12,000 Fabrikam prepayment (Gap)
7. A 238 Trey Research invoice for integration planning from October to December was expensed in September (Needs decision)
8. Accounts payable rose 2,400 and the only explanation is "the timing of the payment run" (Unsupported)
9. Request A-35 (purchase accounting workpapers) is due on Friday 30 October, but the valuation report arrives on Friday 6 November (At risk)
10. The bonus schedule's 24 employee-level award rows are kept out. The flux uses department totals only (Resolved)
11. Goodwill and intangibles (+20,420) are fully explained by the Litware Analytics acquisition, less 580 of amortization (Supported)
12. Long-term debt (+15,000) is fully explained by the term loan, JE-26-0731 (1,100) was entered inside the late-entry window with its approval, and the reclass of 1,150 and its correction are approved (Supported)

## What it gives back

- Flux analysis with explanations and sources: Commentary in house style for every material line, the decisions before the ledger locks, the audit request responses and an approval block. Document.
- Significant items list: Opens on a one-page summary with the significant items, then the flux by SEC line and GL account, drivers, tie-out and reconciliations. Workbook.
- Audit request responses: A draft reply to the auditors for the Controller to send, and one question per owner, never sent. Email drafts.
