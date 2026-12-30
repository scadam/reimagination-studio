# Packaged skill: lease-obligation-review

Scenario page: "Help me review our lease obligations" (Energy and utilities; Land and lease analyst).

## SKILL.md

````markdown
---
name: lease-obligation-review
description: |
  Prepares the monthly lease obligation and expiration review for one asset area, for a land and lease analyst.
  Measures every obligation from the land-system export date, checks each date, amount and acreage against the lease
  abstracts and executed amendments, ties payments to the payment register and drilling commitments to the newest
  rig schedule, and flags each difference with its source, ranked by the date someone must act. Delivers an Excel
  obligations and expiry register that opens on a visual summary, a Word exceptions document with items for counsel,
  record corrections and unsent drafts, and a one-page web summary.
  Use when asked to "Help me review our lease obligations",
  "Build the obligation pack for the acreage-preservation meeting",
  "Complete the obligation tracker from the new land-system export",
  "Which leases need action before the acreage meeting?" or "List the items for counsel".
  Do NOT use for the daily watch on deadlines between reviews, for making or approving payments, or for deciding
  whether a lease has expired or is held.
metadata:
  category: legal
  icon: CalendarLtr
  version: "1.0.0"
---

# Lease obligation review

## Overview

This skill helps a land and lease analyst prepare the monthly lease obligation and expiration review for one asset
area, ahead of the acreage-preservation meeting. Cowork reads every agreement, compares the terms with the land
system and the payment and drilling records, flags each difference and drafts the corrections. The analyst stays in
charge: they choose the information, counsel answers the questions on clauses, and the land manager approves the
review. Scripts in `scripts/` do every date calculation and build every file, so no date or amount is typed by hand.
This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence
at each step, and keep messages short.

## When to use

- A new land-system export has arrived and the obligation review is due before the acreage-preservation meeting.
- An amendment was executed, or is still a draft, and its effect on dates has to be shown.
- The rig schedule changed and the drilling commitments tied to it have to be checked again.
- The land manager asks which leases need action, or which items go to counsel.
- Someone wants to try the scenario with the Contoso Energy sample files.

## When NOT to use

- Watching approaching deadlines day by day between monthly reviews.
- Making, requesting or approving payments. The skill drafts requests only.
- Deciding whether a lease has expired, is held or is in breach. Counsel and the land manager decide.
- More than one asset area in one review. Run it once per asset area.

## Quick start

```
User: "Help me review our lease obligations"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/lease-inputs/
3. Reads every agreement     lease.py load
4. Compares with billing     lease.py analyse
5. Flags each difference     read evidence.md, write narrative.json, lease.py check
6. Drafts corrections        lease.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/lease-obligation-review; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/lease-obligation-review 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name lease-obligation-review 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/lease-skill/`. The references are in `$D/references/`.
2. Check that `lease.py`, `lease_load.py`, `lease_analyse.py`, `lease_check.py`, `lease_build.py`,
   `lease_common.py`, `make_sample_files.py` and `cwkit.py` are present and that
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
   - "Use the sample files": made-up data for Contoso Energy, Eastfield asset area, land-system export of 2 November
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the newest land-system export, the lease abstracts and amendments, the
     payment register, the rig schedule and the land emails and Teams messages since the last review, and show you
     what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/lease-inputs/

- Sample files: run `python3 working/lease-skill/lease.py sample --out working/lease-inputs`. Tell the user these are
  13 made-up sources that stand in for what a land analyst uses each month (land system, contract register, document
  management system, accounts payable, drilling, production and revenue accounting, the land procedure, last month's
  pack, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the
  guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/lease-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three files on the scenario page (the land-system export, the amendments, schedule and
  payments workbook and the lease abstracts) are enough on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every agreement (task "Reads every agreement")

1. Run `python3 working/lease-skill/lease.py load --in working/lease-inputs --work working/lease-run`.
2. Tell the user in three to five short lines what you found: the company, the asset area and the export date, which
   file plays which part, and what was set aside and why (an older export, an unsigned draft amendment, the guide).
   Say what is missing and what that means, as load prints it (for example no procedure, so the default rules apply).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Export date unclear: every status is measured from it, so ask, then re-run load with
     `--export-date YYYY-MM-DD`.
   - More than one asset area in the export: ask which, then re-run load with `--asset-area "<name>"`.
   - The land manager's name, only if no file names one. It goes in the approval block.
   The review date is today unless the guide or the user gives one (`--review-date YYYY-MM-DD`). If load ends with
   exit code 2, the land-system export is missing: stop and say what is needed.

## Step 4: Compare with billing (task "Compares with billing")

1. Run `python3 working/lease-skill/lease.py analyse --work working/lease-run`.
2. If it ends with exit code 2 the export date is unknown. Stop, ask for it and re-run load.
3. The analysis applies executed amendments only, recomputes every date and amount from the documents, codes each
   obligation A, W or N from the export date, and ties each payment to the payment register, each drilling date to
   the newest rig schedule, each lease held by production to production and each division order to the lease and the
   recorded assignments. Tell the user in one or two lines, for example: "32 obligations on 24 leases, 17 to act on
   within 90 days. 6 of 15 checks failed, and the export of 1 October was set aside."

## Step 5: Flag each difference (task "Flags each difference")

1. Read `working/lease-run/evidence.md` in full.
2. Write `working/lease-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-review.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never from mental
     arithmetic.
   - Keep every id, status, lease and act-by date as the template gives it. The scripts rank the findings by the
     date someone must act.
   - Every finding names the lease, the clause, the date and the amount and cites its sources (S1, S2 and so on).
   - Say where sources disagree and which one the review follows. A draft amendment is shown, never applied.
   - Each item for counsel gets one question with the facts and dates. Never state a legal effect anywhere else.
   - Close or carry forward each of last month's open items, with a note.
   - Write five to eight questions the land manager is likely to ask, with suggested answers and sources, the four
     drafts (routing note, accounts payable, drilling, record corrections) and the manager note.
   - Use `references/land-rules.md` to explain a rule or answer a question about it.
3. Run `python3 working/lease-skill/lease.py check --work working/lease-run` and fix everything it lists.

## Step 6: Draft the corrections and save (task "Drafts corrections")

1. Run:
   `python3 working/lease-skill/lease.py build --work working/lease-run --out working/lease-out --preparer "<user name and role>" --reviewer "<land manager, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Land and lease analyst"). The
   reviewer is the land manager named in the files or the user's answer, else leave it empty. Build runs the check
   again and stops if narrative.json still has problems.
2. Publish the three files in working/lease-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/lease-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the items that cannot wait for the
   meeting and who decides them, which file to open first (the workbook opens on its Summary sheet), and that the
   web page is the one to share with a manager. Offer one next step: when the user worked on their own data, to put
   the four drafts in their Outlook drafts folder (never sent), or to re-run after the land manager's decisions.

## Output

- **Obligations and expiry register (Excel).** Opens on a Summary sheet: key figures, the story, the obligations by
  month due with the exceptions in red, the items for review with their status, the checks, how to read the workbook
  and links to every sheet. Then the Obligations register (every obligation with what the document says, what the
  land system says, the code, the act-by date, the clause and the sources), Findings, Action list, Items for counsel,
  Records to correct, Lease check, Payments, Drilling commitments, Division orders, Checks, Questions and open items,
  Drafts (not sent) and Sources.
- **Exceptions for review (Word).** Key figures, the result in brief, the findings at a glance, then the sections of
  the land procedure's template: act this month, the tracker of A items, items for counsel, records to correct,
  routed requests, obligations to watch, leases with no exceptions and source notes and gaps. Then the findings in
  detail, questions to expect, open items, the drafts, how the review was prepared, sources and an approval block
  for counsel and the land manager.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the obligations by
  month, what Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a
  note the analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post, pay, request a payment, approve or submit anything, never change a record in the land
  system, the division order system or accounts payable, and never contact a lessor.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never use an older export when a newer one exists, never apply a draft amendment, and never copy a status from
  last month's pack. Say what was set aside and why.
- Never state that a lease has expired, terminated, is held or is in breach, or that rights are released. Set out
  the facts and dates and route one question to counsel.
- Never invent a number, a date, a reason or a source. Mark what the files do not support as "Evidence not
  supplied" or Unsupported and name who can confirm it.
- Privacy: individual lessors by first name and initial, as the land system holds them. Never copy bank details,
  account numbers or phone numbers into the review.
- The review is a draft until the land manager approves it. Say so. Drafts stay drafts.
- Numbers and dates come from the scripts. Do not copy figures from last month's pack.

## Example

**Request:** "Help me review our lease obligations" with the sample files.

**Result** (check values for the sample, never copy them into a review): 32 obligations on 24 leases from the
export of Monday 2 November 2026: 17 A, 8 W, 5 N and 2 met. Eleven exceptions, five to act on within two weeks, with
2,320 net acres on the 10 leases that carry an A exception. The EF-0111 shut-in royalty of US$4,000 (due 12
November) is past its request cut-off while the only well is shut in and the land system still shows Held by
production. The EF-0107 and EF-0119 rentals are marked Paid with no cleared payment (Unsupported). The EF-0101
option request is due on 6 November, before the meeting. EF-0109 #3 is planned two days after its development
deadline. The executed amendment AM-2026-03 moved the EF-0114 option to 30 November while the land system shows 15
March 2027 (Mismatch). The EF-0121 commitment stays 31 December because AM-2026-05 is unsigned. The EF-0120
commitment is missing from the land system, EF-0106 net acres conflict (240 against 200), and DO-2307 still names
Relecloud Minerals after a recorded assignment. Three items go to counsel, eight records are proposed for
correction, and the export of 1 October and the draft amendment are set aside.
````

## references/finding-sources.md

````markdown
# Finding the information for the lease obligation review

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large producer uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Land-system export for the asset area: leases, obligations and the export date (recorded assignments when the system holds them) | "land system export", "lease export", "obligations export", "lease records", the asset area name and a date | Land library in SharePoint, exported from the land management system | Required |
| 2 | Lease abstracts: net acres, key clauses and pages for each lease document | "lease abstracts", "abstract", "lease summary", the asset area name | Land library or the document management system | Required for the document check (without them the land-system values are shown as not checked) |
| 3 | Amendment register, each amendment marked Executed or Draft | "amendment register", "contract register", "lease amendments" | Land contracts team site | Strongly advised (without it no amendment is applied, and the review says so) |
| 4 | Payment register from accounts payable: rentals, options and shut-in payments, with void or returned payments | "payment register", "land payments", "rental payments", "AP payments" | Accounts payable team site, exported from the ERP | Strongly advised (without it payment items show "Evidence not supplied") |
| 5 | Drilling schedule and the newest rig schedule update | "drilling schedule", "rig schedule", "rig update", "spud schedule" | Drilling operations folder | Strongly advised (without it drilling commitments show "Evidence not supplied") |
| 6 | Production by well, with completion dates, total depth and shut-in dates | "production", "well production", "monthly volumes", "well list" | Production accounting site | Advised (held by production, shut-in, development and depth checks) |
| 7 | Division orders | "division orders", "DO register", "revenue owners" | Revenue accounting site | Optional |
| 8 | Land procedure for the review: status codes, lead times, drilling margin, roles and template | "land procedure", "obligation review procedure", "LP-07" | Policy library | Advised (without it the skill uses its stated defaults and says so) |
| 9 | Last month's approved review pack | "lease obligation review", "obligation pack", "acreage-preservation", last month's name | Land library | Advised, context only (open items and last month's counsel items) |
| 10 | Amendment documents: executed copies and drafts | "amendment", "AM-", the lease number | Document management system, landman's folder | Optional, evidence only |
| 11 | Land emails for the review period | Mail from accounts payable, landmen, title, division orders and lessors about leases | Outlook | Advised |
| 12 | Land and drilling channel messages | Rig delays, spud dates, shut-in wells, title reviews, the meeting date | Teams | Advised |

## How to search

1. Fix the asset area and the window first: the review period (usually the month before the export date) up to
   today.
2. Files: use the Microsoft 365 search tool with the asset area in the query, for example "Eastfield land system
   export", "lease abstracts Eastfield", "amendment register", "payment register land", "rig schedule update",
   "division orders", "land procedure obligation review", "lease obligation review Eastfield". Prefer the newest
   export. Keep an older export only to set it aside, and say so.
3. Mail: search for the lease numbers and the words rental, shut-in, option, spud, rig, amendment, assignment,
   release, title and payment, sent in the window. Read each message in full.
4. Teams: read the land or drilling channel of the asset area for the same window. Keep only messages about leases,
   wells, payments and the meeting.
5. Download each file into working/lease-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each email as an .eml file if the tool allows it. Otherwise write one text file for mail and one for Teams
messages in working/lease-inputs/.

land-emails.txt, one block per message:

```
From: Debra Berger <debra.berger@contoso.com>
Sent: Friday, 30 October 2026 16:42
To: Wanda Howard
Subject: Land payments for November and two October rentals
<the message body, as written>
```

land-channel-messages.txt, one line per message:

```
[Fri 30 Oct 2026 08:12] Grady Archie (Drilling superintendent): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it, because the findings quote it. The scripts remove
phone numbers and never read bank details.

## If something is missing

| Missing | What to do |
|---|---|
| Land-system export | Stop. There is nothing to review. Ask for the newest export of the asset area. |
| Export date | Ask the user to confirm it, then re-run load with `--export-date`. Every status is measured from it. |
| Lease abstracts | Carry on. Land-system values are shown as not checked against a document, and the first check says so. |
| Amendment register | Carry on. No amendment is applied, and the review says so. |
| Payment register | Carry on. Payment items show "Evidence not supplied". |
| Rig or drilling schedule | Carry on. Drilling commitments show "Evidence not supplied". |
| Land procedure | Use the defaults (A within 90 days, W to 180, requests 10 business days ahead, a 14-day drilling margin) and say so. |
| Last month's pack | Carry on. Say that no earlier pack was read, so no open items are carried. |
````

## references/land-rules.md

````markdown
# Land rules the scripts apply

The scripts take these rules from the land procedure when one is supplied (status thresholds, payment lead time,
drilling margin, export age, roles). When no procedure is supplied they use the defaults below, and the review says
so in its checks and its source notes.

## Dates the scripts compute from the documents

| Obligation | How the date is set | Amount |
|---|---|---|
| Delay rental | The anniversary in the rental clause (for example each 1 February) in the year the land system shows | Rate per net acre times the net acres the lease states |
| Extension option | The date in the option clause, or the new date of an executed amendment | Rate per net acre times net acres |
| Shut-in royalty | The shut-in date of the well plus the days in the clause (for example 90 days) | Rate per net acre times net acres |
| Continuous development | The completion date of the last well plus the days in the clause (for example 180 days) | None |
| Depth release | The completion date of the first well plus the years in the clause, unless a well reached the stated depth | None |
| Drilling commitment | The date in the commitment clause, or the new date of an executed amendment | None |
| Primary term end | The end of the primary term in the lease, or in an executed amendment | None |

An amendment changes a date or an amount only when the amendment register marks it Executed (or signed or
recorded). A draft is listed, its proposed date is shown, and it is never applied.

## Status codes, measured from the export date

| Code | Default rule |
|---|---|
| A (action) | Falls due within 90 days, or the date has passed and there is no evidence that it was met |
| W (watch) | Falls due in 91 to 180 days |
| N (no action this month) | Falls due beyond 180 days |
| Met | A cleared payment meets it |

A code is never copied from last month's pack. The review lists the codes that changed and why.

## Evidence

- Payments: only a cleared payment in the payment register for the lease, the payment type and the amount. A
  land-system status of Paid is not evidence. Void or returned payments do not count.
- Payment requests must reach accounts payable 10 business days before the due date (default). After that cut-off
  only an off-cycle payment approved by the land manager can reach the lessor in time.
- Drilling commitments and development deadlines: the newest rig schedule must show a contracted rig and a planned
  spud at least 14 days before the deadline (default margin). The newest plan of each well wins.
- Held by production: a lease the land system shows as held by production needs production in the last full month.
  A shut-in well needs its shut-in payment by the date in the lease.
- Division orders: the royalty decimal and the owner agree with the lease, and overriding royalties follow the
  recorded assignments.
- Net acres: the lease document wins over the land system. A difference is a Conflict until title confirms it.
- A land-system export older than 7 days on the review date (default) gives a warning.

## Ranking and severity

Exceptions are ranked by the date someone must act: the payment request cut-off, the deadline less the drilling
margin, or the export date for items already late. Items that can still be met come before items whose date has
passed on the same day, then larger acreage first. Severity is High for Unsupported or Overdue items and for items
to act on within 14 days of the export, Low for division order corrections without a date, and Medium for every
other exception.

## Counsel items

Where the effect of a clause is uncertain (a missing rental, a continuous development clause, a depth clause), the
review gives counsel the facts, the dates and one question. It is a C item. The review never says that a lease has
expired, is held, is in breach or that rights are released, and nobody contacts a lessor about a C item until
counsel answers.

## Privacy

Individual lessors appear by first name and initial, as the land system holds them. The scripts never read the
payment register's bank columns and remove phone numbers from messages. Email addresses of lessors are left out.

## What the scripts do not decide

Whether to pay an option, drill a well, seek an amendment, release rights or correct a record. The land manager
decides, counsel answers the C items, and the record owners make approved corrections in their systems.
````

## references/writing-the-review.md

````markdown
# Writing narrative.json

Start from working/lease-run/narrative_template.json and save the result as working/lease-run/narrative.json.
Read evidence.md in full first. It lists, for every finding, the fixed status and act-by date, the facts with their
dates and amounts, the rows behind them, the messages that bear on them, the proposed action and owner, and the
source locators. It also lists the items for counsel, the records to correct, the ranked actions, last month's open
items, the checks, the watch list, every message read and the drafts to write.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure (a sum, a difference),
  compute it with Python. Never do arithmetic in your head. The quickest way is a short Python script that reads
  analysis.json, holds your wording and writes narrative.json.
- Keep every id, status, lease and act-by date exactly as the template gives them. The scripts set the statuses and
  the order. You explain them.
- Cite sources as [S1] or [S2, S9] after each fact in finding texts, the summary, section texts, answers and open
  item notes. Leave citations out of drafts and the manager note: they go to people, so name the document instead.
- Name the lease (EF-0111), the clause, the date and the amount in every finding. Use the lease ids, well names
  (EF-0109 #3), amendment ids and division order ids exactly as the files write them.
- Dates in prose as "Thursday 12 November 2026" (or "12 November" when the year is clear). Money as US$4,000.
- Say where sources disagree and which one the review follows: an executed amendment over the land system, the lease
  document over the land system for net acres, the newest rig schedule over an older plan, and the payment register
  over a land-system status of Paid.
- Never state a legal effect. Do not write that a lease has expired, terminated or lapsed, is held by production, is
  in breach, or that rights are released or lost. Write what the clause or the record says ("clause 11 provides for
  a release of the rights below 9,000 feet") and send the effect to counsel. `check` rejects these words outside
  questions.
- Never say that Cowork sent, paid, approved or changed anything. Drafts are drafts. Write the routing note in the
  user's voice, as something the user will send after review.
- Privacy: individual lessors appear by first name and initial, as the land system holds them. No phone numbers,
  email addresses, bank details or payment account numbers anywhere.
- Plain British English: short sentences, no contractions, no semicolons, no Markdown, no adjectives such as
  "significant" without a number.

## Statuses (fixed by the analysis)

| Status | Meaning |
|---|---|
| At risk | The obligation can still be met, but the evidence says it will not be unless someone acts: a payment past its request cut-off, a spud after the deadline or inside the drilling margin, a rig not contracted. |
| Unsupported | The land system says Paid or Met, and no cleared payment or other evidence supports it. |
| Overdue | The date has passed, the land system does not say Paid and there is no evidence. |
| Needs decision | The land manager must decide, for example whether to pay an extension option before its cut-off. |
| Mismatch | The land system holds a value that the documents or an executed amendment contradict. |
| Conflict | Two sources disagree and a person must confirm which is right (for example net acres). |
| Missing | The documents set an obligation that the land system does not hold. |
| For counsel | The effect of a clause is uncertain. The finding carries a C item with one question. |
| Matched, Met, On track, Requested, Watch | Clean results: matched to the documents, met by a payment, nothing due yet, a request already with accounts payable, or due in 91 to 180 days. |

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most 300 characters: how many exceptions, how many need action within two weeks, and the two or three that matter most. |
| summary | Two to four sentences, each with citations: the scope and the A, W and N counts, the exceptions and the net acres at stake, and the most urgent items. |
| findings[].title | A plain sentence that states the point, with the lease, the date or the amount. Under 120 characters. |
| findings[].what | What the files show, with numbers, dates, clauses and [S#] citations. Three or four sentences. |
| findings[].why | Why it matters: the deadline, the acreage, the rule in the procedure, and where counsel comes in. |
| findings[].action | Who does what by when. Use the owner and the act-by date from the template. Name the C item or the R number where there is one. |
| counsel_items[].question | One question that ends with a question mark and names the lease, the clause and the date. No conclusion in it. |
| questions[] | Five to eight questions the land manager is likely to ask, each with a suggested answer and its sources. Cover what cannot wait for the meeting, what changed since last month, every draft amendment, the money at stake and anything the files do not settle. |
| drafts[] | One per key, keep `to` and `cc`. Write a subject and a short body in the user's voice: greeting, the items with their dates and amounts, one clear ask, and the user's first name. Mention every lease or record the draft covers. |
| sections | One to three sentences that introduce each section of the document: act_now, counsel, records, routed, watch, clean and gaps. |
| open_items[] | Each of last month's open items: status "Closed" or "Carried forward" (the template proposes one) and a note of one sentence on what happened, with its source. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent or changed, and a plain request for more Cowork capacity. No money for time saved. |

## Example (one finding, from a different asset area)

```json
{
  "id": "F3",
  "title": "The WF-0207 shut-in royalty of US$2,400 is due on Monday 7 December and has no payment request",
  "what": "The lease sets a shut-in royalty of US$15 per net acre, payable within 60 days after a well is shut in [S3]. WF-0207 #1 has been shut in since 8 October 2026, so US$2,400 falls due on Monday 7 December 2026 [S2, S12]. The payment register holds no payment and accounts payable has no request [S2, S9].",
  "why": "The request must reach accounts payable 10 business days ahead, by Monday 23 November [S4]. WF-0207 covers 160 net acres [S3].",
  "action": "Request the payment by Monday 23 November, once the land manager agrees it."
}
```

A counsel question in the same style: "Under clause 8 of WF-0207, does a shut-in royalty paid after 7 December 2026
keep the lease in force while WF-0207 #1 stays shut in?"

Then run `python3 working/lease-skill/lease.py check --work working/lease-run` and fix everything it lists.
````

## Its scripts (8): scripts/cwkit.py, scripts/lease.py, scripts/lease_analyse.py, scripts/lease_build.py, scripts/lease_check.py, scripts/lease_common.py, scripts/lease_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. EF-0111: the shut-in royalty of US$4,000 is due on Thursday 12 November, its request cut-off passed on 29 October and there is no payment. The only well has been shut in since 14 August while the land system still says Held by production (At risk)
2. EF-0107 (US$3,000, due 15 October) and EF-0119 (US$5,000, due 31 October) rentals are marked Paid with no cleared payment. The EF-0119 payment was returned and is void, and the EF-0107 lessor says the rental has not arrived. Goes to counsel as C1 (Unsupported)
3. EF-0101 option of US$48,000 (request by Friday 6 November, before the meeting on 10 November) and EF-0118 option of US$24,000 (request by 1 December). No well is planned on either lease (Needs decision)
4. EF-0109 continuous development deadline is Tuesday 24 November. The rig schedule of 30 October moves EF-0109 #3 to 26 November, 2 days late. Goes to counsel as C2 (At risk)
5. EF-0114: executed amendment AM-2026-03 brought the US$52,000 option payment to Monday 30 November, while the land system still shows 15 March 2027 (A, not W) (Mismatch)
6. EF-0116 depth clause: rights below 9,000 feet, date 15 December 2026, deepest well 8,740 feet. The lessor's attorney asks for a release, and last month's question to counsel has no answer. C3 (For counsel)
7. EF-0121 drilling commitment stays 31 December because draft AM-2026-05 is unsigned (version trap). EF-0121 #1 now spuds on 18 December, 13 days before it (At risk)
8. EF-0123 commitment of 15 January 2027, with EF-0123 #1 planned 36 days later on a rig only requested (At risk)
9. EF-0106 net acres: 240 in the land system, 200 in the lease, so the rental is US$6,000 against US$5,000 (Conflict)
10. EF-0120 drilling commitment of 28 February 2027 in the lease is not in the land system (Missing)
11. Division order DO-2307 still names Relecloud Minerals after a recorded assignment to Woodgrove Royalty Partners (Mismatch)
12. Clean passes: the EF-0104 and EF-0124 rentals match their payments, the EF-0103 extension agrees, every royalty division order agrees, and the EF-0103 and EF-0110 requests are already with accounts payable (Matched)

## What it gives back

- Obligations and expiry register with sources: Opens on a one-page summary with the obligations by month due, the items for review and the checks, then every obligation with its source, the action list, items for counsel and records to correct. Workbook.
- Exceptions for review: Act this month, the tracker, items for counsel, records to correct and routed requests, with unsent drafts and an approval block. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
