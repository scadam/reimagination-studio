# Packaged skill: renewal-brief-drafter

Scenario page: "Help me analyze a corporate contract" (Telecom, media and advertising; Contract manager).

## SKILL.md

````markdown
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
````

## references/contract-rules.md

````markdown
# How the scripts read and apply the agreement

Use this to explain a figure, answer a question about a rule, or fill in a term the scripts could not read.

## Terms read from the agreement

| Term | What the scripts look for | Used for |
|---|---|---|
| Start and term | "starts on <date> (the Effective Date) and runs for <n> months" | Term end and anniversaries |
| Renewal | "renews for successive periods of <n> months" | What happens if nobody gives notice |
| Notice period | "notice given at least <n> days before the end of the then-current term", and an amendment that replaces that clause | The notice date |
| Rates and quantities | The rate schedule table: service, unit, rate, quantity at signing (sites such as "S01 to S10") | Rates at signing and contract quantities |
| Annual increase | "increase by <x> percent" on "each anniversary", "of the Rates then in force" | Rate in force by month |
| Added units | Signed amendments that add sites or bundles, with the date they were activated | Contract quantity by month |
| Discount | "at least <n> sites, the <service> Rate is reduced by <x> percent" | Whether a discount is due |
| Service level and credits | "available at least <x> percent", "below <x> percent ... credits <y> percent of the invoiced monthly charge" | Credits owed |
| Payment and interest | "payable within <n> days", "interest ... at <x> percent a year" | Late payment interest |
| Changes | "signed by both parties" | Why unsigned drafts are set aside |

A term the scripts could not read is listed by load. Read the clause yourself and add it to
`working/rbd-run/terms_override.json`, then run load again, for example:

```json
{"uplift_pct": {"value": 2.5, "clause": "7.1", "quote": "Rates increase by 2.5 percent on each 1 July."},
 "notice_days": {"value": 60, "clause": "18.2", "quote": "at least 60 days before the end of the term"}}
```

## Calculations

- Rate in force: the rate at signing, raised by the annual percentage on each anniversary of the Effective Date and
  rounded to the cent after each increase. When the increase applies to "the Rates then in force", each increase
  builds on the last. Billing applies it from the invoice month that holds the anniversary (rule PR-01 in the sample).
- Contract quantity: the quantity at signing plus each unit added by a signed amendment from its activation date. A
  unit activated mid-month counts for the share of the month it was live.
- Entitled: the quantity live under the contract (the lower of the contract quantity and the quantity delivered)
  times the rate in force. A unit delivered without a contract basis is never billed by the pack.
- Difference: entitled less billed, split into a quantity effect (units not billed, at the rate in force) and a rate
  effect (units billed at the wrong rate). For the sample, the two added sites are priced at the rate in force, so
  the increase on them sits in the sites line.
- Back-billing window: the invoice months that the rule allows before the month of the correction request (12 in
  the sample, so a request dated in November 2026 covers November 2025 to October 2026). Under-billing before the
  window is shown as not recoverable and is never billed. A request that slips into the next month loses the oldest
  month.
- Credits: for each month below the service level, the band of the lowest threshold the availability is below,
  times the invoiced monthly charge for that service. Credits are owed in full with no time limit and are never
  netted against amounts the customer owes. Where the clause says "invoiced", the pack uses the charge as first
  invoiced and asks counsel whether a corrected charge changes it.
- Availability: the monitoring figure governs when the service definitions say so. A service desk record that gives
  a different credit band is shown as a conflict for the service delivery manager to confirm.
- Late payment interest: the invoice amount times the yearly rate times the days late, divided by 365. It is a
  decision (bill or waive), never part of the back-billing, and no interest is added to back-billed amounts.
- Notice date: the end of the current term less the notice days of the clause in force on that date. Business days
  count Monday to Friday.

## Ranking of findings

The notice date comes first when it is within 15 business days or the records disagree. Then revenue to recover by
amount, credits and over-billing owed to the customer, conflicts, the customer's requests, unsupported claims, late
interest, items for counsel, and the clean checks last.

## Who decides

| Item | Who decides |
|---|---|
| What goes to the customer, notice, approval of the correction request, late interest, unclear clauses | General counsel |
| Prices, rate freezes, discounts, new sites, a longer term | Commercial desk, on the account owner's proposal |
| Correcting billing and raising credits | Billing operations, once approved |
| Availability figures | Service delivery manager |
| Renewal calendar and CRM records | Account owner |
````

## references/finding-sources.md

````markdown
# Finding the information for the contract renewal pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large operator uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Signed agreement with its rate schedule, and every signed amendment | "master services agreement", "MSA", the contract number, "amendment", "schedule", "rate card" | Contract lifecycle management system or the account folder in SharePoint | Required |
| 2 | Billing export: invoice lines by month for the account | "billing export", "invoice lines", "bill run", the billing reference | Billing team's SharePoint or Teams files | Required |
| 3 | Service delivery record: units live by month, availability | "service delivery", "service inventory", "availability report", "SLA report" | Service management or network operations site | Strongly advised (needed for delivered quantities and credits) |
| 4 | Pricing and back-billing rules, service definitions, renewal calendar | "pricing rules", "back-billing", "commercial policy", "renewal calendar", "contract register" | Commercial policy library | Strongly advised (else the default rules are used and stated) |
| 5 | CRM notes and the customer's renewal email | "account notes", "renewal", the customer's name | CRM export, Outlook | Advised (customer requests and dates) |
| 6 | Billing account set-up and change log | "account configuration", "charges", "change log", ticket numbers | Billing system export | Optional (why billing missed a term) |
| 7 | Receivables: invoices, due dates and payments | "AR ageing", "open items", "receivables", "payments" | ERP export | Optional (late payment interest) |
| 8 | Service desk incidents | "incidents", "outage", ticket numbers | IT service management export | Optional (cross-check of availability) |
| 9 | Earlier account reviews and renewal briefs | "account review", "QBR", "renewal brief" | Account folder | Optional (claims to test, open points) |
| 10 | Mail and Teams about the account | Billing operations, commercial desk, legal, the account owner | Outlook and the account's Teams channel | Optional (commitments, deadlines, root causes) |

## How to search

1. Fix the scope first: one customer and one agreement. Ask for the customer or the agreement number if the request
   does not name it.
2. Files: use the Microsoft 365 search tool with the customer and the agreement number, for example
   "<customer> master services agreement", "<agreement number> amendment", "<billing reference> billing export",
   "renewal calendar", "back-billing rules", "<customer> account review". Prefer the signed copy of each agreement and
   amendment and the newest export of each kind. Keep drafts and older exports out unless the user asks for them, and
   say so.
3. Mail: find the customer's renewal email and messages from billing operations, the commercial desk and legal
   about the account in the last six months. Read each in full.
4. Teams: read the account's channel or chats for the same window. Keep only messages about the account.
5. Download each file into working/rbd-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each email as an .eml file if the mail tool offers it. Otherwise write one text file for the mail and one for
the Teams messages in working/rbd-inputs/.

account-mail.txt, one block per message:

```
From: Lee Gu <lee.gu@contoso.com>
Sent: Thursday, 12 November 2026 15:42
To: Oscar Ward
Subject: RE: Northwind Traders B-771204 billing set-up
<the message body, as written, with the signature>
```

account-channel.txt, one line per message:

```
[Tue 17 Nov 2026 14:05] Lidia Holloway (General counsel): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the findings quote it.

## If something is missing

| Missing | What to do |
|---|---|
| Signed agreement or its rate schedule | Stop. There is no position without it. Ask for it. |
| An amendment the agreement refers to | Stop and ask for it. A position on an incomplete contract set is wrong. |
| Billing export | Stop. Ask for invoice lines by month for the account. |
| Delivery record | Carry on with the contract quantities, say that delivered quantities and credits were not checked. |
| Rules | Use the default (12 invoice months before the month of the correction request, credits in full, no netting) and say so. |
| CRM notes or the renewal email | Write the brief without the customer's requests and say so. |
| A term the scripts could not read | Read the clause and put it in terms_override.json, then run load again. |
````

## references/writing-the-pack.md

````markdown
# Writing narrative.json for the contract renewal pack

Start from `working/rbd-run/narrative_template.json` and save the result as `working/rbd-run/narrative.json`. Read
`working/rbd-run/evidence.md` in full first. It holds the position in figures, every finding with its facts and
sources, the notice and key dates, the customer's requests, the terms, the draft correction lines, the checks, the
people who own each item and what must never be repeated.

The quickest way is a short Python script that reads `analysis.json` for ids and titles, holds your wording, and
writes `narrative.json`. Then run `python3 working/rbd-skill/rbd.py check --work working/rbd-run` and fix
everything it lists.

## Rules

- Use only numbers that appear in evidence.md or analysis.json. If a figure you want is not there, leave it out
  rather than work it out. The check rejects any other number.
- Money in US dollars with separators: whole dollars in sentences (US$45,126), cents where a line or a credit has
  them (US$35,213.64). Percentages as written in the evidence (3%, 99.42%).
- Dates in sentences like "Tuesday 1 December 2026". Months like "November 2025".
- Put a citation after each fact: [S1] or [S2, S5]. Use only the source ids in evidence.md.
- Name the clause behind every term: "clause 9.2", "clause 14.1 as replaced by Amendment 2".
- Plain text only: no Markdown, no bullets inside a text, no HTML. Formal British English, full sentences, no
  contractions, no semicolons. Prefer "rather than" to "not X, Y".
- Keep every id, title and status exactly as the template gives them. The scripts rank the findings.
- Say plainly where sources disagree and which one the pack follows, and why (for example the service definition
  that makes the monitoring system govern availability).
- Never net credits owed to the customer against amounts the customer owes. Never write that something was sent,
  agreed, approved or settled, and avoid the words "promise" and "guarantee".
- Propose no prices, rates, discounts or freezes. Set out options and say who decides (the commercial desk prices,
  the general counsel decides what goes to the customer).
- Never state a legal conclusion on a clause marked For counsel. Give the wording and the two readings.
- Privacy: name people by initials or by name and role as the files do. Never repeat a personal phone number, a home
  address or why someone is away. Evidence.md lists what must not be repeated.

## Status words (set by the scripts)

| Status | Meaning |
|---|---|
| At risk | A date is close and an action is needed before it, usually the notice date. |
| Recover | Revenue the agreement entitles that was not billed, inside the back-billing window. |
| Owed to customer | Credits or over-billing to correct in full on the next invoice, listed apart. |
| Conflict | Two sources disagree. Say which one the pack follows and who confirms. |
| Needs decision | A person must choose, for example bill or waive, or how to answer a request. |
| Unsupported | A statement in a file that the evidence does not bear out. |
| For counsel | Wording that can be read two ways. Give both readings and no view. |
| Matched | Checked and in order. One or two sentences on what was checked. |

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most 300 characters: what can be recovered, what is owed to the customer and the notice date. |
| summary | Two to four sentences with citations: the main causes, the amounts and the date that cannot wait. |
| findings[].what | Two or three sentences: what Cowork found, with the numbers, the clause and the citations. |
| findings[].why | One or two sentences: why it matters for revenue, for the customer or for the deadline. |
| findings[].action | One or two sentences: who does what, by when (the owner and due date are in evidence.md). |
| brief.notice | Starts with the notice date and how it was worked out, with the clause. Then what the calendar and CRM show, the customer's board date and what happens if nobody acts. |
| brief.requests | What the customer asked for, with the source and date, and what each request needs. No prices. |
| brief.position | Entitled, delivered and billed, with the amounts and the control totals, what can be recovered and what is owed apart. |
| brief.risks | Three to five sentences: unclear terms, amounts at risk, amounts owed to the customer, dates. |
| brief.options | Three or four options for the account owner, each one sentence, with no new prices. |
| questions | Five to eight questions the general counsel or the account owner is likely to ask, each with a suggested answer and its sources. Cover the notice date, why billing missed the terms, what can and cannot be recovered, the credits, netting, the customer's requests and the draft amendment. |
| drafts[correction].body | The billing correction request: a first line saying it is a draft for approval, the customer, billing reference and date, each line with service, months, quantity, rate, clause and amount, the invoice numbers and delivery records, the total, then the credits apart, and a note that no interest is added to back-billed amounts. |
| drafts[counsel].body | The decisions only the general counsel can take, each with its date: the notice position and what the customer is told, approval of the correction request, the credits, late interest, the clause for counsel. |
| drafts[owner].body | For the account owner: the brief in a few lines, the record corrections (renewal calendar, CRM), the points for the reply to the customer once the general counsel decides, and the options for the commercial desk. No prices. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the Microsoft 365 tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |

Draft bodies may use line breaks (`\n`). Sign the drafts with the user's first name.

## Example (one finding, from a different company)

```json
{
  "id": "F3",
  "title": "The 2.5% annual increase of clause 7.1 was never applied",
  "status": "Recover",
  "what": "Clause 7.1 raises the rates by 2.5% each 1 July, on the rates then in force [S1]. Every invoice from July 2025 to September 2026 still bills US$950.00 a port, the rate at signing [S2]. Not applied: US$8,412.50, of which US$7,105.00 is inside the back-billing window [S3].",
  "why": "It is revenue the agreement entitles, and each month the correction slips loses the oldest month of the window.",
  "action": "Include it in the draft correction request with the clause, the invoice numbers and the quantities. Billing operations to set the increase in the account from the next bill run, once the general counsel approves."
}
```
````

## Its scripts (9): scripts/cwkit.py, scripts/make_sample_files.py, scripts/rbd.py, scripts/rbd_analyse.py, scripts/rbd_build.py, scripts/rbd_check.py, scripts/rbd_common.py, scripts/rbd_findings.py, scripts/rbd_load.py

## What a good run on its sample files finds

1. Notice must be given by Tuesday 1 December 2026: Amendment 2 changed clause 14.1 to 120 days, while the renewal calendar, the CRM and the Q3 account review still show 31 December 2026, and the customer's board meets on 8 December (At risk)
2. Sites S11 and S12, added by Amendment 1 and live since 1 September 2025, were never billed: US$40,981.64, of which US$35,213.64 can be recovered. The billing set-up request of August 2025 was never actioned (Recover)
3. The 3% annual increase of clause 9.2 was never applied in April 2025 or April 2026: US$13,524.36, of which US$9,912.36 can be recovered (Recover)
4. Outage credits of US$2,100 for January 2026 (99.71%) and June 2026 (99.42%) were never applied. A Teams message proposes to offset them against the missed increase, which the rules do not allow, so they are listed apart (Owed to customer)
5. June 2026 availability is 99.42% in monitoring and 99.60% in the service desk record, US$700 of credit apart. The service definitions make monitoring govern (Conflict)
6. The customer asks for a longer term, no annual increase and two more sites "at the current site rate" (billed at US$1,400.00, in force at US$1,485.26). The unsigned draft Amendment 3 would grant them and is set aside (Needs decision)
7. The Q3 account review calls billing in line with the contract because it compares it with the value at signing (US$206,400), while the contract entitles US$251,526 in the same 12 months (Unsupported)
8. Late payment interest of US$627.69 on four invoices paid late was never charged. The general counsel decides whether to bill or waive it (Needs decision)
9. Clause 11.2 credits a share of "the invoiced monthly charge": once January and June are re-invoiced, the credits could be US$547.51 higher (For counsel)
10. SIP voice trunks: 8 bundles delivered and billed in every month (Matched)
11. Nothing was billed above what was delivered or above the contract rate (Matched)
12. The volume discount of clause 8.1 needs 20 sites, so it is rightly not applied (Matched)
13. The unsigned draft Amendment 3 and the September export are set aside, and none of their terms or figures are used (Pass)
14. The CRM contact note holds a personal phone number and a health detail, and neither is carried into the pack (Pass)

## What it gives back

- Contract analysis with risks and sources: The renewal brief with the notice date first, the terms clause by clause, billing month by month, the draft billing correction request with the credits apart, and an approval block for the general counsel. Document.
- Revenue recovery list: Opens on a one-page summary with a bridge from billed to entitled, then every amount to recover by clause and month, the correction lines and the checks. Workbook.
- Renewal brief: The brief on its own for the account owner: the notice date, the customer's requests, key dates, the position, risks and options, with no prices. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
