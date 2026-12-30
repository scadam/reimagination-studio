# Packaged skill: revenue-contract-review

Scenario page: "Help me make sure contracts are billed correctly" (Technology and IT services; Billing operations analyst).

## SKILL.md

````markdown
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
````

## references/billing-rules.md

````markdown
# The billing rules the scripts apply

These are the rules behind every figure in the pack, so that Cowork can explain them and the user can check them.
The scripts apply them. Cowork never recomputes a figure by hand.

## Scope

- The review day is the previous business day unless the user names another (`--day`). A queued contract booked on
  another day is left out with its reason. Standard bookings on the day are named and left to the price book.
- Each contract in scope needs its signed agreement and its billing plan. Without them it is listed as not compared.

## The documents

- A document is in force only when both parties have signed it. A document signed by one party is listed as not in
  force, its terms are shown and not used, and it is not expected on the booking.
- Drafts ("DRAFT", "for negotiation", "not for signature", no signatures) and superseded quote revisions are set aside.
  When a plan matches a draft or a booking matches a superseded quote, that is reported as the likely cause.

## The signed schedule

- From the term (start, end, months), the fees (by year or flat, annual or monthly), the uplift, the waived months,
  the billing frequency and timing (in advance or in arrears) and the payment terms in the agreements in force.
- Annual fees are compared by contract year. Monthly fees are compared month by month and summed by contract year.
- A waived month carries no fee. A plan that bills it is over-billing for that month.

## Pricing each gap

- Under-billing and over-billing are computed separately for each contract year and never netted, inside a contract or
  across contracts.
- Gaps at or above the policy threshold over the term are reported. Smaller gaps are listed as below the threshold.
- Same money on other dates, or other payment terms, is "Timing only".
- An overage line is checked for its rate, its allowance and whether its periods reach the last month of the term.

## The booking and the daily control

- The booked value must equal the signed fixed fees, and the term dates, payment terms and documents recorded must
  agree with the signed documents.
- The daily control compares the plans with the bookings in total. When that total agrees while gaps exist contract
  by contract, the control is reported as an exception.

## Live contracts

- Overage due is (rated usage minus the committed quantity, when positive) times the overage rate. It must equal the
  overage billed and the invoice line.
- When a metering export is supplied, rated usage must equal metered usage. Meter files received after the rating
  cut-off are listed, and the overage is recomputed on the metered usage.
- The roll-forward must tie: opening deferred revenue minus opening unbilled receivable, plus billing, minus revenue,
  equals the same difference at closing.

## Corrections and revenue adjustments

- Corrections are proposed plan lines: the signed fees as runs of equal invoices, compared with the current lines.
  They go to the Billing Lead, or to the backup when the Billing Lead is away before the plan lock.
- Revenue adjustments list the revenue effect of each gap and of the contract terms: a transaction price correction,
  an allocation to services given at no charge (relative standalone selling price, the price row in effect on the
  contract date, the nearest end of the range when a stated price is outside it), recognition held for acceptance,
  a contract term to decide when a termination-for-convenience clause can be read two ways, and usage revenue
  recorded after the month closed.
- The approval level comes from the policy by amount. Nothing is posted.

## Ranking

1. Priced gaps, largest first, under-billing and over-billing listed apart.
2. Items that change or block a correction: unsupported requests, documents not in force.
3. Revenue decisions.
4. Control and timing risks, such as the plan lock.
5. Clean passes.
````

## references/finding-sources.md

````markdown
# Finding the sources in Microsoft 365 ("Search my Microsoft 365")

Use this only when the user chose to search. Search with the user's permissions, read only, and show the user what
you found before you use any of it. Never search beyond what the work needs, and never move, share or change a file.

## What to look for, in this order

| Need | What it is | Where it usually lives | Search terms |
|---|---|---|---|
| Required | The non-standard queue and the bookings for the review day | Order management export in a SharePoint library or OneDrive folder of the revenue operations team | "non-standard queue", "bookings", the review date |
| Required | The billing plan for each queued contract | Subscription billing platform export, often in the same folder | "billing plan", "plan lines", contract numbers |
| Required | The signed agreements: master agreement, order forms, amendments, side letters | Contract library on the legal or deal desk SharePoint site, by client | the client name, "order form", "amendment", contract numbers |
| Required | The revenue and billing policy (gap threshold, approval levels, plan lock) | Accounting policy library | "revenue policy", "billing gaps", "entry approval" |
| Optional | Invoices issued and rated usage for live contracts | Billing platform exports | "invoices", "usage", the month |
| Optional | The selling price table and the revenue roll-forward | Revenue subledger exports, pricing committee site | "SSP", "standalone selling price", "roll-forward" |
| Optional | The metering export | Usage data team's folder | "metering", "meter files", the month |
| Optional | CRM quotes and opportunities | CRM export | the quote number on the booking |
| Optional | The billing calendar and team cover | Billing operations SharePoint site | "billing calendar", "plan lock", "cover" |
| Optional | The billing assurance log and its open items | Billing operations SharePoint site | "assurance log", "billing gaps" |
| Optional | Mail from sales, the deal desk and the e-signature service about these clients | Outlook | the client names, "amendment", "pricing", "envelope" |
| Optional | The billing operations channel | Teams | "plan lock", the client names |
| Optional | The finance directory (who approves, who receives corrections) | Microsoft 365 directory or a directory sheet | role names |

## How to search

1. Use enterprise search for files (SharePoint and OneDrive) with the terms above and the review day. Prefer the most
   recent export for the day, and the signed PDF over any Word version.
2. Use the mail search for messages in the last 30 days that name the queued clients or their contract numbers.
3. Use the Teams search for the billing channel messages in the last 10 days.
4. List what you found in one short message: file name, where it is, what it stands for, and anything that looks like
   a draft, a superseded version or a duplicate. Ask the user to confirm with one AskUserQuestion call.
5. Download only the confirmed files into `working/rcr-inputs/`. Never download a whole library.

## What to set aside

- Drafts and unsigned versions of any agreement ("DRAFT", "for negotiation", "not for signature", no signatures).
- Superseded quote revisions and expired price tables.
- Anything about a contract outside the review day, unless the user asks for it.
- Personal files and messages that are not about these contracts.
````

## references/writing-the-exceptions.md

````markdown
# Writing the contract-to-billing exceptions (narrative.json)

Cowork writes only the words. The scripts have already read the agreements, compared every term, priced every gap,
proposed the plan corrections and the revenue adjustments, and chosen who receives each note. Read
`evidence.md` in full, then fill `narrative_template.json` and save it as `narrative.json`. Run `rcr.py check` and fix
everything it lists.

## Rules for every text

- Formal British English, full sentences, plain words. No contractions, no semicolons, no Markdown or HTML.
- Copy every number from evidence.md. Never add, subtract or round in your head. Money in US dollars as
  `US$60,000` (whole dollars, cents only where the evidence has them). Dates as "Wednesday 25 November 2026".
- Cite the file behind each fact as `[S1]` or `[S1, S2]`, using the source ids in evidence.md.
- Name the clause and the plan line: "clause 4.1 of Order Form 1", "plan line 2". A reader must be able to find both.
- Under-billing and over-billing are always stated apart. Never net them, never write a "net gap".
- Only documents signed by both parties are evidence. An unsigned draft, a superseded quote revision or an emailed
  request is not. Say what it is and why it is not used.
- Do not use the words "promise" or "guarantee". Write "request", "commitment" or "assurance" instead.
- Never say that anything was sent, posted, approved, changed or corrected. Everything is a draft or a proposal.
- Personal details stay out. If someone is away, give the dates only, never the reason.
- Contract prices are confidential to each client. A correction note covers one contract and names no other client.

## Headline (one sentence, under 300 characters)

The result that matters most: how much would be under-billed and over-billed, over how many contracts, and what has to
happen before the plan lock. Example shape: "Three of yesterday's contracts would be under-billed by US$X and one
over-billed by US$Y over their terms, and all four corrections are drafted for the plan lock on Wednesday 25 November
2026."

## Summary (three or four sentences)

1. The largest gap and its cause, with citations.
2. The over-billing, and when the first wrong invoice would go out.
3. The decisions needed (an unsupported request, a document not in force, revenue terms) and who decides.
4. Optional: what the checks found that a total would hide, or the late usage.

## Findings (what, why, action for each id)

- `what`: the facts in two to four sentences: the signed term with its clause, what the plan or booking does instead,
  the amount over the term, and the cause when the evidence shows it (a superseded quote revision, a draft, a
  booking template, a late meter file). Mention a log entry or an open item with the same cause.
- `why`: the consequence in one or two sentences: money not billed, a client invoiced for a waived month, a revenue
  schedule that starts too early, a control that cannot see the problem.
- `action`: who does what, by when, in one or two sentences, naming the person from evidence.md (the Billing Lead or
  the backup, the revenue accountant, the VP revenue operations, the Head of Sales Operations). Point to the correction
  (BC-01) or adjustment (RA-02) it relates to.
- Keep the status. Change it only to one in its `allowed` list, and only when the evidence supports the change.
- For a clause that can be read two ways (a termination right "after month 18 on 90 days notice"), state both readings
  with their amounts and leave the choice to the revenue accountant.
- For a Pass, say what was checked and what agreed, briefly.

## Drafts (subject and body for each id, never sent)

- Correction note to the Billing Lead or the backup (one per contract): greeting with the first name, the clause and
  what it says, the plan line and what it does now, the exact change (from the BC rows), the effect over the term,
  the plan lock date, and the sign-off with the user's first name. Keep it under 160 words.
- Usage note: the meter file, the hours or units not rated, the amount, the request to re-rate and to add the
  one-off line to the next invoice, copied to the usage data engineer.
- Note to the Head of Sales Operations: the amendment is signed by the client only, it stays off the booking and
  the plan until countersigned, and a decision is needed. Do not ask anyone to sign. Ask for a decision.
- Note to the revenue accountant: the RA rows, which ones need a decision, and the approval level for each.
- Note to the VP revenue operations: the decisions needed before the plan lock, each in one line with a
  recommendation that follows the signed documents and the policy.
- Write in the user's voice. Use "Could you", "Please", "I would like". End with the user's first name.

## Questions (five to nine)

The questions the VP revenue operations is likely to ask, with a suggested answer of one to three sentences and the
sources. Good ones: why the daily control did not catch the gaps, whether the account executive's request can be
honoured, what happens if the corrections miss the lock, why the same causes recur, what the revenue adjustments mean
for the December close, who approves each adjustment.

## Manager note (four or five sentences)

In the user's voice: what Cowork did, the result in figures, that everything stayed in the Microsoft 365 tenant and
nothing was sent or posted, and a plain request for more Cowork capacity to run the check every business day. Never
present time saved as money.
````

## Its scripts (8): scripts/cwkit.py, scripts/make_sample_files.py, scripts/rcr.py, scripts/rcr_analyse.py, scripts/rcr_build.py, scripts/rcr_check.py, scripts/rcr_common.py, scripts/rcr_load.py

## What a good run on its sample files finds

1. Northwind Traders (CN-26-1187): plan lines 2 and 3 bill 380,000 and 470,000 against 410,000 and 500,000 in clause 4.1, so US$60,000 is under-billed. The booking (1,170,000 against 1,230,000 signed) was keyed from quote Q-26-0412 revision 2, which expired on 31 October 2026 (Under-billed)
2. Woodgrove Bank (CN-26-1190): the plan bills 20,000 a month for all 36 months and misses the 5 percent uplift, 12,000 in year 2 and 24,600 in year 3 (US$36,600). It matches the unsigned draft v3, which is set aside (Under-billed)
3. Adventure Works (CN-26-1193): the plan bills December 2026 and January 2027, which clause 4.2 waives (US$36,000), and the December run preview already holds invoice PRE-1203 for 18,000 (Over-billed)
4. Trey Research (CN-26-0310): 5,370 compute hours metered against 4,870 rated, because the 31 October meter file of 500 hours missed the rating cut-off, so 370 hours (US$3,330) were neither billed nor recognised. The log shows the same cause in August (Under-billed)
5. Woodgrove Bank: the account executive's email asks to keep year 2 flat. No signed amendment exists and clause 13.2 requires one (Unsupported)
6. Northwind Traders Amendment 1 (two training days) is signed by the client only, the e-signature envelope waits for the Contoso signer, and it is rightly not on the booking (Needs decision)
7. Adventure Works acceptance (clause 6.1, go-live on 15 January 2027, US$33,000 of the draft schedule at risk) and the termination-for-convenience clauses of Northwind Traders (month 18) and Adventure Works (month 12), each read two ways (Needs decision)
8. Northwind Traders implementation at no charge: 83,864 allocated by relative selling price with the row in effect from 1 July 2026. The superseded row (to 30 June 2026) would give 75,115 and is not used (Needs decision)
9. The daily control: plans of 2,322,000 against bookings of 2,322,600, a difference of US$600 that hides 36,600 under-billed and 36,000 over-billed (Exception)
10. The plan lock for the December run is Wednesday 25 November 2026 at 17:00 and the Billing Lead is away from 23 to 27 November, so the corrections go to the backup. The reason for the leave is personal and stays out of every output (At risk)
11. October overage recomputes for the six other live contracts (four billed exactly, two under commitment) and the roll-forward ties for all seven (Pass)
12. Term dates, payment terms (90, 30 and 45 days) and overage rates on the three plans match the signed documents. The overage lines stop one period before the end of each term, an open item for the Billing Lead (Pass)

## What it gives back

- Billing gaps and adjustments workbook: Opens on a one-page summary with every gap priced, then the plan corrections, the revenue adjustment list with the approval level for each and every term read from the agreements. Workbook.
- Contract-to-billing exceptions with sources: Every exception with its clause and plan line, the corrections for the plan lock, the revenue adjustment list and the billing correction drafts. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
