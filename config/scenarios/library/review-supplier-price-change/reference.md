# Packaged skill: review-supplier-price-change

Scenario page: "Help me review a supplier price change" (Manufacturing; Buyer).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for a supplier price change review

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The supplier's claim: notice letter with its calculation, index values, requested prices and start date | "price increase notice", "price adjustment", "price change", the supplier's name | An Outlook email with the letter attached, or a supplier portal message | Required |
| 2 | The agreement's price clauses and Annex A (index, base value, averaging rule, trigger, share, cap, notice period, fixed parts, currency, variations) | "supply agreement", "framework agreement", "SA-", "price clauses", "Annex A" | Contract management system or the category's SharePoint site | Required |
| 3 | The index series and exchange rates by month | the index name, "index series", "EUR/USD", "reference rates" | Index publisher download, treasury, or the category workbook | Required |
| 4 | Contract price list with the price basis and fixed-until dates | "price list", "Annex A", "info records" | Contract management system or an ERP export | Required |
| 5 | Purchase history by part and quarter | "goods receipts", "purchase history", "spend by part" | ERP export or spend analytics | Required for the effect a year |
| 6 | The supplier's follow-up emails | replies on the same subject, "surcharge", "confirm by" | Outlook | Advised |
| 7 | Procurement policy with the approval limits in force | "price change policy", "delegation of authority", "approval limits" | Policy library on SharePoint | Advised (else the note held with the agreement) |
| 8 | Earlier price changes and approvals | "price change register", "approval note" | SharePoint list or the contract file | Advised |
| 9 | Open purchase orders and the supplier's order confirmations | "open order report", "order confirmation" | ERP export | Advised |
| 10 | Team discussion about the claim | the supplier's name, "price", "notice" | Teams channel of the category | Optional |
| 11 | A download from the index publisher | the index name, "download" | Publisher portal | Optional, used as a cross-check |

## How to search

1. Fix the window first: from the supplier's notice date back twelve months, and up to today.
2. Mail: search for the supplier's name with "price", "notice", "increase", "surcharge" and the agreement number. Read
   each message in full and download the attached notice.
3. Files: search for the agreement number, "price list", the index name, "purchase history" with the supplier's
   name, "price change register" and the policy name. Prefer the newest released version. Ignore personal copies and
   drafts unless nothing else exists, and then say so.
4. Teams: read the category channel for the same window. Keep only messages about this claim.
5. Download each file into `working/price-inputs/`. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each email as an .eml file when the tool allows it. Otherwise write one text file for mail and one for Teams
messages in `working/price-inputs/`.

supplier-emails.txt, one block per message:

```
From: Alex Wilber <alex.wilber@fabrikam.com>
Sent: Monday, 16 November 2026 10:18
To: Miriam Graham
Subject: RE: Price increase notice, supply agreement SA-2025-031
<the message body, as written>
```

teams-messages.txt, one line per message:

```
[Wed 18 Nov 2026 08:47] Patti Fernandez (Chief procurement officer): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the tests quote it.

## If something is missing

| Missing | What to do |
|---|---|
| The supplier's notice | Stop. There is nothing to test. Ask for it. |
| The agreement's price clauses | Stop and ask for the signed agreement. Never test against a draft or an unsigned amendment. |
| The index series | Stop and ask for it, or for the index publisher's download. |
| The price list | Carry on with the current prices in the notice, say so, and say that fixed-price parts could not be checked. |
| The purchase history | Carry on without the effect a year, say so, and ask for the volumes before the approval. |
| The policy | Use the approval limits held with the agreement and say so. If there are none, ask who approves. |
| Open orders | Say that confirmations at new prices were not checked. |
````

## references/price-clause-rules.md

````markdown
# How the tests read the agreement and test the claim

The scripts read the price terms from the agreement with patterns for the usual clause wording. Every term, its
value and its clause are listed in `model_in.json` under `terms` and on the "Contract terms" sheet. When an
agreement words a term differently and `load` reports it as not found, read the clause yourself and pass the value
with `--term key=value` on the `load` command, then tell the user which clause it came from.

## Terms

| Key | Meaning | Example clause wording | Example value |
|---|---|---|---|
| index_name | The reference index | "The reference is the Woodgrove Steel Index." | Woodgrove Steel Index |
| base_value | The base the index is measured from | "The base value is the average of the October, November and December 2024 values, 100.0." | 100 |
| base_months | The months behind the base value | as above | 2024-10,2024-11,2024-12 |
| avg_months | How many recent months are averaged | "the average of the three most recent monthly index values" | 3 |
| trigger | The movement needed before anyone may ask | "differs from the base value by more than 5.0 percent" | 5% |
| share | The part of the price that follows the index | "55 percent of the difference" | 55% |
| cap | The most the price may rise over the contract price in a period | "may not exceed the Annex A price by more than 8.0 percent" | 8% |
| prior_counts | Earlier adjustments count toward the cap | "An adjustment already applied ... counts toward the limit" | yes |
| notice_days | Notice needed before a new price applies | "at least 60 days before the new price applies" | 60 |
| fixed_marker, fixed_until | Parts with a fixed price period | "Parts marked F in Annex A are fixed until 30 June 2027." | F, 2027-06-30 |
| fx_base, fx_trigger, fx_share, fx_pair | The currency clause | "base rate of 1.0800 by more than 8.0 percent, 25 percent of that difference" | 1.08, 8%, 25% |
| only_clauses | The only clauses under which prices change | "they change only under clause 6 or clause 7" | 6,7 |
| no_other_charges | Prices include every surcharge | "No other charge may be added to an invoice." | yes |
| silence_not_acceptance | Silence is not acceptance of a change | "Silence ... is not acceptance of a change." | yes |

Percentages may be given as `55%` or `0.55`. Dates as `2027-06-30`.

## The tests

1. Index basis: the average of the `avg_months` most recent monthly values published before the notice month. A
   notice that uses the latest month alone, or a value not in the series, fails this step.
2. Base value: recomputed from the series for the base months, when the series reaches back that far.
3. Trigger: the change of the average from the base must be larger than the trigger, or nothing is due.
4. Adjustment: share times change, applied to the contract (Annex A) price, never to the current price.
5. Cap: the adjusted price may not exceed the contract price by more than the cap. Earlier adjustments are already
   inside the current price and count toward the cap.
6. Supported price per part: the contract price times one plus the capped adjustment, rounded to the cent. Fixed-price
   parts keep their current price.
7. Scope: a part with a fixed price period is out of the adjustment until its date.
8. Start date: the notice date plus the notice period. Earlier deliveries stay at the current price.
9. Surcharges and other elements (energy, labour, freight, packaging): unsupported unless a clause allows them.
10. Currency: the same months' average rate against the base rate and its trigger.
11. Effect a year: the price change times the quantities received in the last four complete quarters.
12. Open orders: a supplier confirmation at a price above the purchase order price is a conflict, and lines due
    before the earliest start show what the early date would cost.
13. Approval: the largest supported change on a part and the supported effect a year against the buyer's limits in
    the policy in force. Withdrawn or draft policy versions are set aside.

## Ranking

Findings are ordered so the decision reads first: unsupported money (largest amount a year first), then dates, the
decision, conflicts and the clean passes.
````

## references/writing-the-review.md

````markdown
# Writing narrative.json for the price claim check

Start from `working/price-run/narrative_template.json` and save the result as `working/price-run/narrative.json`.
Read `evidence.md` in full first. It holds every figure, the source of each one, the findings in the order of the
pack with the status the tests gave them, the people and the privacy flags.

Write it in two passes. In "Tests each claim", write the headline, the summary, the findings and the questions, then
run `check --stage tests`. In "Drafts the reply", add the approval note, the drafts, the manager note and the next
steps, then run `check` without a stage.

## Rules

- Take every number from evidence.md. Never compute a new figure in your head. If a figure is not in evidence.md,
  leave it out. The check rejects numbers it cannot find in the analysis.
- Money in US dollars with separators and no cents for amounts a year ("US$60,462"). Unit prices with cents and no
  sign ("42.19"). Percentages as evidence.md shows them ("3.9%", "7.15%").
- Dates in prose as "Friday 8 January 2027". Clause numbers as "clause 6.4".
- Put a citation after each fact: [S1] or [S2, S3]. Use only the ids listed under Sources.
- Keep every finding id and status exactly as in the template. The tests set the statuses, not the writer.
- Formal British English, short plain sentences, no contractions, no semicolons, no Markdown, no exclamation marks.
  No adjective such as "significant" without a number.
- Never say that anything was sent, accepted, approved or agreed. Drafts are drafts.
- Never repeat, summarise or hint at a personal remark listed under Privacy. Leave it out completely.
- Name people as evidence.md names them, with their role.

## Fields

| Field | What to write |
|---|---|
| headline | One sentence, at most 300 characters: what the supplier claims a year, what the agreement supports, on which parts and from which date. |
| summary | Two to four sentences: the index basis, what is not supported and why, the dates, and who decides. |
| findings[].title | The point in plain words, under 110 characters ("The new prices cannot apply before Friday 8 January 2027"). |
| findings[].what | Two or three sentences: what the supplier says, what the agreement and the data show, with numbers and citations. |
| findings[].why | One or two sentences: the money a year, the date or the risk. |
| findings[].action | One sentence: what to do next. |
| findings[].owner, confirm_with | Keep the suggestion from the template unless the files name someone better. |
| approval_note.recommendation | Three or four sentences for the approver: what to approve, on which parts, from when, what to decline and the effect a year, with citations. |
| approval_note.reasons | Two to four short reasons, each with its clause and a citation. |
| questions | Five to seven questions the approver is likely to ask, each with a suggested answer and sources: why not the claimed figure, whether the index rise is real, whether the supplier can ask again, deliveries before the start date, supply risk, precedents, who approved last time. |
| drafts | One entry per template draft. Keep `id`, `to` and `purpose`. Write `subject` and `body`. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the Microsoft 365 tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |
| next_steps | Two or three steps to run the check on every claim. The last one asks the Copilot administrator for capacity. |

## The reply to the supplier (draft `reply`)

The reply is the recommended response, to be sent only after the approver decides. It states Contoso's position
clause by clause, in this order, and only for the points that apply:

1. Thanks for the notice and any follow-up email, with their dates.
2. The index adjustment the agreement supports: the averaging rule, the average, the change from the base, the share,
   the adjustment over Annex A and on current prices, and the new unit price of each index-linked part.
3. The earliest start date under the notice clause, and that deliveries before it stay at the current prices.
4. The fixed-price parts by part number, and the date they are fixed until.
5. Any surcharge: declined, with the clause that rules it out.
6. Currency: no adjustment due, when that is the finding.
7. Any open order confirmed at a new price: the PO and item, and a request to confirm it again at the PO price.
8. That no price changes until Contoso confirms it in writing with an amended purchase order.

Keep it under 330 words and sign it with the buyer's name and role. It must never mention approval limits, the
approver, internal policies, Teams or internal discussions, other suppliers or their prices, or anything personal.
The check enforces this and checks that every unsupported point is covered.

## Statuses (set by the tests)

| Status | Meaning |
|---|---|
| Supported | The agreement allows it and the data proves it. |
| Partly supported | Part of it is allowed, for example a smaller increase than claimed. |
| Unsupported | The agreement does not allow it, or no evidence supports it. |
| Conflict | Two sources disagree, for example an order confirmation against the purchase order. |
| At risk | A date or deadline needs action soon. |
| Needs decision | A person must decide, usually the approver named in the policy. |
| Pass | A check that came out clean. |

## Example (one finding, from a different company)

```json
{
  "id": "F2", "key": "surcharge", "status": "Unsupported",
  "title": "The 2.0% freight surcharge has no basis in the agreement",
  "what": "Wide World Importers adds a freight surcharge of 2.0% on every invoice from 1 March [S4]. Clause 4.2 says the prices are delivered prices and include freight, and no clause allows a surcharge [S2].",
  "why": "At the last four quarters' volumes it would add US$18,240 a year [S3].",
  "action": "Decline the surcharge in the reply and point to clause 4.2.",
  "owner": "Kayo Miwa, Buyer", "confirm_with": "Robin Counts, Account manager, Wide World Importers"
}
```

Then run `python3 working/price-skill/price_claim.py check --work working/price-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/pc_analyse.py, scripts/pc_build.py, scripts/pc_common.py, scripts/pc_load.py, scripts/price_claim.py

## What a good run on its sample files finds

1. The notice prices October 2026 alone (117.5, 17.5% above the base) and asks for 9.6% over Annex A, which also breaks the 8.0% cap. Clauses 6.3 and 6.4 use the August to October average (113.0, 13.0% above the base), which gives 7.15% over Annex A and 3.9% on current prices for the six index-linked parts (Partly supported)
2. Fabrikam's email of 16 November adds a 1.2% energy surcharge on every invoice, worth US$23,065 a year. Clauses 5.1 and 5.2 allow no surcharge, and two surcharge claims from other suppliers were rejected for the same reason (Unsupported)
3. Two fixed-price parts (CM-FR-700 and CM-TR-220, fixed until 30 June 2027) sit inside the US$113,994 stated in the notice, worth US$16,296 a year (Unsupported)
4. The start date of 1 December gives 22 days of notice. Clause 6.6 needs 60, so the earliest start is Friday 8 January 2027. Ten open order lines worth US$209,196 are due before then (Unsupported)
5. The supported change (up to 3.94% on a part, US$60,462 a year) is above the buyer's limits of 3.0% and US$50,000, so the chief procurement officer decides. The 5.0% limit quoted in Teams comes from a withdrawn policy version (Needs decision)
6. Fabrikam's acceptance date of 20 November passed before the review and it says it will invoice the new prices from 1 December. Silence is not acceptance (clause 12.2). The chief procurement officer wants the check by Wednesday 25 November, before the call on Thursday 26 November (At risk)
7. Fabrikam confirmed PO 4500018821 item 20 (1,000 base plates) at 42.19 against the purchase order price of 39.69, which is US$2,500 more (Conflict)
8. The August to October EUR/USD average of 1.1350 is 5.1% above the base rate of 1.0800, below the 8.0% trigger, so no currency adjustment is due (Pass)
9. The April 2026 increase of 3.1% (October to December 2025 average of 105.6) was applied correctly to the six index-linked parts and counts toward the cap (Pass)
10. Procurement policy PP-07 version 2.0 (buyer limit 5.0% and US$100,000) was withdrawn on 30 June 2026 and is set aside (Set aside (check passes))
11. The index publisher's download of 16 October 2026 ends at September 2026. It agrees with the series for all 24 months it holds and is used only as a cross-check (Warning)
12. A remark in Teams about a Fabrikam employee's health is kept out of every output and draft (Pass (privacy guard))

## What it gives back

- Claim check workbook: Opens on a one-page summary with a waterfall from the amount claimed to the amount supported, and every claim line tested against its clause. Workbook.
- Claim check and approval note: The decision for the chief procurement officer, every finding with its sources, and the reply to the supplier as a draft that is never sent. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
