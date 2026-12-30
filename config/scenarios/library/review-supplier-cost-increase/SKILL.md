---
name: review-supplier-cost-increase
description: |
  Reviews a supplier's cost increase request for a category manager and buyer. Reads the request, the supply
  agreement, its earlier adjustments and the supplier's emails, builds an evidence pack from the published indices,
  the clause terms, invoices and the category's sales and margin, tests each claim against the price adjustment
  clause (reference and latest months, weights, fixed share, notice, threshold, cap and products in scope) and tests
  every product's margin against the margin floor and shelf price holds. Delivers an Excel cost increase check that
  opens on a visual summary, a Word cost increase check and negotiation brief with the reply to the supplier as an
  unsent draft, and a one-page web summary. Use when asked to "help me review a supplier cost increase and my
  category", "check this supplier cost increase against the indices and our deal terms", "how much of this cost
  increase does the contract support", "prepare a negotiation brief for a supplier cost increase" or "draft a reply
  to the supplier's price increase letter". Do NOT use for running a tender, setting shelf prices, loading cost
  prices in the ERP or sending anything to a supplier.
metadata:
  category: analysis
  icon: Money
  version: "1.0.0"
---

# Supplier cost increase check

## Overview

This skill helps a category manager and buyer review a supplier's request to raise cost prices, and see what it
does to their category. Cowork reads the history, builds the evidence pack, tests each claim against the agreement,
the indices and every product's margin, and drafts the negotiation brief and the reply. The user stays in charge:
they choose the information, the Chief merchandising officer decides the position, and nothing is sent to the
supplier. Scripts in `scripts/` do every calculation and build every file, so no number is typed by hand. This may be
the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence at each
step, and keep messages short.

## When to use

- A supplier has sent a cost or price increase request, usually citing an index clause, and wants an answer by a
  date of its own.
- The buyer needs to know how much of the request the contract and the published indices support, and what it does
  to the margin of each product in the category.
- A call with the supplier or the trading meeting is coming up and a negotiation brief is needed.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Running a tender or comparing offers from several suppliers.
- Negotiating new terms or a renewal from scratch. This skill tests a request against the terms that are signed.
- Setting shelf prices, loading cost prices in the ERP, changing purchase orders or approving an increase.

## Quick start

```
User: "Help me review a supplier cost increase and my category"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/cost-inputs/
3. Reads the history           cost_increase.py load
4. Builds the evidence pack    cost_increase.py analyse
5. Tests each claim            read evidence.md, write narrative.json (tests part), cost_increase.py check --stage tests
6. Drafts the reply            finish narrative.json, cost_increase.py check, cost_increase.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/review-supplier-cost-increase; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/review-supplier-cost-increase 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name review-supplier-cost-increase 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/cost-skill/`. The references are in `$D/references/`.
2. Check that `cost_increase.py`, `ci_load.py`, `ci_analyse.py`, `ci_check.py`, `ci_build.py`, `ci_common.py`,
   `cwkit.py` and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the calculations.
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
   - "Use the sample files": made-up data for Contoso Fresh Markets and a Fourth Coffee price increase request of
     November 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the supplier's request and emails, the supply agreement, the index
     series, your category's sales and margin and the cost increase procedure, and show you what I find before I
     use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/cost-inputs/

- Sample files: run `python3 working/cost-skill/cost_increase.py sample --out working/cost-inputs`. Tell the user
  these are 13 made-up sources that stand in for what a buyer uses when a supplier asks for more money (the
  supplier's letter, email and open-book breakdown, the contract management system, the market data service, the
  merchandise planning system, ERP purchasing, the policy library, Teams and meeting notes), plus a guide that
  answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/cost-inputs/. Zip
  files and emails with attachments are fine. For a named SharePoint or OneDrive folder, list it and download every
  file. Do not search beyond what the user chose. The four files on the scenario page (the request letter, the
  agreement extract, the indices and the category sales and margin) are enough on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads the history (task "Reads the history")

1. Run `python3 working/cost-skill/cost_increase.py load --in working/cost-inputs --work working/cost-run`. It reads
   the review date and the decider from the sample guide. With other files add `--review-date YYYY-MM-DD` when the
   user gives one (without it, today is used) and `--decider "<name>"` when the user names the decider.
2. Tell the user in three to five short lines what you found: the request (supplier, date, size, products and the
   date asked), the agreement and its price terms, the index extract and its latest month, the category data and
   its margin floor, and anything set aside and why (an unsigned draft, an older index download, the guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - More than one request: ask which to test, then re-run load with `--request "<part of the file name>"`.
   - A price term reported as not found: read the clause yourself, show the user the wording and the value you read,
     and re-run load with `--term key=value` (keys in `references/cost-clause-rules.md`).
   - No margin floor in the category file: ask for it and pass `--floor <percent>`.
   - No category sales and margin file: ask for it, because without it the margin test and the yearly effect are
     left out.
4. If load ends with exit code 2, a required source is missing (the request, the agreement's price clause or the
   index series). Stop, say which one, and ask for it. Never test a request against a draft or unsigned agreement.

## Step 4: Builds the evidence pack (task "Builds the evidence pack")

1. Run `python3 working/cost-skill/cost_increase.py analyse --work working/cost-run`. It lines up the index series
   and their publication dates, the clause terms, the Schedule 2 prices, the adjustment history, the category's
   products and margins, the invoices and open orders and the dates, with a source locator for every figure. It
   writes `analysis.json`, `evidence.md` and `narrative_template.json`.
2. If it ends with exit code 2, stop and show what is missing. Never fill a gap with an assumed value.
3. Tell the user in one or two lines what the pack holds, for example: "The evidence pack lines up 12 months of four
   indices, 14 products and 84 invoice lines. 13 of 18 checks passed."

## Step 5: Tests each claim (task "Tests each claim")

1. Read `working/cost-run/evidence.md` in full. The tests have already set the status of every claim and finding:
   Supported, Partly supported, Unsupported, Conflict, At risk or Needs decision.
2. Start `working/cost-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`. In this step write the headline, the summary, every finding (title, what, why,
   action) and five to seven questions the decider or the supplier is likely to ask. In short:
   - Every number comes from evidence.md, never from mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on) and names the clause, sheet or message behind it.
   - Keep every finding id and status exactly as the template gives them.
   - Say plainly where the request departs from the agreement: the index month, the fixed share, the products in
     scope, the cap, the notice and the holds.
   - Never quote individual pay from a supplier's breakdown, completely.
3. Run `python3 working/cost-skill/cost_increase.py check --work working/cost-run --stage tests` and fix everything
   it lists.
4. Tell the user in one or two lines, for example: "Fourth Coffee asks for 6.8%, US$648K a year. The clause supports
   4.3% on 12 products, US$382K a year, and the notice came too late for 1 January."

## Step 6: Drafts the reply and saves (task "Drafts the reply")

1. Finish narrative.json: the negotiation brief (heading, position, counter, fallbacks, points to hold firm on and
   our position on every point), the drafts in the template (the reply to the supplier, the note to the Chief
   merchandising officer, and the notes to pricing and accounts payable when the template has them), the manager
   note and two or three next steps. The reply states the position clause by clause, accepts nothing and never
   mentions margins, the margin floor, shelf prices, approval limits, the procedure, internal names or Teams.
2. Run `python3 working/cost-skill/cost_increase.py check --work working/cost-run` and fix everything it lists.
3. Run:
   `python3 working/cost-skill/cost_increase.py build --work working/cost-run --out working/cost-out --preparer "<user name and role>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Category manager and buyer").
   Add `--reviewer "<name>"` only when the user names the decider and no file does.
4. Publish the three files in working/cost-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/cost-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence (asked, supported, challenged a year),
   the decision the Chief merchandising officer must take and by when, which file to open first (the workbook opens
   on its Summary sheet), and that the reply to the supplier is a draft in the document and on the "Drafts (not
   sent)" sheet. Offer one next step: when the user worked on their own files, to put the drafts in their Outlook
   drafts folder (never sent), or to run the check again when the supplier answers.

## Output

- **Cost increase check (Excel).** Opens on a Summary sheet: key figures, the story, a waterfall from the amount
  asked to the amount supported, each claim with its status, the checks and how to read the workbook. Then Claim
  check (one row per claim with points and US$ a year), Findings, Index test (live formulas), Index data (with a
  chart), Products and margin (live formulas and a chart against the floor), Negotiation brief, Timeline, Contract
  terms, Invoice check, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Cost increase check and negotiation brief (Word).** Key figures, the result in brief, the waterfall, findings at
  a glance, the negotiation brief (position, counter, fallback options, points to hold firm on, a point by point
  table), how the request compares with the clause, the effect on the category, the dates that decide the timing,
  invoices, findings in detail, questions to expect, open items, the drafts (never sent), how the check was
  prepared, sources and an approval block.
- **What Cowork did (web page).** One page to share with a manager: the result, the waterfall, the steps, the items
  for review, how to read the files, the KPI this work moves and a note for the manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or submit anything, never reply to the supplier, and never accept, approve or load a
  price, change a purchase order or a shelf price, or edit a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Test the request only against the signed agreement and signed plans. Say which versions were set aside and why.
- Never invent a number, a reason or a source. Mark a claim without a clause or evidence Unsupported and name who
  can confirm it.
- A date the supplier sets does not bind the retailer unless the agreement says so, and silence is not acceptance.
- Internal margins, the margin floor, approval limits, internal discussions and other suppliers' terms never appear
  in the reply to the supplier.
- Keep individual pay and other personal details from the supplier's files out of every output and draft.
- The check is a draft until the Chief merchandising officer decides. Say so.

## Example

**Request:** "Help me review a supplier cost increase and my category" with the sample files.

**Result** (check values for the sample, never copy them into a pack): Fourth Coffee's letter of Monday 9 November
2026 asks for 6.8% on 14 products from 1 January 2027, US$648K a year. The clause supports 4.3% on the 12 Schedule 2
products, US$382K a year, so US$267K a year is challenged with evidence. Green coffee is measured to September 2026
(157.6, +11.0%, 5.5 points) rather than October 2026 (151.8, +6.9%, 3.45 points), the 25% fixed share is claimed
(0.4 points), FC-DC-250 and FC-WB-1KG are outside Schedule 2 (US$45K) and the 7.5% cap in the email comes from an
unsigned draft amendment, which is set aside. The notice came 53 days before 1 January 2027 rather than 60, so the
next adjustment date, 1 July 2027, falls after the agreement ends on 30 June 2027. Four promoted products are held to
31 March 2027 under the joint business plan (Conflict). FC-ES-500 and FC-DK-500 fall below the 25% floor at 4.3%,
although the category margin stays at 27.3%. FC-HB-500 was invoiced at US$5.75 against US$5.60 (US$4,680). 13 of 18
checks pass. With only the four files from the scenario page, the figures are the same, the promoted products are
At risk rather than a Conflict, and there are nine findings.
