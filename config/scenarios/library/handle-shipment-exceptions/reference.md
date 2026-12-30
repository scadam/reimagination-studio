# Packaged skill: handle-shipment-exceptions

Scenario page: "Help me work through my shipment exception inbox" (Transportation and logistics; Customer operations representative).

## SKILL.md

````markdown
---
name: handle-shipment-exceptions
description: |
  Works through a freight forwarder's shared shipment exception inbox for a customer operations representative.
  Reads every open case with its mail, notes and recorded contacts, finds the tracking, booking and customs status and
  what carriers and the customs broker confirmed in writing, counts each service level in business hours, applies the
  exception procedures (next steps by type, credit limits, escalation rules, one case for each booking) and ranks every
  open case, most urgent first. Drafts a reply for each customer, the requests to carriers and the broker and the
  escalation note with its facts, none of them sent. Delivers an Excel escalation list that opens on a visual summary,
  a Word exception summary with the next action for each case, and a one-page web summary. Use when asked to "help me
  work through my shipment exception inbox", "which shipment exceptions are past the service level", "draft the replies
  for today's shipment exceptions", "build the escalation list for the exception inbox" or "check the shipment
  exceptions against our procedures". Do NOT use for a luxury client service escalation (escalation-fact-pack),
  booking or rebooking freight, filing a claim, or contacting customers, carriers or the broker.
metadata:
  category: operations
  icon: MailInbox
  version: "1.0.0"
---

# Shipment exception inbox

## Overview

This skill helps a customer operations representative at a freight forwarder work through the shared shipment
exception inbox: customs holds, delays, damage, failed deliveries and temperature alarms reported by customers,
carriers and the customs broker. Cowork reads the case, finds the documents behind it, applies the policy and drafts
the reply. The representative stays in charge: they choose the information and check every reply, the Head of
customer operations decides escalations and credits above the limit, and the claims desk decides compensation.
Scripts in `scripts/` do every count, clock, match and check and build every file, so nothing is typed by hand. This
may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence at
each step, and keep messages short.

## When to use

- The shared exceptions inbox needs working through at the start of a shift or during the day.
- A customer has escalated and the Head of customer operations needs the facts and the decisions in one place.
- The team wants to know which exceptions are past the service level, counting updates as well as first replies.
- Replies to customers must follow the procedures: no unconfirmed date or cause, no credit before approval.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A complex client case in luxury retail. Use escalation-fact-pack.
- Booking, rebooking or rerouting freight, or changing anything in the transport management system.
- Filing or deciding a claim, or approving a credit. The pack prepares the decision for the people who own it.
- Sending messages to customers, carriers or the broker. Every draft stays a draft.

## Quick start

```
User: "Help me work through my shipment exception inbox"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/shipx-inputs/
3. Reads the case          shipx.py load, then shipx.py analyse
4. Finds the documents     report what the records confirm and where they disagree
5. Applies the policy      report the clocks, the rules not met and who decides
6. Drafts the reply        read evidence.md, write narrative.json, shipx.py check, shipx.py build, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/handle-shipment-exceptions; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/handle-shipment-exceptions 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name handle-shipment-exceptions 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/shipx-skill/`. The references are in `$D/references/`.
2. Check that `shipx.py`, `shipx_common.py`, `shipx_load.py`, `shipx_analyse.py`, `shipx_findings.py`,
   `shipx_check.py`, `shipx_build.py`, `make_sample_files.py` and `cwkit.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the calculations.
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
   - "Use the sample files": made-up data for Contoso Logistics, the shipment exception inbox on Monday 23 November
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the shared exceptions mailbox, the case log, tracking and customs status
     and the exception procedures, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/shipx-inputs/

- Sample files: run `python3 working/shipx-skill/shipx.py sample --out working/shipx-inputs`. Tell the user these
  are 12 made-up sources that stand in for what a customer operations representative uses (the case management and
  transport management exports, the shared mailbox, the customs broker's portal, the exception procedures, last
  shift's handover, the Teams channel, the claims and credit registers, a carrier's reefer download, three new
  Outlook messages and an older version of the procedures that must not be used), plus a guide that answers anything
  you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/shipx-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The four files on the scenario page (the mail, the tracking and case data, the customs
  extract and the procedures) work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found (files, and mail and messages by
  sender and date) and ask them to confirm before you use it.

## Step 3: Reads the case (task "Reads the case")

1. Run `python3 working/shipx-skill/shipx.py load --in working/shipx-inputs --work working/shipx-run`.
2. Tell the user in three to five short lines what you found: the company, the time the clocks count to, which file
   plays which part, the procedures in force, and anything set aside and why (an older version of the procedures,
   the guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions, for
   example:
   - No time to count from in the files: ask, then re-run load with `--as-of "YYYY-MM-DD HH:MM"`.
   - No business hours in the procedures: ask, then re-run load with `--hours "08:00-18:00"`.
   - Who decides escalations, only if no file names the Head of customer operations: pass it to build with
     `--reviewer "<name>"`.
   If load ends with exit code 2, a required source is missing (the case log or the mail, or the procedures). Stop,
   say what is needed and wait.
4. Run `python3 working/shipx-skill/shipx.py analyse --work working/shipx-run`. It counts every clock, applies the
   procedures, checks the records against each other, ranks the cases and lists the drafts to write. If it ends with
   exit code 2, stop and say what it printed.
5. Tell the user in one line, for example: "8 open cases cover 7 bookings. 3 of 7 exceptions are within the service
   level, 4 are past it, and Tailspin Toys meets the escalation rules."

## Step 4: Finds the documents (task "Finds the documents")

The analysis matches each case to its booking, the tracking events, the customs status, the mail from customers,
carriers and the broker, the claims and credit registers, the handover and the Teams messages. It keeps the newest
written word: a broker's mail that moves an inspection after the extract was taken wins over the extract. It tests
every dated statement against the records: a case note against the mail, a customer's word against the broker's
status, a handover's date against what the carrier confirmed in writing, a carrier's alarm figures against the
reefer download. A remark in a chat is not evidence.

Tell the user in one or two lines what the case log alone would have missed, for example: "The broker moved Lucerne
Publishing's inspection to Wednesday 25 November after the extract was taken, and the handover's delivery date for
Wide World Importers is not confirmed by the carrier."

## Step 5: Applies the policy (task "Applies the policy")

The analysis applies only the procedures in force (the highest version with an effective date on or before the run
date) and sets aside older versions and drafts. For each case it checks the first reply and the update interval in
business hours, the next step for the exception type (customs same-day notice and documents to the broker within the
hour, carrier notice within 24 hours for damage, the address asked the same day, no cause for a temperature alarm,
no unconfirmed delivery date), credits against the representative's limit and their approval, the escalation
triggers and one case for each booking. `references/exception-rules.md` explains every status.

Tell the user in two or three lines: which customers are past the service level and by how much, which rules are not
met, and what only the Head of customer operations or the claims desk can decide. Where records disagree, say that
both are shown and that Cowork does not choose.

## Step 6: Drafts the reply (task "Drafts the reply")

1. Read `working/shipx-run/evidence.md` in full.
2. Write `working/shipx-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-replies.md`. In short:
   - Every number, date and ID comes from evidence.md, never from mental arithmetic.
   - Each finding gets what, why and action with sources [S1]. Each case gets a two or three sentence summary. Do not
     change a status.
   - Each reply says what is known, what is not known and the next step with a date, in the customer's language. It
     offers no credit, refund or compensation, admits no liability, names no colleague, states no cause or date that
     the carrier or broker has not confirmed in writing, and carries no citations.
   - The escalation note gives the decider the facts in time order, the rules not met, what the customer asks and the
     decisions needed. Requests to carriers and the broker are short and specific.
   - Four to eight questions the Head of customer operations is likely to ask, with answers, the headline, the summary
     and the manager note.
3. Run `python3 working/shipx-skill/shipx.py check --work working/shipx-run` and fix everything it lists.
4. Run:
   `python3 working/shipx-skill/shipx.py build --work working/shipx-run --out working/shipx-out --preparer "<user name and role>" --reviewer "<Head of customer operations, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Customer operations
   representative"). The reviewer is the Head of customer operations named in the files or the user's answer, else
   leave it empty.
5. Publish the three files in working/shipx-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
6. Show the result card: pass `working/shipx-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
7. Under the card, write no more than 120 words: the result in one sentence, the decisions needed and who takes them,
   which file to open first (the workbook opens on its Summary sheet with the escalation list, and the exception
   summary holds the facts and every draft), and that the web page is the one to share with a manager. Offer one next
   step, such as placing the reply drafts in the user's Outlook drafts (only on the user's own data, and only as
   drafts) or re-running when the broker replies.

## Output

- **Escalation list (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the business hours late
  or left for each exception, every open case most urgent first with status colours, the checks and how to read the
  workbook. Then Escalation list, Findings, Service level clock, Shipment status, Policy applied, the timeline of the
  case to escalate (with a chart of where the days went), Inbox messages, Checks, Questions and open items, Drafts
  (not sent) and Sources.
- **Exception summary and next action (Word).** Key figures, the result in brief, the findings at a glance, the order
  to work the inbox, the facts of the escalation with the decisions for the Head of customer operations, the next
  action for each exception with its reply, the rules not met, the findings in detail, questions to expect, open
  items, every draft (not sent), how the pack was prepared, sources and the approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  representative can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post, reply, forward or flag anything, never contact a customer, a carrier or the broker,
  and never change a case, a booking, a customs entry, a register or a source file. Drafts stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Apply only the procedures in force. Set aside older versions and drafts, and say which were used.
- Never offer, approve or promise a credit, a refund or compensation, and never admit liability. The Head of customer
  operations decides credits above the limit and escalations, and the claims desk decides compensation.
- Never give a customer a delivery date, a release date or a cause that the carrier or the broker has not confirmed
  in writing. Where records disagree, show both with their sources and name who can confirm.
- Never invent a number, a date, a reason or a source. A remark in a chat is not evidence.
- Privacy: customers' staff appear by role and colleagues by the name the files use. Leave out any reason for a
  colleague's absence, and any personal detail beyond the case. Describe what people did, never their character.
- The pack is a draft until the Head of customer operations approves it. Say so.

## Example

**Request:** "Help me work through my shipment exception inbox" with the sample files.

**Result** (check values for the sample, never copy them into a pack): at 09:00 on Monday 23 November 2026 the inbox
holds 8 open cases for 7 bookings. 3 of 7 exceptions are within the service level and 4 are past it: Wide World
Importers 48.8 business hours late, Tailspin Toys 22.9, Adventure Works 19.3 and Northwind Traders 12.5. Tailspin Toys
(C-26-1187) meets all three escalation triggers and asks for USD 2,350, USD 18,000 and a call by Tuesday 24 November
(Needs decision). A USD 400 credit was offered above the USD 250 limit before approval (Breach). The safety
certificate took 21.6 business hours to reach the broker, against 1, and the case note conflicts with the mail
(Conflict). C-26-1203 duplicates C-26-1187 and its mail has had no reply for 8.4 business hours (Overdue). Northwind
Traders says its invoice is with the broker while the broker's extract disagrees (Conflict). The handover's delivery
date of 24 November for Wide World Importers is not confirmed by the carrier (Unsupported). The broker moved Lucerne
Publishing's inspection to Wednesday 25 November (Out of date). The handover's 6 of 7 first replies hides the update
delays (At risk). Coho Winery and Fourth Coffee pass. Version 3 of the procedures is set aside, and a health detail in
Teams is left out. 10 drafts, none sent. With only the four files on the scenario page, the same clocks hold, Lucerne
Publishing and Fourth Coffee are due today, and Northwind Traders and Wide World Importers show as Overdue.
````

## references/exception-rules.md

````markdown
# How the scripts judge each exception

Read this to explain a status to the user. The scripts apply these rules. Do not change a status by hand.

## The clock

- Service levels are counted in business hours, from the procedures (for example Monday to Friday, 08:00 to 18:00,
  local time), up to the run time (the "As of" time of the case export, or the time the user gives).
- The priority of the service sets two limits: the first reply (for example 4, 8 or 16 business hours for P1, P2 and
  P3) and the interval between updates (every 1, 2 or 3 business days).
- The first reply is counted from the time the exception reached the team.
- An update is a recorded message or call to the customer: the case log's first reply, the contact log and the
  outgoing mail. A note on the case is not an update, and the case log's "Last update" column is not counted, because
  it records any activity. When the case log shows later activity with no recorded contact, a check asks the user to
  confirm whether the customer was contacted.
- The next reply due is the earlier of the next update and the first reply of an unanswered second case for the same
  booking.

## Statuses on the escalation list

| Status | When |
|---|---|
| Escalate | The case meets an escalation rule: the customer wrote to a senior contact, asked for compensation, or the first reply limit was missed. The decider decides. |
| Merge | A second case for a booking that already has one. It is folded into the first and the customer is answered once. |
| Overdue | The next reply was due before the run time. |
| Due today | The next reply falls due later today. |
| On track | The next reply is due on a later day. |

Ranking, most urgent first: Escalate, then Overdue (P1 before P2 before P3, then the longest wait), then Due today
(earliest first), then On track (earliest first). A Merge case sits under its main case.

## Rules applied to each case

| Rule | Met when |
|---|---|
| First reply | The first reply came within the limit for the priority. |
| Update to the customer | The next update is not yet due. |
| Customs hold: same-day notice | The customer was told by the close of the business day on which customs asked. |
| Customs hold: documents to the broker | A document the customer sent reached the broker within the limit (1 business hour). |
| Damage: carrier notified | The carrier had the notice in writing within 24 hours of the report. |
| Carrier request answered | What the carrier asked for is recorded as sent. Otherwise it is Open. |
| Address: asked the same day | The customer was asked for the address the day the delivery failed. |
| Credits | A credit above the representative's limit has the decider's approval before it is offered. |
| Delay, temperature alarm | Applies to the reply: no delivery date the carrier has not confirmed in writing, and no cause for an alarm. |

## Finding statuses

| Status | Meaning |
|---|---|
| Needs decision | Only the decider can settle it (an escalation, a credit, a request for compensation). |
| Breach | A rule of the procedures was broken (for example a credit offered above the limit before approval). |
| Conflict | Two records disagree (a case note and the mail, a customer and the broker's status). Both are shown. Cowork does not choose. |
| Unsupported | A statement (for example in a handover) has no written confirmation from the carrier or the broker. |
| Out of date | A newer message changes a date that an extract still shows. The newer written word is used. |
| Overdue, Open, At risk, Due today | The clock or a request needs action, or a summary figure hides a problem. |
| Pass | Checked and in order, with the evidence. |

## Who decides

- The Head of customer operations decides escalations, credits above the limit and when held replies can go.
- The claims desk decides liability and compensation.
- The customer's own quality team decides whether goods after a temperature alarm can be sold.
- The representative checks and sends each reply. Cowork sends nothing.
````

## references/finding-sources.md

````markdown
# Finding the information for the shipment exception inbox

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move, flag, answer or send anything.

## What a freight forwarder uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Case log from the case management system: cases, notes, recorded contacts with customers | "case export", "exception cases", "case log", "tickets" | Team site or the representative's OneDrive, exported each morning | Required (or the mail, when there is no case export) |
| 2 | Shared exceptions mailbox: customer, carrier and broker messages | The shared mailbox ("exceptions@") and its folders | Outlook | Required |
| 3 | Exception procedures in force: service levels, next steps by type, credit limits, escalation, reply wording, contacts | "exception procedures", "customer operations procedures", "service levels" | Policy library or the team site | Required |
| 4 | Bookings and tracking events from the transport management system (TMS) | "booking export", "tracking events", "shipment status", "TMS extract" | Team site, exported each morning | Strongly advised |
| 5 | Customs broker status by declaration | "customs status", "broker status", "declaration status" | Team site or broker portal download | Strongly advised for customs holds |
| 6 | Last shift's handover note | "handover", "shift notes" | Teams Files or OneNote | Advised |
| 7 | Team channel messages about the cases | The customer operations or exceptions channel | Teams | Advised |
| 8 | Claims desk register and goodwill credit register | "claims register", "credit register", "goodwill credits" | Finance or claims team site | Advised when a claim or credit is involved |
| 9 | Carrier documents: reefer downloads, damage reports, rebooking notices | Attachments in the carrier's messages | Outlook | Optional, used as evidence |

## How to search

1. Fix the window first: from the oldest open case's report date to now. Ask the user for the time to count from
   only if no export states it.
2. Mail: read the shared exceptions mailbox (or the folder the user names) for the window. Search by booking numbers,
   case numbers and declaration numbers found in the case log. Keep messages from customers, carriers, the customs
   broker and colleagues about the cases. Read each message in full, with its attachments' names.
3. Files: use the Microsoft 365 search tool with the date, for example "exception cases export November 2026",
   "tracking events November 2026", "customs status extract", "exception procedures". Prefer the newest export of
   each kind. Use only the procedures in force (the highest version with an effective date on or before today) and
   say which versions were set aside.
4. Teams: read the customer operations channel for the window. Keep only messages about the open cases.
5. Download each file into working/shipx-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file where the tool allows. Otherwise write one Word or text file for the mailbox, with
a heading for each case and one block per message:

```text
Case C-26-1199: Northwind Traders, booking BK-26-42011
From: Customs desk, Litware Customs Brokers (customs.desk@litwareinc.com)
To: Contoso customer operations (exceptions@contoso.com)
Date: 18 November 2026, 15:20
Subject: BK-26-42011 documents requested
<the message body, as written>
Attachment: <file name, if any>
```

Teams messages, one line per message:

```text
[Fri 20 Nov 2026 11:15] Sam K. (Customer operations representative): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the checks compare it with the records.

## If something is missing

| Missing | What to do |
|---|---|
| Case log and mail | Stop. There is no inbox to work through. Ask for them. |
| Procedures | Stop. No service level or rule can be applied without them. Ask for the version in force. |
| Tracking and bookings | Carry on, take the status from the messages, and say so in the result. |
| Customs status | Carry on, judge customs holds from the messages and tracking, and say so. |
| Recorded contacts | Count updates from the first replies and the mail only, and ask the user to confirm any later activity the case log shows. |
| Registers | Say that no approval or claim record was found, rather than assuming one. |
````

## references/writing-the-replies.md

````markdown
# Writing narrative.json for the shipment exception inbox

Start from `working/shipx-run/narrative_template.json` and save the result as `working/shipx-run/narrative.json`.
Read `evidence.md` in full first. It lists the escalation list, every finding with its facts and sources, every
case with the rules applied to it, the timeline of the case to escalate and, for each draft, what it must say, what it
must not say and the dates it may use.

## Rules for every text

- Take every number, date, time and ID from evidence.md. When you need a new figure (a sum, a difference), compute it
  with Python. Never do arithmetic in your head. The quickest way is a short Python script that holds your wording and
  writes narrative.json.
- Formal British English in full sentences. No contractions, no semicolons, no Markdown, no bold-lead colon bullets,
  no slogans. Use "rather than" rather than "not X, Y".
- Dates in prose as "Tuesday 24 November", times as "13:15". Money as the files write it, for example "USD 2,350".
- Keep every id, title and status in the template as it is. Statuses come from the scripts.
- Cite sources as [S1] or [S2, S9] in the summary, the case summaries, the findings and the answers to questions.
  The headline needs none. Drafts go to other people, so they carry no citations.
- Never say anything was sent, approved or promised. The drafts are drafts. Write "we are sending" for what the user
  will do when the draft goes, never "we have sent".
- Describe what people did, never their character. Leave out every personal detail beyond the case: if a message
  gives a reason for someone's absence, say only that they are out of the office and until when.
- Refer to customers' staff by role (the head of supply chain of Tailspin Toys) and to your colleagues by the name
  the files use.

## Fields

| Field | Content |
|---|---|
| headline | One sentence: how many exceptions are past the service level at the run time, and the decision that matters most, with its deadline. At most about 300 characters. |
| summary | Two to four sentences with citations: the service-level picture, the case to escalate and the facts behind it, and anything the files contradict. |
| cases.<id>.summary | Two or three sentences with citations: where the shipment stands, what the customer asked or was told, and the clock. |
| findings.<id>.what | What Cowork found, with the numbers and dates from the facts, and citations. |
| findings.<id>.why | Why it matters: the rule, the customer or the deadline it affects. |
| findings.<id>.action | The next step and who takes it. Name the decider where a decision is needed. |
| drafts.<id>.body | The message, following the rules below. |
| questions | Four to eight questions the Head of customer operations is likely to ask, each with a short answer from the evidence and its sources. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |

## Replies to customers

Write each reply as the user will send it, in the customer's language (English unless evidence.md says otherwise):

1. A short greeting ("Hello,") and one line on what the message is about, with the booking number.
2. What is known: the status and only the dates the carrier or the broker confirmed in writing.
3. What is not known yet, said plainly.
4. The next step with a date, for example "We will update you by Wednesday 25 November."
5. The sign-off: the user's name, then "Customer operations" and the company.

Keep a reply under 190 words. An apology for a delay or a wait is fine. Never:

- offer, confirm or hint at a credit, a refund, compensation or a waived fee, or mention a credit amount
- admit liability ("our fault", "we are responsible") or blame a colleague, a team, the carrier or the broker
- name a colleague, or give any reason for someone's absence
- for a temperature alarm, say or hint what caused it (no "cause", "due to", "because of", "power", "failure") or
  whether the goods can be sold. Report only what the carrier measured and when.
- for a delay, give a delivery date when only the airport arrival is confirmed in writing
- for a customs hold or inspection, give a release date
- use a date that evidence.md does not list for that draft

A reply marked HOLD is still written in full. It waits for the decider, which the document and the workbook say.

## The escalation note and the requests

- The escalation note goes to the decider by first name. Give the facts in time order with dates and times, the rules
  not met with their numbers, what the customer asks, the decisions needed and that the reply is held. At most about
  260 words. No judgement of anyone.
- A request to a carrier or a broker is short and specific: the booking, the declaration or claim number, what you
  need and by when. If something must be attached, say what is attached so the user attaches it before sending.

## Example (a different company)

Reply, delay with only the airport arrival confirmed:

```text
Hello,

Thank you for your patience with booking BK-27-10442.

The airline has rebooked your 12 cartons on flight XY 310, departing on Monday 8 March. It expects the shipment to
arrive at North Airport on Tuesday 9 March. Customs clearance can start once it has arrived, so we cannot yet give you
a delivery date.

We will update you by Wednesday 10 March, or sooner when the airline confirms the arrival.

Kind regards,
Ana Diaz
Customer operations, Fabrikam Freight
```

Finding:

```json
{"what": "The carrier asked on Tuesday 2 March for the delivery receipt and the photographs, and nothing is recorded as sent [S2, S7].",
 "why": "The carrier cannot review the damage without them, and the customer's update was due on Thursday 4 March [S1].",
 "action": "Attach the receipt and the photographs to the draft for the carrier today, and send the customer the update."}
```

Then run `python3 working/shipx-skill/shipx.py check --work working/shipx-run` and fix everything it lists.
````

## Its scripts (9): scripts/cwkit.py, scripts/make_sample_files.py, scripts/shipx.py, scripts/shipx_analyse.py, scripts/shipx_build.py, scripts/shipx_check.py, scripts/shipx_common.py, scripts/shipx_findings.py, scripts/shipx_load.py

## What a good run on its sample files finds

1. Tailspin Toys (C-26-1187) meets all three escalation rules: it copied the Head of customer operations, asks for USD 2,350 and USD 18,000 (USD 20,350) and a call by Tuesday 24 November, and its first reply took 15.1 business hours against 4 (Needs decision)
2. A USD 400 goodwill credit was offered on 17 November above the USD 250 limit, and the credit register shows it as pending (Breach)
3. The product safety certificate took 21.6 business hours to reach the broker against 1, the case note dates its receipt two days after the mail, and the customer heard what customs needed 16.3 business hours late (Conflict)
4. C-26-1203 duplicates C-26-1187, and the escalation mail behind it has had no reply for 8.4 business hours (Overdue)
5. Northwind Traders says it sent the commercial invoice to the broker on Friday 20 November, but the broker's extract of 07:30 on Monday does not show it, and the P1 customer is 12.5 business hours past its update (Conflict)
6. The handover says Blue Yonder confirmed delivery on 24 November for Wide World Importers, but the carrier confirmed only the arrival at Alpha Airport, and the customer has had no update since 12 November (48.8 business hours late) (Unsupported)
7. Proseware Freight has waited since 17 November for the delivery receipt and the photographs on Adventure Works' damage claim, although the notice itself reached the carrier within 24 hours (Overdue)
8. The broker moved Lucerne Publishing's inspection to Wednesday 25 November after the customs extract was taken, the update is due at 13:15 and the customer's launch event on 27 November is at risk (Out of date)
9. The handover's 6 of 7 first replies on time (86%) hides that only 3 of 7 exceptions are within the service level once updates count (At risk)
10. Version 3 of the procedures (a USD 500 credit limit and an 8-hour P1 first reply) is set aside because version 4 applies from 1 October 2026 (Set aside (check))
11. A Teams message gives the health reason for a colleague's absence, and only "out of the office until Wednesday 25 November" is used (Pass (privacy check))
12. Coho Winery (14 hours above 8 C in both the carrier's mail and the reefer download, converted from Fahrenheit, no cause stated) and Fourth Coffee (address asked the same day, free storage until 26 November) are on track (Pass)

## What it gives back

- Escalation list: Opens on a one-page summary: every open case, most urgent first, with its service-level clock and next action. Workbook.
- Exception summary and next action: The order to work the inbox, the facts of the escalation and the next action for each case, with sources. Document.
- Reply drafts (unsent): A reply for each customer, the requests to the carrier and the broker, and the escalation note, in the document and the workbook. Email drafts only when you ask, and never sent.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
