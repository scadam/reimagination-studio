# Packaged skill: trade-claim-pack

Scenario page: "Help me with trade claims notification and recovery" (Trading houses and conglomerates; Trade operations and claims officer).

## SKILL.md

````markdown
---
name: trade-claim-pack
description: |
  Builds the claim pack for a trade operations and claims officer when goods arrive damaged, short or not to
  specification, and watches every open claim in the register. Reads the loss report, the survey and the shipment
  documents, finds the evidence each party needs, applies the claims playbook to set every notice and time-bar date
  (the earliest where sources differ), works out each party's claim with its limit or deductible, and drafts notices
  and replies that are never sent. Delivers an evidence checklist and claim workbook that opens on a visual summary, a
  Word claim pack with the drafts, and a one-page web summary. Use when asked to "Help me with trade claims
  notification and recovery", "start a claim for this damage report", "build the claim pack for this shipment", "we
  have a shortage on this B/L, prepare the claim", "which open claims have deadlines coming up" or "draft the notice of
  claim to the carrier". Do NOT use for accepting, refusing or negotiating a settlement, for claims already with
  external counsel or in arbitration, or for sending anything.
metadata:
  category: operations
  icon: ClipboardTask
  version: "1.0.0"
---

# Trade claim pack

## Overview

This skill helps a trade operations and claims officer protect every right of recovery when a loss is reported.
Cowork reads the case, finds the documents, applies the claims playbook and drafts the notices and replies. The
officer stays in charge: they choose the information and send the drafts, and the Head of trade operations approves
every amount, offer, extension and suit. Scripts in `scripts/` do every date, count, amount and check and build every
file, so nothing is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are
about to do and why in one sentence at each step, and keep messages short.

## When to use

- A customer, warehouse or sales desk reports goods damaged, short or off specification.
- A survey shows a loss and a notice period to the carrier, the insurer or the supplier is running.
- A claim file is incomplete: documents missing, amounts not worked out or notices not drafted.
- The claims officer wants this week's view of open claims: time bars, chasers, requests and offers.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Accepting, refusing or negotiating a settlement offer. The Head of trade operations decides.
- A dispute already with external counsel or in arbitration. Counsel directs the file.
- Sending notices, changing the claims register or any system. The officer does that after review.

## Quick start

```
User: "Help me with trade claims notification and recovery"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/claim-inputs/
3. Reads the case            tcp.py load, then tcp.py analyse
4. Finds the documents       report what is on file and what is missing
5. Applies the policy        report the dates, the amounts and the open claims
6. Drafts the reply          read evidence.md, write narrative.json, tcp.py check, tcp.py build, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/trade-claim-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/trade-claim-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name trade-claim-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/claim-skill/`. The references are in `$D/references/`.
2. Check that `tcp.py`, `tcp_common.py`, `tcp_load.py`, `tcp_analyse.py`, `tcp_check.py`, `tcp_build.py`,
   `make_sample_files.py` and `cwkit.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   case", "Finds the documents", "Applies the policy", "Drafts the reply". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock to "I will use the files you
   attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Trading Group, a coffee shipment delivered in November 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the loss report, the shipment documents, the claims playbook, the claims
     register and the mail about the claim, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/claim-inputs/

- Sample files: run `python3 working/claim-skill/tcp.py sample --out working/claim-inputs`. Tell the user these are
  13 made-up sources that stand in for what a claims officer uses (the trade system's shipment file, the claims
  mailbox and the surveyor's report, the claims playbook, the claims register, the carrier's conditions, a terminal
  export, the claims channel in Teams and four mails), plus a guide that answers anything you would otherwise ask.
  Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/claim-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The four files on the scenario page (shipment documents, loss and survey report, playbook,
  claims register) work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found (files, and mail and messages by
  sender and date) and ask them to confirm before you use it.

## Step 3: Reads the case (task "Reads the case")

1. Run `python3 working/claim-skill/tcp.py load --in working/claim-inputs --work working/claim-run`.
2. Tell the user in three to five short lines what you found: the shipment (B/L, vessel and route), the loss as
   reported, the date the deadlines are counted from, which file plays which part, and anything set aside and why
   (site notes, an older playbook, the guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No date to count from, or the user wants another: ask, then re-run load with `--as-of YYYY-MM-DD`.
   - More than one shipment and the loss report names no B/L: ask, then re-run load with `--bl <number>`.
   - The Head of trade operations' name, only if no file names them: pass it with `--head "<name>"`.
   If load ends with exit code 2, a required source is missing (the loss report or survey, the bill of lading, or
   the playbook's time limits). Stop, say what is needed and wait. Never set a date from memory.
4. Run `python3 working/claim-skill/tcp.py analyse --work working/claim-run`. If it ends with exit code 2, stop and
   give its reason: the register already holds a claim for this B/L (tell the officer before opening a second
   one), the files show no loss, or there is no date to count from.
5. Tell the user in one line, for example: "New claim CLM-26-032 for B/L FMR-PD-26-0912: 118 bags wet in two
   containers, and 20 bags invoiced but never loaded."

## Step 4: Finds the documents (task "Finds the documents")

The analysis matches every document to the playbook's checklist for the carrier, insurance and supplier claims, with
what is on file, what is partial or missing and who holds it. It compares the bag count of every source down to each
container, finds what a total hides, and sets aside drafts and superseded files.

Tell the user in one or two lines, for example: "7 of 14 documents are on file. The delivery receipt (customer), the
photographs (surveyor) and the loading tally (supplier) are missing, and the survey was not joint."

## Step 5: Applies the policy (task "Applies the policy")

The analysis sets every notice and time-bar date from the playbook, the certificate, the contracts and the carrier's
conditions, takes the earliest where they differ, and marks each date Late, Due today, Urgent, Due soon or On track.
It works out each party's claim with its limit or deductible, decides who is liable, checks every open claim in the
register (time bars, extensions, requests, offers, missing dates, chasers) and the notice history behind the KPI.

Tell the user in two or three lines, the passed date first as the playbook asks: for example "The carrier's 3-day
notice period ended on Saturday 21 November 2026 on the earliest reading, so its notice goes today, dated today. The
supplier notice is due today and the insurer's on Tuesday 24 November 2026." Then one line on the amounts and one on
the open claim most at risk.

## Step 6: Drafts the reply (task "Drafts the reply")

1. Read `working/claim-run/evidence.md` in full.
2. Write `working/claim-run/narrative.json` from `narrative_template.json`, following
   `references/writing-claim-notices.md`. In short:
   - Every number, date and ID comes from evidence.md, never from mental arithmetic. Cite sources as [S1].
   - Keep each finding's status. Write `what` with citations, `why` and the `action`.
   - Finish each draft from its starting text. Keep the playbook wording word for word, name the B/L or claim, put
     no amount in any draft to a counterparty or the customer, and never admit fault, say a limit was missed, waive
     a right, accept an offer or grant an extension. No source tags in drafts.
   - Write five to eight questions with suggested answers, the headline, the summary, the decisions note and the
     manager note.
3. Run `python3 working/claim-skill/tcp.py check --work working/claim-run` and fix everything it lists.
4. Run:
   `python3 working/claim-skill/tcp.py build --work working/claim-run --out working/claim-out --preparer "<user name and role>" --reviewer "<Head of trade operations, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Trade operations and claims
   officer"). The reviewer is the Head of trade operations named in the files or the user's answer, else leave it
   empty.
5. Publish the three files in working/claim-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
6. Show the result card: pass `working/claim-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
7. Under the card, write no more than 120 words: the passed or urgent date first, the notices to send today and who
   approves the amounts, which file to open first (the workbook opens on its Summary sheet, and the claim pack holds
   every draft), and that the web page is the one to share with a manager. Offer one next step, such as placing the
   drafts in the user's Outlook drafts (only on the user's own data, and only as drafts) or running the recovery
   tracker again next Monday.

## Output

- **Evidence checklist and claim workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of
  when each date falls due, the most urgent dates with status colours, the checks and how to read the workbook. Then
  Notices and time limits (every date with its basis, the other readings and the owner), Findings, Evidence
  checklist, Claim calculation (live formulas), Claim by party (before and after limits), Recovery tracker (every
  claim in the register), Notice history (the KPI), Checks, Questions and open items, Drafts (not sent) and Sources.
- **Claim pack and notices (Word).** Key figures, the result in brief, findings at a glance, what happened, who is
  liable and why, every notice and time-bar date, the claim amounts, the evidence and who holds what is missing, the
  open claims that need action this week, the decisions for the Head of trade operations, findings in detail,
  questions, open items, every draft (not sent), how the pack was prepared, sources and the approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  officer can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a notice, a claim or a message, never post in Teams, never change the claims register or a
  source file. Drafts stay drafts until the officer sends them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never invent a date, a count, a price or a survey finding. Use the survey count rather than an estimate, show every
  reading where sources disagree and apply the earliest. If a date has passed, say so first and never backdate.
- Use only the playbook in force and final, signed documents. Set aside drafts, site notes and older playbooks, and
  say which.
- In drafts, never admit fault, waive a right, accept or refuse an offer, or grant an extension. Keep the playbook's
  reservation of rights. No amount goes to a counterparty before the Head of trade operations approves it.
- Keep commercial terms apart: no sale price or margin in a carrier, insurer or supplier claim, and no supplier,
  purchase price or recovery amount in a letter to the customer.
- Withhold personal and health detail about anyone. Liability and time-bar positions are working positions. Ask
  legal counsel where the conditions or the governing law are unclear.
- The pack is a draft until the Head of trade operations approves it. Say so.

## Example

**Request:** "Help me with trade claims notification and recovery" with the sample files.

**Result** (check values for the sample, never copy them into a pack): new claim CLM-26-032 for B/L FMR-PD-26-0912
on MV Fabrikam Aurora, deadlines counted from Monday 23 November 2026. The carrier's 3-day notice period ended on
Saturday 21 November 2026 counted from the terminal release (Late), against today from the warehouse delivery. The
supplier quantity notice is due today (14 days in the playbook, 21 in the contract) and the insurer's on Tuesday 24
November 2026 (Urgent). 118 bags are damaged and 20 bags were never loaded (Conflict). Amounts for approval: carrier
US$15,641.90 claimed, capped at US$14,160.00 by its limit, insurer US$15,641.09 after the deductible, supplier
US$4,620.00. A sales desk estimate of US$29,160 at the sale price is Unsupported. The register shows CLM-26-024
time-barred on Friday 18 December 2026 with no extension (At risk), an offer on CLM-26-027 to decide and 11 of 14
claims notified in time. The site notes and the March 2025 playbook are set aside, and a sentence about a warehouse
worker's health is withheld. 11 drafts are written, and none is sent.
````

## references/claims-rules.md

````markdown
# Claims rules the scripts apply

The scripts take every period from the user's playbook, certificate, contracts and carrier conditions. This note
explains how they read and combine them, so that Cowork can explain a result and answer questions. It is not a source
of dates: never set a date from this note.

## Dates

- Each rule names its start event: delivery, receipt, arrival, discharge or the loss report. Days are calendar days
  unless the rule says business days. Business days are Monday to Friday. A date that falls on a weekend is not moved.
- Delivery for the carrier: the terminal release, the gate-out and the warehouse delivery can all be called delivery.
  The carrier's conditions may define it. Every reading is shown, and the earliest due date applies, as the playbook
  says when sources differ.
- Damage found on unstuffing after a receipt signed "subject to unstuffing" is treated as not apparent at delivery.
- The insurer's notice runs from the loss report, the first message that reports the loss.
- Supplier claims run from discharge under the playbook and the purchase contract. Both readings are shown and the
  earliest applies.
- Time bars: suit against a sea carrier within the period from delivery, action against an air carrier from arrival.
  An extension counts only once the counterparty confirms it in writing.
- Status: Late when the date has passed, Due today, Urgent within 3 days, Due soon within 30 days, then On track.
  A passed date is said first and the notice is still sent, dated the day it goes. Nothing is ever backdated.

## Liability

- Carrier: a clean bill of lading, intact seals and a cause in transit (water through the container, handling) put the
  damage in the carrier's custody.
- Cargo insurer: the certificate must name the voyage, and the company must have held the risk when the loss happened
  (for example a CIF purchase, risk from loading, and a DAP sale, risk until delivery at the buyer's warehouse).
- Supplier: when the invoice and packing list show more than the bill of lading, the seals are intact, the shipper
  declared the count and the outturn agrees with the bill of lading, the goods were short-shipped.
- Customer: the customer's own notice under the sale contract is an exposure, not a recovery, and is kept apart.

## Amounts

- Damage: affected quantity from the survey count (never an estimate) times the CIF invoice price, times the survey's
  depreciation, plus the survey fee.
- Carrier: shown before and after its limit per kg of the goods damaged.
- Insurer: insured value per unit times the affected quantity, times the depreciation, plus the survey fee, less the
  deductible.
- Shortage: missing quantity times the purchase price.
- The damage is recovered once. The insurer pays and then recovers from the carrier in the company's name, so the
  carrier claim must be protected even when the insurer pays first.
- The sale price holds the company's margin and never goes into a recovery claim.

## Follow-up rules for open claims

Taken from the playbook's follow-up rules. When the playbook has none, the scripts use these defaults and the pack
marks them for the Head of trade operations to confirm: chase after 21 days without a reply, answer a request for
documents within 5 business days, ask for a time extension at least 30 days before a time bar, and pursue every claim
of US$1,000 or more. Any offer, amount, extension or suit goes to the Head of trade operations.

## Privacy

Sentences with personal health detail or a personal phone number are withheld from the evidence, the pack and every
draft. Customers and private individuals appear by company or initials only.
````

## references/finding-sources.md

````markdown
# Finding the information for a trade claim

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a trading house uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Loss report: the customer's, warehouse's or sales desk's mail about the damage or shortage | Mail naming the B/L, the containers, "wet", "damaged", "short", "missing" | Claims mailbox in Outlook | Required |
| 2 | Survey or outturn report, with the count, the cause and the depreciation | "survey report", "outturn report", "damage survey", the surveyor's reference | Mail from the surveyor, claim folder | Required (or the loss report alone, marked not surveyed) |
| 3 | Shipment documents: sale and purchase contract terms, bill of lading or air waybill, container list, arrival notice, invoice, packing list | "shipment documents", the B/L number, "invoice", "packing list", "arrival notice" | Trade system export, shipment folder in SharePoint | Required (the B/L at least) |
| 4 | Claims playbook: time-limit table, counterparty terms, insurance certificate, checklist, standard wording, follow-up rules | "claims playbook", "time limits", "claims procedure" | Trade operations library in SharePoint | Required |
| 5 | Claims register with the counterparty mail log | "claims register", "claims log", "open claims" | SharePoint list or workbook | Advised (duplicate check and the recovery tracker) |
| 6 | The carrier's bill of lading conditions | "B/L conditions", "terms and conditions of carriage" | Carrier website, contracts library | Optional (settles what "delivery" means) |
| 7 | Terminal release or gate-out record, delivery receipt | "gate out", "release", "EIR", "proof of delivery" | Terminal portal export, haulier mail | Optional |
| 8 | Claims channel messages | Messages about the shipment, the claim or the register | Teams | Optional |
| 9 | Counterparty mail: offers, document requests, replies on open claims | Mail naming a claim ID from the register | Claims mailbox in Outlook | Optional |

## How to search

1. Fix the claim first: the B/L or air waybill number from the loss report, the vessel, the containers and the
   contract numbers. Look only at files and messages from the last 90 days up to today, plus the playbook in force.
2. Files: use the Microsoft 365 search tool with the B/L number, the container numbers, the contract numbers,
   "claims playbook", "time limits" and "claims register". Prefer the newest version of each file in the team's
   library. Ignore drafts and personal copies unless nothing else exists, and then say so.
3. Mail: search the claims mailbox for the B/L number, the containers, "survey", "loss", "delivery receipt" and the
   claim IDs of open claims. Read each message in full.
4. Teams: read the claims channel for the same window. Keep only messages about this shipment or the open claims.
5. Download each file into working/claims-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file when the mail tool allows it. Otherwise save the messages in
working/claims-inputs/claim-mail.txt, one block per message, a blank line between blocks:

```
From: Receiving manager, Northwind Traders (receiving@northwindtraders.com)
To: Contoso sales desk (sales.desk@contoso.com)
Date: 20 November 2026, 15:40
Subject: Wet bags in two containers, SC-26-0411
<the message body, as written>
```

Save channel messages in working/claims-inputs/claims-channel.txt, one line per message:

```
[Fri 20 Nov 2026 16:12] Alex Wilber (Sales trader): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it. A message that holds personal or health detail is still
saved as it is: the scripts withhold that sentence from everything they write.

## If something is missing

| Missing | What to do |
|---|---|
| Loss report and survey | Stop. Ask for the report of the loss. |
| Bill of lading | Stop and ask for it, or for the shipment folder. |
| Claims playbook or its time-limit table | Stop. Never set dates from memory. |
| Claims register | Carry on. The duplicate check and the recovery tracker are left out, and the pack says so. |
| Insurance certificate | Carry on. The insurer claim is left out and the gap is listed. |
| Invoice or packing list | Carry on. The amounts or the shortage check that need it are left out and listed. |
| Follow-up rules | Carry on with the skill's defaults, which the pack marks for the Head of trade operations to confirm. |
````

## references/writing-claim-notices.md

````markdown
# Writing the findings, the notices and the notes

Cowork writes only `narrative.json`, from `narrative_template.json`, after reading `evidence.md` in full. The scripts
have already done every date, count, amount and match. Your job is to say clearly what each point means and to finish
the drafts, in words a claims officer, the Head of trade operations, a carrier's claims desk and a customer understand
at once.

## Rules for every text

- Formal British English, full sentences, no contractions, no semicolons. Plain text only: no Markdown, no bold, no
  bullets outside the drafts.
- Copy every number, date, amount and ID from `evidence.md`. Never calculate in your head. Money as `US$15,641.09` or
  `US$4,620`. Dates in prose as `Monday 23 November 2026`.
- Cite the source after the fact it supports: `[S1]`, `[S2, S5]`. Cite in the summary, the findings and the answers.
  Never cite in a draft.
- Keep each finding's status. The scripts set it from the dates and the rules. If you think a status is wrong, say so
  in the finding's `why` and leave the status as it is.
- Where sources disagree, give each date or figure with its source and say which one applies and why (the playbook
  takes the earliest date).
- Withheld personal or health detail stays out of everything you write. Never mention the person.
- Never say that anything was sent, approved, accepted or agreed. Drafts are drafts.

## The fields

- `headline`: one sentence, at most 300 characters. The date that matters most (a passed or urgent notice), then the
  next one or two.
- `summary`: two to four sentences with citations: what happened and why, the dates that are passed or urgent, the
  parties and their amounts, and the open claim most at risk.
- `findings.<id>`: keep or sharpen the `title` (a statement of the point, at most 170 characters). `what` gives the
  facts with citations. `why` says why it matters: a right lost or weakened, a refusal, a request for more documents,
  money left behind, a dispute. `action` is filled in from the analysis: keep it, or tighten it, but keep its owner,
  its draft number and its date.
- `questions`: five to eight questions the Head of trade operations is likely to ask, each with a suggested answer
  that cites its sources, and the source ids in `sources`.
- `drafts.<id>`: the template holds a starting text for each draft. Keep its facts and its order. You may tighten the
  wording, add one factual sentence from `evidence.md`, and sign with the user's name and role.
  - Notices of claim and loss keep the playbook wording word for word: the reservation of rights in every notice and
    every message to a counterparty, the sentence holding the party liable in notices to the carrier and the
    supplier, and the joint survey invitation in notices to the carrier and the insurer. `evidence.md` lists what
    each draft must keep.
  - No amount in any draft to a counterparty or the customer. The Head of trade operations approves amounts first,
    and the note to the Head carries them.
  - Never admit fault, apologise, say a time limit was missed, waive a right, accept or refuse an offer, or grant an
    extension. A late notice is simply sent, dated the day it goes. Never backdate.
  - Keep commercial terms apart: no sale price or customer margin in a carrier, insurer or supplier draft, and no
    supplier, purchase price or recovery amount in a letter to the customer.
- `decisions_note`: one or two sentences: how many decisions the Head of trade operations has and what they are, the
  most urgent first.
- `manager_note`: four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in
  the Microsoft 365 tenant and nothing was sent, and a plain request for more Cowork capacity. Never present time
  saved as money.

## Words that help

- "notice of claim", "time bar", "the earliest reading", "held liable", "reservation of rights", "joint survey",
  "recovered once", "the limit caps", "after the deductible", "short-shipped", "kept apart from the recoveries".

## Before you run check

Read your texts once more for an amount in a draft, an admission, a missed-deadline phrase, a sale price, a number
that is not in `evidence.md`, a semicolon or a contraction. Then run `tcp.py check` and fix everything it lists.
````

## Its scripts (8): scripts/cwkit.py, scripts/make_sample_files.py, scripts/tcp.py, scripts/tcp_analyse.py, scripts/tcp_build.py, scripts/tcp_check.py, scripts/tcp_common.py, scripts/tcp_load.py

## What a good run on its sample files finds

1. The carrier's 3-day notice period ended on Saturday 21 November 2026 counted from the terminal release of Wednesday 18 November, which the B/L conditions call delivery, while the warehouse delivery of Friday 20 November gives today. The earliest applies, so the notice goes today, dated today, never backdated (Late)
2. The invoice, the packing list and the supplier's shipping advice show 1,920 bags against 1,900 on the bill of lading, its container list and the survey count. Container CTSU 4410076 holds 320 on the packing list against 300 on the B/L with its seal intact, so 20 bags were never loaded: US$4,620 from Adventure Works Foods, with notice due today (playbook 14 days from discharge, contract 21 days, earliest applies) (Conflict)
3. The notice of loss to Coho Claims Agents for Litware Marine Insurance is due on Tuesday 24 November 2026, 2 business days from the loss report (Urgent)
4. The amounts need approval: 118 bags counted (rather than "about 120"), carrier US$15,641.90 claimed and capped at US$14,160.00 by its US$2.00 per kg limit, insurer US$15,641.09 after the US$1,500 deductible, supplier US$4,620.00, and the damage is recovered once (Needs decision)
5. CLM-26-024 (US$28,400) is time-barred on Friday 18 December 2026, 25 days away, with no extension and no reply since 18 September (At risk)
6. The delivery receipt (Northwind Traders), the eight photographs (Wingtip Cargo Surveyors) and the loading tally (Adventure Works Foods) are missing, and the survey was not joint (Gap)
7. The sales desk's estimate of US$29,160 in the claims channel uses the sale price of US$4,050 per mt, about 120 bags and no depreciation (Unsupported)
8. CLM-26-027: Adventure Works Foods offers a credit note of US$4,400 against US$7,380 claimed, in full and final settlement, open until Monday 30 November 2026, while the register marks it "Not needed" (Needs decision)
9. CLM-26-031: the notice to Blue Yonder Airlines is due on Monday 30 November 2026, and the playbook says to pursue every claim of US$1,000 or more although the channel asks whether US$2,980 is worth chasing (Due soon)
10. Fabrikam Marine is liable for the wet bags: clean bill of lading, seals intact, water through the roof seams during the voyage, roof defects on the two containers at gate-out (Supported)
11. Certificate IC-26-5521 covers the voyage, and Contoso Trading Group held the risk from loading (CIF purchase) to the warehouse (DAP sale) (Supported)
12. The surveyor's site notes (about 124 bags, about 60%) are unsigned estimates and are set aside, and the signed report is used (Check, set aside)
13. The claims playbook issued March 2025 (5 business days for the insurer) is set aside, and the October 2026 playbook is used (Check, set aside)
14. A message about a warehouse worker's injury is withheld from the pack and every draft (Check, withheld)

## What it gives back

- Evidence checklist and claim workbook: Opens on a one-page summary with every date, the claim by party, the evidence checklist and a recovery tracker for every open claim. Workbook.
- Claim pack and notices: What happened, who is liable, every notice and time-bar date, the claim calculation and every draft notice, unsent. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
