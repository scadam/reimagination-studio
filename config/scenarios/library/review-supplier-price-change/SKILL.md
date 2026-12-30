---
name: review-supplier-price-change
description: |
  Reviews a supplier's price change claim for a buyer. Reads the notice, the supplier's emails and the price history,
  builds an evidence pack from the agreement's price clauses, the index series, the contract price list, the purchase
  history and the open orders, tests each line of the claim against the contract (index basis, trigger, share, cap,
  fixed-price parts, notice period, surcharges, currency) and works out the effect a year that is supported.
  Delivers an Excel claim check that opens on a visual summary, a Word claim check and approval note with the reply
  to the supplier as an unsent draft, and a one-page web summary. Use when asked to
  "help me review a supplier price change", "check this supplier price increase against the contract",
  "how much of this price claim does the contract support", "prepare an approval note for a supplier price change"
  or "draft a reply to the supplier's price notice". Do NOT use for negotiating a new contract, running a sourcing
  event, entering prices in the ERP or sending anything to a supplier.
metadata:
  category: analysis
  icon: ReceiptMoney
  version: "1.0.0"
---

# Supplier price change review

## Overview

This skill helps a buyer review a supplier's request to change prices. Cowork reads the history, builds the evidence
pack, tests each claim against the agreement and the indices, and drafts the reply and an approval note. The buyer
stays in charge: they choose the information, the approver named in the procurement policy decides, and nothing is
sent to the supplier. Scripts in `scripts/` do every calculation and build every file, so no number is typed by hand.
This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence
at each step, and keep messages short.

## When to use

- A supplier has sent a price increase notice, often citing an index clause, and the reply is due within days.
- A supplier has added a surcharge or a new start date by email and the buyer needs to know what the contract allows.
- The approver asks for a claim check and an approval note before a call with the supplier.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Negotiating new terms, a new surcharge clause or a contract renewal. This skill tests a claim against the terms
  that are signed.
- Running a tender or comparing bids from several suppliers.
- Entering prices in the ERP, changing purchase orders or approving a price change.

## Quick start

```
User: "Help me review a supplier price change"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/price-inputs/
3. Reads the history           price_claim.py load
4. Builds the evidence pack    price_claim.py analyse
5. Tests each claim            read evidence.md, write narrative.json (tests part), price_claim.py check --stage tests
6. Drafts the reply            finish narrative.json, price_claim.py check, price_claim.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/review-supplier-price-change; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/review-supplier-price-change 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name review-supplier-price-change 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/price-skill/`. The references are in `$D/references/`.
2. Check that `price_claim.py`, `pc_load.py`, `pc_analyse.py`, `pc_build.py`, `pc_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   history", "Builds the evidence pack", "Tests each claim", "Drafts the reply". Move each to in progress and
   completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock to "I will use the files you
   attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information"):
   - "Use the sample files": made-up data for Contoso Manufacturing and a Fabrikam price claim of November 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the supplier's notice and emails, the supply agreement, the index series,
     the purchase history and earlier price changes, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/price-inputs/

- Sample files: run `python3 working/price-skill/price_claim.py sample --out working/price-inputs`. Tell the user
  these are 12 made-up sources that stand in for what a buyer uses when a supplier asks for more money (the supplier's
  letter and emails, the contract management system, the index publisher, ERP purchasing exports, the procurement
  policy library, the price change register and a Teams channel), plus a guide that answers anything you would
  otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/price-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three files on the scenario page (the notice, the agreement's price clauses and the
  indices workbook) are enough on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads the history (task "Reads the history")

1. Run `python3 working/price-skill/price_claim.py load --in working/price-inputs --work working/price-run`. Add
   `--review-date YYYY-MM-DD` when the user or the guide gives a review date (the sample guide gives Monday 23
   November 2026). Without one, today is used.
2. Tell the user in three to five short lines what you found: the claim (supplier, notice date, parts, start date
   and stated effect), any extra claims by email, the agreement and its price terms, where the approval limits come
   from, and anything set aside and why (a withdrawn policy version, a second notice, the guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - More than one notice: ask which claim to review, then re-run load with `--claim "<part of the file name>"`.
   - A price term reported as not found: read the clause yourself, show the user the wording and the value you read,
     and re-run load with `--term key=value` (keys and examples in `references/price-clause-rules.md`).
   - No approval limits in any file: ask who approves, then pass `--approver "<name, role>"`.
   - The volumes, only if the purchase history does not hold four complete quarters: ask which quarters to use and
     pass `--quarters 2025-Q4,2026-Q1,2026-Q2,2026-Q3`.
   The buyer is the signed-in user (pass `--buyer "<name>"` when no file names them).
4. If load ends with exit code 2, a required source is missing (the notice, the agreement's price clauses or the
   index series). Stop, say which one, and ask for it. Never test a claim against a draft or unsigned agreement.

## Step 4: Builds the evidence pack (task "Builds the evidence pack")

1. Run `python3 working/price-skill/price_claim.py analyse --work working/price-run`. It lines up the index series,
   the Annex A prices, the four quarters of volumes, the open orders, the approval limits in force and the earlier
   decisions, with a source locator for every figure. It writes `analysis.json`, `evidence.md` and
   `narrative_template.json`.
2. If it ends with exit code 2, stop and show what is missing. Never fill a gap with an assumed value.
3. Tell the user in one or two lines what the pack holds, for example: "The evidence pack lines up 25 months of the
   steel index, 8 parts, four quarters of purchases and 15 open order lines. 12 of 14 checks passed."

## Step 5: Tests each claim (task "Tests each claim")

1. Read `working/price-run/evidence.md` in full. The tests have already set the status of every claim line:
   Supported, Partly supported, Unsupported, Conflict, At risk, Needs decision or Pass.
2. Start `working/price-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-review.md`. In this step write the headline, the summary, every finding (title, what,
   why, action) and five to seven questions the approver is likely to ask. In short:
   - Every number comes from evidence.md, never from mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on) and names the clause, sheet or message behind it.
   - Keep every finding id and status exactly as the template gives them.
   - Say plainly where the notice departs from the agreement: the months averaged, the cap, the parts in scope,
     the start date and anything with no clause.
   - Leave out any personal remark listed under Privacy in evidence.md, completely.
3. Run `python3 working/price-skill/price_claim.py check --work working/price-run --stage tests` and fix everything
   it lists.
4. Tell the user in one or two lines, for example: "Of US$137,059 a year claimed, the agreement supports US$60,462
   from Friday 8 January 2027. Three lines are unsupported and one conflicts with a purchase order."

## Step 6: Drafts the reply and saves (task "Drafts the reply")

1. Finish narrative.json: the approval note (recommendation and two to four reasons), the drafts in the template
   (the reply to the supplier, the covering note to the approver and, when an order was confirmed at a new price, a
   note to the planner), the manager note and two or three next steps. The reply states Contoso's position clause by
   clause and never mentions approval limits, the approver, internal policies, Teams or other suppliers.
2. Run `python3 working/price-skill/price_claim.py check --work working/price-run` and fix everything it lists.
3. Run:
   `python3 working/price-skill/price_claim.py build --work working/price-run --out working/price-out --preparer "<user name and role>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Buyer"). Add `--reviewer
   "<name>"` only when the user names the approver and no file does.
4. Publish the three files in working/price-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/price-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence (claimed, supported, from which date),
   what the approver must decide and by when, which file to open first (the workbook opens on its Summary sheet),
   and that the reply to the supplier is a draft in the document and on the "Drafts (not sent)" sheet. Offer one
   next step: when the user worked on their own files, to put the drafts in their Outlook drafts folder (never
   sent), or to run the check again when the supplier answers.

## Output

- **Claim check workbook (Excel).** Opens on a Summary sheet: key figures, the story, a waterfall from the amount
  claimed to the amount supported, the claim lines with their status, the checks and how to read the workbook. Then
  Claim check (one row per claim line with the clause and the effect a year), Findings, Index test (each step of the
  supplier's calculation against the clause), Parts and prices (live formulas), Index data (with a chart), Purchase
  history, Open orders, Price history, Contract terms, Checks, Questions and open items, Drafts (not sent) and
  Sources.
- **Claim check and approval note (Word).** Key figures, the result in brief, the waterfall, findings at a glance,
  the approval note for the approver with a point-by-point table and the decision needed, how the supported increase
  is worked out, the effect part by part, the earliest start date and the open orders it protects, what the reply
  says, findings in detail, questions to expect, open items, the drafts (never sent), how the check was prepared,
  sources and an approval block.
- **What Cowork did (web page).** One page to share with a manager: the result, the waterfall, the steps, the items
  for review, how to read the files, the KPI this work moves and a note for the manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or submit anything, never reply to the supplier, and never accept, approve or enter a
  price, change a purchase order or edit a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Test the claim only against the signed agreement and the policy version in force. Say which versions were set
  aside and why.
- Never invent a number, a reason or a source. Mark a claim line without a clause or evidence Unsupported and name
  who can confirm it.
- A supplier's deadline does not bind Contoso, and silence is not acceptance. Say so rather than rushing a reply.
- Internal approval limits, other suppliers' prices and internal discussions never appear in the reply to the
  supplier.
- Keep personal remarks about supplier or Contoso staff, including anything about health, out of every output and
  draft.
- The check is a draft until the approver named in the policy decides. Say so.

## Example

**Request:** "Help me review a supplier price change" with the sample files.

**Result** (check values for the sample, never copy them into a pack): Fabrikam's notice of 9 November 2026 asks for
6.3% on all eight parts from 1 December 2026, and its email of 16 November adds a 1.2% energy surcharge: US$137,059
a year in all. The agreement supports US$60,462 a year, which is 3.9% on the six index-linked parts from Friday 8
January 2027 (three-month average 113.0, 13.0% above the base, 7.15% over Annex A, within the 8.0% cap). The notice
used October alone (117.5). Not supported: US$76,597 a year, including two fixed-price parts (US$16,296) and the
surcharge (US$23,065). PO 4500018821 item 20 was confirmed at 42.19 against 39.69 (Conflict). The change is above the
buyer's limits of 3.0% and US$50,000, so the chief procurement officer decides. The 5.0% limit quoted in Teams comes
from policy version 2.0, which was withdrawn and set aside. No currency adjustment is due. 12 of 14 checks pass. With
only the three files from the scenario page, the claim is US$113,994 a year and US$60,462 is supported.
