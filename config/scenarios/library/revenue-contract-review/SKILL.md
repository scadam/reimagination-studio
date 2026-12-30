---
name: revenue-contract-review
description: |
  Checks that new contracts will be billed as signed, for a billing operations analyst. Reads every signed order form,
  master agreement and amendment for the non-standard contracts booked on the review day, compares each fee, ramp,
  uplift, waived month, date, payment term and overage rate with the booking and the billing plan, checks last month's
  usage overage against the invoices and the metering platform, prices each gap over the term with under-billing and
  over-billing kept apart, and drafts the plan corrections, the notes to the people who act on them and the revenue
  adjustment list with the approval level marked. Delivers an Excel workbook that opens on a visual summary, a Word
  document of the exceptions with sources and a one-page web summary. Use when asked to "help me make sure contracts
  are billed correctly", "start the revenue review for yesterday's contracts", "check the billing plans against the
  signed contracts", "find the billing gaps before the invoice run" or "draft the billing corrections and the revenue
  adjustment list". Do NOT use for posting journals or changing billing plans, a legal reading of a disputed clause,
  a full revenue recognition memo, or collections and credit decisions.
metadata:
  category: finance
  icon: Receipt
  version: "1.0.0"
---

# Contract-to-billing check

## Overview

This skill helps a billing operations analyst make sure that every new contract is billed as signed. Cowork reads
every agreement, compares it with billing, flags each difference and drafts the corrections. Gaps are priced over the
whole term, under-billing and over-billing are never netted, and each one cites the clause and the plan line. The
analyst stays in charge: they choose the information and confirm the document set, the Billing Lead enters the plan
corrections, the revenue accountant reviews the adjustments and the VP revenue operations decides how exceptions are
resolved. Scripts in `scripts/` do every calculation and build every file, so no number is typed by hand. This may be
the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence at each
step, and keep messages short.

## When to use

- Yesterday's bookings include contracts in the non-standard queue and their first invoices are close.
- The invoice run is coming and the plans must be right before the plan lock.
- A contract has ramped fees, an uplift, waived months, an acceptance or termination clause, or usage overage.
- Someone asks why the daily control passed while a client was billed wrongly.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Posting journals, changing a billing plan or issuing a credit memo. This skill drafts them for approval.
- A legal reading of a disputed clause. The pack states both readings and names who decides.
- A full revenue recognition memo for one contract, or an audit support pack.
- Collections, credit limits or disputes with a client.

## Quick start

```
User: "Help me make sure contracts are billed correctly"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/rcr-inputs/
3. Reads every agreement     rcr.py load, confirm the document set
4. Compares with billing     rcr.py analyse
5. Flags each difference     read evidence.md, write the findings in narrative.json, rcr.py check --part findings
6. Drafts corrections        write the drafts, rcr.py check, rcr.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/revenue-contract-review; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/revenue-contract-review 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name revenue-contract-review 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/rcr-skill/`. The references are in `$D/references/`.
2. Check that `rcr.py`, `rcr_common.py`, `rcr_load.py`, `rcr_analyse.py`, `rcr_check.py`, `rcr_build.py`, `cwkit.py`
   and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   agreement", "Compares with billing", "Flags each difference", "Drafts corrections". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Cloud Services, contracts booked on Thursday 19 November 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for yesterday's non-standard bookings, the signed agreements, the billing
     plans, usage and invoices, the revenue policy and the billing team's messages, and show you what I find before
     I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/rcr-inputs/

- Sample files: run `python3 working/rcr-skill/rcr.py sample --out working/rcr-inputs`. Tell the user these are 11
  made-up sources that stand in for what a billing operations team uses (the contract library, the order management
  and billing platform exports, the revenue subledger and policy, the CRM, the metering platform, the billing
  calendar and assurance log, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use the
  answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/rcr-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every agreement (task "Reads every agreement")

1. Run `python3 working/rcr-skill/rcr.py load --in working/rcr-inputs --work working/rcr-run`.
2. Tell the user in three to five short lines what you found: the company and the review day, the contracts in scope
   and any left out with the reason, the documents found for each contract and any signed by one party only, what was
   set aside and why (an unsigned draft, a superseded quote, the guide), and the sources not supplied (their checks
   will say Not checked). Say that any personal detail in the messages was removed on reading.
3. If load lists terms it could not read, open `working/rcr-run/contracts.md`, find the clause and add the term to
   `working/rcr-run/terms.json` with its doc, clause, the exact quote and `"by": "Cowork"`. Never guess a value. If a
   clause is missing from the files, leave the term out and say so.
4. The document set is the user's to confirm. With the sample files the guide confirms it: say so in one line and go
   on. Otherwise ask in one AskUserQuestion call, with at most three questions, only what the files do not settle:
   - The document set: "Confirmed, carry the exceptions as open points" or "Stop, I will add documents".
   - Review day unclear: ask, then re-run load with `--day YYYY-MM-DD`.
   - No gap threshold in the policy: offer 1,000 over the term or their own figure, and pass it to analyse with
     `--threshold`. No billing calendar: ask for the plan lock and pass it with `--lock "YYYY-MM-DD HH:MM"`.
   If load ends with exit code 2, the signed agreements, the billing plans or the queue are missing: say what is
   needed and stop.

## Step 4: Compare with billing (task "Compares with billing")

1. Run `python3 working/rcr-skill/rcr.py analyse --work working/rcr-run` (with `--threshold` or `--lock` if the user
   gave them).
2. If it ends with exit code 2, no contract in scope could be compared. Show the reason and wait for the user. Never
   compare against a draft or an assumed term.
3. Tell the user in one or two lines what the comparison found, for example: "Three of three plans differ from the
   signed contracts: US$X would be under-billed and US$Y over-billed over the terms. One live contract was billed on
   incomplete usage." The rules behind each figure are in `references/billing-rules.md`.

## Step 5: Flag each difference (task "Flags each difference")

1. Read `working/rcr-run/evidence.md` in full.
2. Copy `narrative_template.json` to `working/rcr-run/narrative.json` and write the headline, the summary, the
   `what`, `why` and `action` of every finding and five to nine questions the VP revenue operations is likely to ask,
   following `references/writing-the-exceptions.md`. In short:
   - Every number comes from evidence.md, never from mental arithmetic. Under-billing and over-billing stay apart.
   - Every fact cites its source (S1, S2 and so on) and names the clause and the plan line.
   - Keep each status unless the evidence says otherwise, and then choose only from its allowed list.
   - An unsigned draft, a superseded quote or an emailed request is not evidence. Say so and name who decides.
   - A clause that can be read two ways gets both readings and goes to the revenue accountant.
   - Never repeat a personal reason for someone's absence. Give the dates only.
3. Run `python3 working/rcr-skill/rcr.py check --work working/rcr-run --part findings` and fix everything it lists.

## Step 6: Draft the corrections and save (task "Drafts corrections")

1. Write the subject and body of every draft in narrative.json and the manager note. Each correction note covers one
   contract, quotes the clause, gives the exact plan change from the BC rows and the plan lock date, and names no other
   client. The notes to the Head of Sales Operations, the revenue accountant and the VP revenue operations ask for
   decisions. They are drafts and are never sent.
2. Run `python3 working/rcr-skill/rcr.py check --work working/rcr-run` and fix everything it lists.
3. Run:
   `python3 working/rcr-skill/rcr.py build --work working/rcr-run --out working/rcr-out --preparer "<user name and role>" --reviewer "<VP revenue operations, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Billing operations analyst").
   The reviewer is the VP revenue operations named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/rcr-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/rcr-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the corrections to enter and by when,
   the decisions needed and who makes them, which file to open first (the workbook opens on its Summary sheet) and
   that the web page is the one to share with a manager. Offer one next step, such as putting the draft notes in the
   user's Outlook drafts folder (only when they work on their own data, and never sent) or re-running after the
   corrections are entered.

## Output

- **Billing gaps and adjustments workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of
  under-billing and over-billing by contract, the gaps with their status, the checks, how to read the workbook and
  links to every sheet. Then Billing gaps (every signed term against the plan), Findings, Billing corrections (the plan
  lines now and as signed, with the effect and the date to enter them), Revenue adjustments (with the policy paragraph
  and the approval level), Contract terms (every term with its clause and words), Schedule by year (with a chart),
  Document set, Usage and invoices, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Contract-to-billing exceptions with sources (Word).** Key figures, the result in brief, the gaps at a glance, the
  gaps by contract, the daily control, the usage, the corrections for the plan lock, the revenue adjustment list, the
  documents reviewed, the findings in detail, questions to expect, open items, the correction drafts, how the pack
  was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the gaps chart,
  what Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change a billing plan, a booking or a revenue schedule, never post an entry, never issue an
  invoice or a credit memo, never send a message and never change a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Work from documents signed by both parties. An unsigned draft, a superseded quote revision or an emailed request is
  an exception, never evidence. Say which was set aside and why.
- Never net under-billing against over-billing, and never let a total that agrees stand for each contract.
- Never invent a clause, a fee, a selling price, a date or a signature. Mark what is not supported and name who can
  confirm it. Do not interpret a disputed clause: give both readings.
- Contract prices are confidential to each client. Each correction note covers one contract.
- Keep personal details out. Someone who is away is named with the dates only.
- Entries and corrections are proposals until the approver at the level in the policy approves them, and the VP
  revenue operations decides how exceptions are resolved. Say so.
- Numbers come from the scripts. Do not copy figures from an earlier pack.

## Example

**Request:** "Help me make sure contracts are billed correctly" with the sample files.

**Result** (check values for the sample, never copy them into a pack): of 12 files, 10 sources are used and 2 set
aside (the unsigned Woodgrove Bank draft order form v3 and the guide). Three contracts booked on Thursday
19 November 2026 are in scope and Relecloud, booked the day before, is left out. US$99,930 would be under-billed and
US$36,000 over-billed. Northwind Traders' plan and booking carry years 2 and 3 at 380,000 and 470,000 against 410,000
and 500,000 signed (US$60,000), because the booking used quote revision 2, which expired on 31 October 2026. Woodgrove
Bank's plan misses the 5 percent uplift (US$36,600) and matches the unsigned draft. Adventure Works' plan bills the
two waived months (US$36,000), the first on Tuesday 1 December 2026. A Trey Research meter file of 500 compute hours
missed the October rating (US$3,330). The daily control agrees within US$600 and hides the opposite gaps. Woodgrove's
emailed request to keep year 2 flat has no signed support, and Northwind's Amendment 1 is signed by the client only.
Six plan changes and eight revenue adjustments are proposed for the plan lock on Wednesday 25 November 2026 and go
to the Billing Lead's backup while the Billing Lead is away. 8 of 15 checks pass.
