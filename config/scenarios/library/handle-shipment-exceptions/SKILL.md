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
