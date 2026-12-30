---
name: renewal-brief-drafter
description: |
  Prepares one corporate contract's renewal pack for a contract manager. Reads the signed agreement and every
  amendment with clause references, compares each term with billing and service delivery month by month, flags each
  difference with its clause, splits under-billing into what can and cannot be recovered under the back-billing
  rules, lists credits owed to the customer apart, works out the notice date, and drafts the billing correction
  request and the renewal brief. Delivers an Excel revenue recovery list that opens on a visual summary, a Word
  contract analysis with risks and sources, and a one-page web summary.
  Use when asked to "Help me analyze a corporate contract",
  "Prepare the renewal pack for this account",
  "What are we billing versus delivering?",
  "Which price terms were never applied?" or
  "Prepare the renewal brief and the billing correction request".
  Do NOT use for checking the billing plans of newly booked contracts across a queue, for negotiating or proposing
  prices, or for a legal opinion on a clause.
metadata:
  category: legal
  icon: Receipt
  version: "1.0.0"
---

# Contract renewal pack

## Overview

This skill helps a contract manager analyse one corporate contract before it renews. Cowork reads every agreement,
compares each term with billing and service delivery, flags each difference with its clause and drafts the
corrections and the renewal brief. The contract manager stays in charge: they choose the information, billing
operations and the commercial desk act on their items, and the general counsel decides what goes to the customer.
Scripts in `scripts/` do every calculation and build every file, so no amount or date is typed by hand. This may be
the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence at each
step, and keep messages short.

## When to use

- A corporate contract is within its renewal window, or the customer has asked for changes before renewing.
- Billing is suspected of drifting from the agreement: an increase not applied, sites added and not billed, credits
  not paid.
- A billing correction request has to go to billing operations with the clause, the invoices and the quantities.
- The general counsel or the account owner asks for the notice date or the customer's requests in one brief.
- Someone wants to try the scenario with the Contoso Telecom sample files.

## When NOT to use

- Checking the billing plans of many newly booked contracts. Run this for one account at a time.
- Negotiating with the customer or proposing prices. The pack sets out options and the commercial desk prices.
- Giving a legal opinion. Wording that can be read two ways is listed for counsel with both readings.
- Raising invoices, credits or changes in the billing system. The skill drafts the request only.

## Quick start

```
User: "Help me analyze a corporate contract"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/rbd-inputs/
3. Reads every agreement     rbd.py load
4. Compares with billing     rbd.py analyse
5. Flags each difference     read evidence.md, write narrative.json, rbd.py check
6. Drafts corrections        rbd.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/renewal-brief-drafter; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/renewal-brief-drafter 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name renewal-brief-drafter 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/rbd-skill/`. The references are in `$D/references/`.
2. Check that `rbd.py`, `rbd_load.py`, `rbd_analyse.py`, `rbd_findings.py`, `rbd_check.py`, `rbd_build.py`,
   `rbd_common.py`, `make_sample_files.py` and `cwkit.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the calculations.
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
   - "Use the sample files": made-up data for Contoso Telecom and its customer Northwind Traders, renewal in autumn
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the signed agreement and amendments, the billing and delivery exports,
     the pricing rules and renewal calendar, and the account notes and mail, and show you what I find before I use
     it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/rbd-inputs/

- Sample files: run `python3 working/rbd-skill/rbd.py sample --out working/rbd-inputs`. Tell the user these are 13
  made-up sources that stand in for what a contract manager uses before a renewal (the contract system, billing and
  service exports, the commercial policy library, the CRM, receivables, the service desk, the last account review,
  Outlook and Teams), plus a guide that answers anything you would otherwise ask. load reads the guide's "If Cowork
  asks" answers, such as the correction request date.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/rbd-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose. The four files on the scenario page (the services agreement, the billing and service export, the
  pricing rules and renewal calendar, and the CRM notes with the renewal email) are enough on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you use
  it.

## Step 3: Read every agreement (task "Reads every agreement")

1. Run `python3 working/rbd-skill/rbd.py load --in working/rbd-inputs --work working/rbd-run`.
2. Tell the user in three to five short lines what you found: the customer and the agreement, the terms read with
   their clauses (term, notice, rates, increase, service level, credits), the signed amendments, which file plays
   which part, and what was set aside and why (an unsigned draft amendment, an older export, the guide). Say what is
   missing and what that means, as load prints it.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - More than one customer in the files: ask which, then re-run load with `--customer "<name>"`.
   - No correction request date (load says "today, not given"): ask for the date the request will carry, because it
     sets the back-billing window. Offer today. Re-run load with `--request-date YYYY-MM-DD`.
   - The last invoice month to use, only if the export runs past the month the user wants: re-run with
     `--cutoff YYYY-MM`.
   - The general counsel's name, only if no file names one. It goes in the approval block.
   If load reports a term it could not read, read the clause yourself and add it to
   `working/rbd-run/terms_override.json` as `references/contract-rules.md` shows, then run load again. If load ends
   with exit code 2, the agreement or the billing export is missing: stop and say what is needed.

## Step 4: Compare with billing (task "Compares with billing")

1. Run `python3 working/rbd-skill/rbd.py analyse --work working/rbd-run`.
2. If it ends with exit code 2, an amendment the agreement refers to is missing or the invoice lines do not add up.
   Stop, show what analyse printed, say what could explain it (an amendment filed elsewhere, a partial export) and
   wait for the user. Never force the totals to agree.
3. The analysis works out the rate in force for every month (each annual increase on the rates then in force), the
   quantity the agreement allows (schedule plus signed amendments from activation), what was delivered and billed,
   the back-billing window, the service credits and the notice date. Tell the user in one or two lines, for example:
   "19 invoice months checked: US$326,800 billed against US$381,306 the agreement entitles. US$45,126 can still be
   recovered, US$2,100 is owed to the customer, and notice is due on Tuesday 1 December 2026."

## Step 5: Flag each difference (task "Flags each difference")

1. Read `working/rbd-run/evidence.md` in full.
2. Write `working/rbd-run/narrative.json` from `narrative_template.json`, following `references/writing-the-pack.md`.
   In short:
   - Every number comes from evidence.md or analysis.json, never from mental arithmetic.
   - Keep every id, title and status as the template gives them. The scripts rank the findings by date and amount.
   - Every finding names the clause and cites its sources (S1, S2 and so on).
   - Say where sources disagree and which one the pack follows. A draft amendment is shown, never applied.
   - Credits owed to the customer stay apart from the back-billing. Never net them.
   - The brief states the notice date first, then the customer's requests, the position, the risks and the options,
     with no prices.
   - Write five to eight questions the general counsel is likely to ask, with suggested answers and sources, the
     three drafts (billing correction request, note to the general counsel, note to the account owner) and the
     manager note.
   - Never repeat what evidence.md lists under Privacy.
3. Run `python3 working/rbd-skill/rbd.py check --work working/rbd-run` and fix everything it lists.

## Step 6: Draft the corrections and save (task "Drafts corrections")

1. Run:
   `python3 working/rbd-skill/rbd.py build --work working/rbd-run --out working/rbd-out --preparer "<user name and role>" --reviewer "<general counsel, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Contract manager"). The reviewer
   is the general counsel named in the files or the user's answer, else leave it empty. Build runs the check again
   and stops if narrative.json still has problems.
2. Publish the three files in working/rbd-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/rbd-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the date that cannot wait and who
   decides it, which file to open first (the workbook opens on its Summary sheet), and that the web page is the one
   to share with a manager. Offer one next step: the renewal brief on its own as a short Word document for the
   account owner, or, when the user worked on their own data, to put the three drafts in their Outlook drafts folder
   (never sent).
5. If the user asks for the renewal brief, run
   `python3 working/rbd-skill/rbd.py brief --work working/rbd-run --out working/rbd-out` and publish the file it
   writes the same way.

## Output

- **Revenue recovery list (Excel).** Opens on a Summary sheet: key figures (recoverable now, notice date, owed to the
  customer, not recoverable, billing short each month), the story, a bridge from billed to entitled in the
  recoverable months, the recovery list with status colours, the checks, how to read the workbook and links to every
  sheet. Then the Revenue recovery list (clause, months, under-billed, recover now, not recoverable, owed to the
  customer, to decide, action, owner), Findings, Correction lines, Billing check (every month and service, with a
  chart of billed against entitled), Terms and clauses, Key dates, Customer requests, Checks, Questions and open
  items, Drafts (not sent) and Sources.
- **Contract analysis with risks and sources (Word).** Key figures, the result in brief, the bridge, the findings at
  a glance, the renewal brief in the template's six sections (notice date first, customer requests, key dates,
  service and billing position, risks, options), the terms clause by clause, billing month by month, the draft
  billing correction request with the credits listed apart and the evidence behind each line, then the findings in
  detail, questions to expect, open items, the drafts, how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the bridge, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  contract manager can send to their manager.
- **Result card** in the chat, a short message and, on request, the renewal brief on its own.

## Guardrails

- Read only. Never send, post, submit or approve anything, never raise an invoice, a credit or a change in the
  billing system or the CRM, and never contact the customer.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never apply a draft or unsigned amendment, and never use an older export when a newer one exists. Say what was set
  aside and why.
- Never treat an amount as recoverable outside the back-billing window, and never net credits owed to the customer
  against amounts the customer owes.
- Never propose prices, rate freezes, discounts or concessions. Set out options and say who decides.
- Never state a legal conclusion on a clause. List it for counsel with the wording and both readings.
- Never invent a number, a date, a reason or a source. Mark a claim the evidence does not bear out as Unsupported and
  name who can confirm it.
- Privacy: name people by initials or by name and role, as the files do. Never repeat a personal phone number, a
  home address or a health detail.
- The pack is a draft until the general counsel approves what goes to the customer. Say so. Drafts stay drafts.
- Numbers come from the scripts. Do not copy figures from earlier reviews.

## Example

**Request:** "Help me analyze a corporate contract" with the sample files.

**Result** (check values for the sample, never copy them into a pack): 19 invoice months from April 2025 to October
2026, US$326,800 billed against US$381,306 that agreement MSA-2024-0187 entitles. Notice is due on Tuesday 1 December
2026 under clause 14.1 as replaced by Amendment 2, while the renewal calendar, the CRM and the Q3 account review show
31 December 2026, and the customer's board meets on 8 December (At risk). Sites S11 and S12, live since 1 September
2025, were never billed (US$40,981.64, of which US$35,213.64 recoverable) and the 3% increase of clause 9.2 was never
applied (US$13,524.36, of which US$9,912.36 recoverable): US$45,126 to recover for November 2025 to October 2026 and
US$9,380 outside the window. Outage credits of US$2,100 are owed to the customer and are kept apart from a Teams
proposal to offset them. June availability is 99.42% in monitoring and 99.60% in the service desk record (Conflict).
The customer's rate freeze and two new sites need the commercial desk, and the unsigned draft Amendment 3 is set
aside (Needs decision). The Q3 review's "billing in line with contract" rests on the value at signing (Unsupported).
Late payment interest of US$627.69 needs a decision, clause 11.2 goes to counsel, and SIP trunks, over-billing and
the volume discount check clean (Matched).
