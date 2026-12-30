# Packaged skill: assemble-case-briefs

Scenario page: "Help me work through today's payment investigations queue" (Financial services; Payments operations specialist).

## SKILL.md

````markdown
---
name: assemble-case-briefs
description: |
  Works through the morning's payment investigations queue for a payments operations specialist. Reads every open
  case at the cutoff, ties it to its payment, the bank messages and the client mail, applies the operating procedures
  (service levels, review order, duplicate and identity rules, requester checks, recalls, returned funds and claims),
  and writes one evidence-linked brief per case with its next action and a reply drafted from the approved wording,
  never sent. Delivers the SLA risk list for the team lead as an Excel workbook that opens on a visual summary, the
  case briefs and reply drafts in Word, and a one-page web summary. Use when asked to "help me work through today's
  payment investigations queue", "assemble the case briefs", "prepare the evidence-linked exception pack", "surface
  conflicting evidence and ambiguous transaction references", "draft the unsent replies for the confirmed cases" or
  "which cases breach the service level today". Do NOT use for sending replies or bank messages, changing a case
  status, releasing, returning or recalling a payment, or deciding an interest or compensation claim.
metadata:
  category: operations
  icon: DocumentEdit
  version: "1.0.0"
---

# Case briefs for the payment investigations queue

## Overview

This skill helps a payments operations specialist work through the morning's payment investigations queue. Cowork
reads every open case at the cutoff, finds the payment, the bank messages and the client mail behind it, applies the
operating procedures and drafts a reply for each case. The specialist stays in charge: they choose the information,
the team lead confirms the register and what may be said on held cases, and the head of payment operations decides
interest and compensation claims. Scripts in `scripts/` do every calculation and build every file, so no date,
amount or count is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are
about to do and why in one sentence at each step, and keep messages short.

## When to use

- The morning snapshot of the queue is out and the analysts need one brief per case before they start.
- The team lead wants the SLA risk list: which cases are late, due today or at risk, and what each one needs.
- A case has conflicting evidence, an ambiguous payment reference or a sender who is not registered.
- Replies to clients and messages to other banks are wanted in draft, within the approved wording.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Sending a reply or a bank message, changing a case status, or releasing, returning or recalling a payment. The case
  owner does that in the system of record after review.
- Deciding an interest or compensation claim. The head of payment operations decides.
- Rebuilding the whole history of one complex or escalated case, or reviewing the team's performance.

## Quick start

```
User: "Help me work through today's payment investigations queue"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/briefs-inputs/
3. Reads the case          briefs.py load, then briefs.py analyse
4. Finds the documents     report the ties to payments, duplicates and senders
5. Applies the policy      report the service levels, the decisions and the checks
6. Drafts the reply        read evidence.md, write narrative.json, briefs.py check, briefs.py build, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/assemble-case-briefs; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/assemble-case-briefs 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name assemble-case-briefs 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/briefs-skill/`. The references are in `$D/references/`.
2. Check that `briefs.py`, `briefs_common.py`, `briefs_load.py`, `briefs_analyse.py`, `briefs_check.py`,
   `briefs_build.py`, `make_sample_files.py` and `cwkit.py` are present and that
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
   - "Use the sample files": made-up data for Contoso Financial Services, the payment investigations queue of Monday
     23 November 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this morning's queue export, the payment messages, the shared mailbox and
     the operating procedures, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/briefs-inputs/

- Sample files: run `python3 working/briefs-skill/briefs.py sample --out working/briefs-inputs`. Tell the user these
  are 12 made-up sources that stand in for what a payment investigations team uses each morning (the case management
  system, the payment hub and bank message archive, the shared mailbox, the procedures library, client reference
  data, the reconciliation system, yesterday's SLA risk list, the team's Teams channel and the product terms), plus a
  guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/briefs-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found (files, and mail and messages by
  sender and date) and ask them to confirm before you use it.

## Step 3: Reads the case (task "Reads the case")

1. Run `python3 working/briefs-skill/briefs.py load --in working/briefs-inputs --work working/briefs-run`.
2. Tell the user in three to five short lines what you found: the queue, the run date, the cutoff and the snapshot,
   which file plays which part, the procedures in force, and anything set aside and why (a draft procedure, the
   guide, mail about a closed case).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Run date or cutoff unclear (no run details, or snapshots from several mornings): ask, then re-run load with
     `--run-date YYYY-MM-DD --cutoff HH:MM`.
   - No approved procedures, or more than one approved version: ask which is in force, then re-run load with
     `--procedure "<file name or version>"`. Without procedures, the fallback rules are used and marked on the first
     page for the team lead to confirm.
   - The team lead's name, only if no file names one. It goes in the approval block as the reviewer.
   If load ends with exit code 2, a required source is missing (the queue export or the payment messages). Stop, say
   what is needed and wait.
4. Run `python3 working/briefs-skill/briefs.py analyse --work working/briefs-run`. It recomputes every due date in
   business days from the day each case was opened and compares it with the aging file. If it ends with exit code 2
   there is no open case to brief. Stop and say so.
5. Tell the user in one line, for example: "20 cases were open at the 07:30 cutoff: 5 are already past the service
   level, 4 are due today and 3 more are due tomorrow."

## Step 4: Finds the documents (task "Finds the documents")

The analysis ties each case to its payment on the payment ID only, never by a client's name, and attaches the bank
messages, the client mail and the replies already sent, the client's registered contacts, returned funds in suspense
and yesterday's promised action. It forms candidate duplicate groups only on exact matches (ordering account,
beneficiary account, amount, currency and value date, or the same end-to-end reference), labels them "Candidate - not
merged" and never merges them. Tell the user in one or two lines, for example: "19 of 20 cases tie to one payment.
Two candidate groups need the team lead: two identical Trey Research payments, and a second Blue Yonder Airlines
message from an address that is not registered."

## Step 5: Applies the policy (task "Applies the policy")

The analysis applies the procedures in force: the service level of each case type, the review order and the issue
rules (overdue, status conflict, ambiguous identity, due today, at risk, missing rule, missing note, stale evidence),
requester checks, recall indemnities, the limit for returned funds, changes before the value date and the
compensation method for claims. It ranks every case into the SLA risk list and says what each case needs first today:
a reply or chase, a check of the record, a team lead decision or a head of payment operations decision.

Tell the user in two or three lines: the decisions needed and who takes them, the checks that failed, and the held
cases. A case is held when no payment or more than one ties to it, when it sits in a candidate duplicate group, or
when a sender is not registered. On held cases the drafts say nothing transaction-specific until the team lead
confirms the limits, and nothing goes to an unregistered sender. Where two sources disagree, both appear side by side
in the brief and neither is chosen.

## Step 6: Drafts the reply (task "Drafts the reply")

1. Read `working/briefs-run/evidence.md` in full.
2. Write `working/briefs-run/narrative.json` from `narrative_template.json`, following
   `references/writing-briefs.md`. In short:
   - Every number comes from evidence.md or analysis.json, never from mental arithmetic. Copy amounts as written
     there ("US$48,250.00", "EUR 12,900.00").
   - Each case gets a summary of one to three sentences with sources [S1] and one next action that says who does
     what, and by when. When a decision is needed, the decider comes first.
   - Each reply starts from the approved texts in `suggested` and follows its reply mode. Never admit fault, promise
     a credit, a return, a date, interest or compensation, name another client or show a full account number. A held
     case gets a holding reply or an information request only.
   - Write what each finding means and what happens next, the notes to the team lead and the head of payment
     operations, three to eight questions with suggested answers, the headline, the summary and the manager note.
3. Run `python3 working/briefs-skill/briefs.py check --work working/briefs-run` and fix everything it lists.
4. Run:
   `python3 working/briefs-skill/briefs.py build --work working/briefs-run --out working/briefs-out --preparer "<user name and role>" --reviewer "<team lead, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Payments operations
   specialist"). The reviewer is the team lead named in the files or the user's answer, else leave it empty.
5. Publish the three files in working/briefs-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
6. Show the result card: pass `working/briefs-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
7. Under the card, write no more than 120 words: the result in one sentence, the decisions waiting for the team lead
   and the head of payment operations, which file to open first (the SLA risk list opens on its Summary sheet, and
   the case briefs hold one brief per case with every draft), and that the web page is the one to share with a
   manager. Offer one next step, such as copying the reply drafts into the user's Outlook drafts for the case owners
   to review (only on the user's own data, and only as drafts) or re-running after the team lead's decisions.

## Output

- **SLA risk list (Excel).** Opens on a Summary sheet: key figures, the story of the morning, a chart of the cases by
  what they need today, the top of the risk list with status colours, the checks and how to read the workbook. Then
  the SLA risk list (every case in review order with its due date, time left, issues, next action, owner and reply
  status), Findings, the facts, messages, service level trace, duplicates, previous actions and claims behind it,
  Checks, Questions and open items, Drafts (not sent) and Sources.
- **Case briefs and reply drafts (Word).** Key figures, the result in brief, findings at a glance, the decisions
  needed, then one brief per case in review order with the eight sections of the procedures' brief template, the
  questions to expect, every draft, how the pack was prepared, sources and the approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  specialist can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a reply or a bank message, never change a case status, never release, return or recall a
  payment, and never change a source file. Drafts stay drafts until the case owner and the team lead review them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Use only the approved procedures in force. Set aside drafts and superseded versions, and say which was used.
- Tie a case to a payment on the payment ID only. Never match on a client's name, and never mention another client
  or another client's payment in a draft.
- On held cases, write nothing transaction-specific until the team lead confirms the limits. Never reply to, or act
  on bank details from, a sender who is not registered for the client.
- Never admit fault, promise a credit, a return, a date, interest or compensation, or state an interest figure to a
  client before the head of payment operations decides.
- Never invent a status, date, amount or reason. Show conflicting evidence side by side, choose neither side, and
  name who can confirm. A colleague's note of a phone call is not evidence until the bank confirms it in a message.
- Show account numbers as the last four digits only. Private individuals appear as initials only.
- The pack is a draft until the team lead confirms the register and the analysts check the briefs. Say so.

## Example

**Request:** "Help me work through today's payment investigations queue" with the sample files.

**Result** (check values for the sample, never copy them into a pack): 20 cases were open at the 07:30 cutoff on
Monday 23 November 2026. Five are already past the service level (the oldest, the Fabrikam claim INV-26-4105, was due
on 13 November), four are due today and three more on Tuesday 24 November. INV-26-4101 still says "Awaiting
beneficiary bank", but status report M03 shows the credit on 19 November (Conflict). Two identical Trey Research
payments of US$140,000.00 and a second Blue Yonder Airlines message from blueyonder-airlines.net wait for the team
lead (Needs decision). INV-26-4105 and INV-26-4116 wait for the head of payment operations, at US$167.09 and US$1.98
by the procedure. The Litware phone agreement has no confirming message (Unsupported), and the Northwind Traders
recall went out on an expired indemnity (Gap). The draft procedures RP-2026.4 were set aside. 18 replies and 4 bank
messages were drafted, 9 ready for review, and none was sent.
````

## references/finding-sources.md

````markdown
# Finding the information for the payment investigations queue

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move or send anything.

## What a bank uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Queue export at the morning cutoff: open cases, aging, case notes, run details | "exceptions queue", "investigations queue", "open cases", "aging", "case history" | Queue reports library in SharePoint or Teams Files, exported from the case management system | Required |
| 2 | Payments behind the cases and the messages with other banks, with the latest status | "payment messages", "payment status", "message archive", "SWIFT", "pacs", "camt", "payment hub" | Payment hub reports, exported from the payment hub or the message archive | Required |
| 3 | Operating procedures in force: service levels, routing, issue and duplicate rules, approved wording | "operating procedures", "reference pack", "RP-", "investigation procedures", "playbook" | Procedures library in SharePoint | Strongly advised (else the fallback rules are used and marked) |
| 4 | Client mail and the replies already sent | Messages in the team's shared mailbox about the open cases | Outlook shared mailbox | Strongly advised |
| 5 | Client reference data: registered mail domains and contacts, call-back numbers, recall indemnities | "client reference", "authorised contacts", "static data", "indemnities" | Export from the client relationship system | Advised (requester and indemnity checks need it) |
| 6 | Returns suspense and nostro open items | "suspense", "returns suspense", "nostro open items", "reconciliation" | Reconciliation reports | Advised (age of returned funds) |
| 7 | Yesterday's SLA risk list with the actions promised | "SLA risk list", "service level risk", "morning list" | Team site | Advised (carried-forward actions) |
| 8 | The team's channel: draft procedures, register checks, phone notes | Messages in the investigations channel | Teams | Optional |
| 9 | Internal mail from the head of payment operations or relationship managers about open cases | Mail that names a case number or a client in the queue | Outlook | Optional |
| 10 | Schedule of payment charges with the charge options | "schedule of charges", "tariff", "price list" | Intranet or product terms library | Optional (charges cases) |

## How to search

1. Fix the window first: the run date and the cutoff (for example Monday 23 November 2026 at 07:30). Look for the
   queue snapshot of that morning and the files exported after it.
2. Files: use the Microsoft 365 search tool with the run date, for example "exceptions queue 2026-11-23", "payment
   messages 23 November 2026", "operating procedures payment investigations", "SLA risk list 20 November". Prefer the
   newest file of each kind in the team's library. Ignore personal copies. Bring drafts of procedures only to set
   them aside, and say so.
3. Mail: in the shared mailbox, find the messages that name a case number from the queue, or a client in the queue,
   from the opening date of the oldest case to the cutoff. Read each message in full, including the sender address.
4. Teams: read the team's investigations channel for the last five business days. Keep only messages about the queue,
   the procedures or the open cases.
5. Download each file into working/briefs-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save .eml files as they are. Otherwise write one text file for the mail and one for the Teams messages in
working/briefs-inputs/.

client-mail.txt, one block per message, with a heading line naming the case when you know it:

```
# INV-26-4101: Wide World Importers
From: AP team, Wide World Importers <ap.team@wideworldimporters.com>
To: Payments operations <payments.ops@contoso.com>
Date: Wednesday 18 November 2026 08:50
Subject: Re: Payment of 48,250.00 USD not received by our supplier
<the message body, as written>
```

team-channel.txt, one line per message:

```
[Mon 23 Nov 2026 07:18] Carlos Slattery (Team lead, payment investigations): <the message, as written>
```

Copy text exactly as written, including the sender address. Do not summarise or correct it: the briefs quote it and
the requester check reads the address.

## If something is missing

| Missing | What to do |
|---|---|
| Queue export | Stop. There is nothing to brief. Ask for it. |
| Payment messages | Stop. Cases cannot be tied to payments. Ask for the payment hub or message export. |
| Procedures | Carry on with the fallback rules, say so on the first page, and ask the team lead to confirm them. |
| Client mail | Carry on. Replies are drafted from the records only, and unanswered mail cannot be found. Say so. |
| Client reference | Carry on. Say that senders and recall indemnities were not checked. |
| Suspense, previous list, Teams | Carry on and say what was not checked. |
````

## references/writing-briefs.md

````markdown
# Writing narrative.json for the case briefs

Start from `working/briefs-run/narrative_template.json` and save the result as `working/briefs-run/narrative.json`.
Read `evidence.md` in full first. It lists, for every case in review order, the facts with their source locators, the
issues the procedures raise, the sources that disagree, the context from Teams and internal mail, and a suggested
reply built from the approved texts with the facts already filled in.

The quickest way is a short Python script that loads the template, sets each field, and writes `narrative.json`.

## Rules for every field

- Use only facts from `evidence.md`. Copy amounts as they are written there ("US$48,250.00", "EUR 12,900.00"). Never
  work out a number in your head. When you need a count or a difference, compute it with Python from
  `analysis.json`.
- Cite sources as [S1] or [S2, S4] in summaries, findings, questions and notes. Never put citations in a client reply
  or a bank message, because those leave the bank.
- Formal British English, short sentences, no contractions, no semicolons, no Markdown. Dates as "Monday 23 November
  2026" or "23 November".
- Do not change `case`, `client`, `rank`, `sla`, `needs`, `reply_mode`, `to`, `subject` or `codes`.
- Write what the records show. Never guess why a bank was slow or who was at fault.

## Each case

| Field | What to write |
|---|---|
| `summary` | One to three sentences: what the client asked, where the payment stands at the cutoff, and what is wrong or settled, with [S#]. |
| `next_action` | One sentence: who does what, and by when ("Sam K. updates the case from M03 and sends the reply below today."). When a decision is needed, the decider comes first. |
| `reply.body` | The reply to the client (see below). Leave it empty only when `reply` is null. |
| `bank_message.body` | One to three formal sentences to the beneficiary bank, from `suggested`. Payment ID, reference, amount and value date as in the evidence. |
| `no_reply_reason` | When `reply` is null: one sentence on why there is no reply and where the reply is drafted instead. |

### Replies follow the approved texts and the reply mode

Start from `reply.suggested`: the approved texts of the procedures (codes R1 to R11), already filled in. Keep the
greeting and the sign-off. You may join or reorder its sentences, open with one sentence that refers to the client's
own message, and add the case number. Add no fact that is not in the case evidence.

| Reply mode | What the reply may say |
|---|---|
| Ready for review | The approved texts in full. |
| Ready after a check | The approved texts in full. The brief says what the case owner checks first. Do not mention the check in the reply. |
| Holding reply only | That the message or claim was received and is being reviewed. No amount, no date, no outcome, no interest figure. |
| Information request only | Only the information needed, as in R7. No amount, date, reference or account of any payment, because nobody has confirmed which payment it is. |
| Covered by another draft | No reply on this case. Say in `no_reply_reason` which case carries the reply. |

Never in a reply: fault, error, mistake, liable, "responsible for", "will be credited", "will be returned", "will
arrive", guarantee, promise, "by the end of the day", "compensation of", "interest of", refund, waive, goodwill. The
only allowed mention of a return is the approved R5 sentence "We cannot say whether or when the funds will be
returned." Never name another client of the bank: the client may read its own beneficiary's name and nothing else.
Show accounts as "ending 8820", never in full. Never write to an address that is not registered for the client.

## Findings

For each finding in the template, write `what` (two or three sentences with the numbers and [S#]) and `action` (one
sentence: what happens next and who does it). Keep the title as it is.

## Notes to colleagues (drafts, never sent)

- `notes.team_lead`: to the team lead, for the register check. Open with the picture (late, due today, at risk), then
  one line per decision needed ("INV-26-4111 and INV-26-4112: which payment to recall."), what the previous list
  promised and what is still open, and what was set aside. Sign with the user's first name.
- `notes.head` (only when there are claims): to the head of payment operations. For each claim: the payment, the value
  date, the credit date, the days late, the message timeline, and the figure the procedures give, stated as a fact
  for the decision. Say that nothing about interest has gone to the client.

## Questions, headline, summary and manager note

- `questions`: three to eight questions the team lead or the head of payment operations will ask, each with a
  suggested answer from the evidence and its sources. Cover the cases that breach today, every decision, anything
  unsupported, and what was set aside.
- `headline`: one sentence of at most 300 characters: how many cases are late and due today, and what decides the
  day.
- `summary`: two to four sentences with [S#]: the service level picture, the biggest risks, and what is ready.
- `manager_note`: four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in
  the Microsoft 365 tenant and nothing was sent, and a plain request for more Cowork capacity. Never present time
  saved as money.

## Example (one case from a different queue)

```json
{
  "case": "INV-26-5007", "client": "Northwind Traders", "reply_mode": "Ready for review",
  "summary": "Northwind Traders says its supplier has not received EUR 8,100.00 with value date 2 December [S2]. The beneficiary bank accepted the payment on 2 December and has not reported a credit [S3].",
  "next_action": "Jo L. sends the bank message below and the reply to the client today.",
  "reply": {"body": "Dear Treasury team,\n\nThank you for your message about case INV-26-5007.\n\nWe have asked the beneficiary bank to confirm the credit of your payment of EUR 8,100.00 with value date 2 December (reference NWT-20261202-003). We will write to you again when we have their answer.\n\nKind regards,\nPayments operations\nContoso Financial Services"},
  "bank_message": {"body": "Please confirm the date of credit and the account credited for our payment PMT-7790114 (reference NWT-20261202-003) of EUR 8,100.00, value date 2 December."}
}
```

Then run `python3 working/briefs-skill/briefs.py check --work working/briefs-run` and fix everything it lists.
````

## Its scripts (8): scripts/briefs.py, scripts/briefs_analyse.py, scripts/briefs_build.py, scripts/briefs_check.py, scripts/briefs_common.py, scripts/briefs_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. INV-26-4101 still says "Awaiting beneficiary bank", but status report M03 of 19 November reports the credit that day, and the client's chaser of 18 November has had no reply. The case is 4 business days past its service level (Conflict)
2. Two interest claims wait for Wanda Howard, head of payment operations: Fabrikam (INV-26-4105, credited 6 days after the value date, US$167.09 by section 9 of RP-2026.3, 6 business days past its service level) and Margie's Travel (INV-26-4116, 3 days, US$1.98). The holding replies name no figure (Needs decision)
3. INV-26-4111 and INV-26-4112: two identical Trey Research payments of US$140,000.00 to the same account on 17 November. PMT-7733842 is credited and PMT-7733841 only accepted, and the client asks to recall "the second payment" without naming it. Both sides are set out side by side and the group is not merged (Needs decision)
4. INV-26-4114 and INV-26-4119: a second message about the Blue Yonder Airlines payment comes from blueyonder-airlines.net rather than the registered blueyonderairlines.com, asks for the full account number and gives new bank details. Nothing goes to that address, and the registered contact is called (Needs decision)
5. INV-26-4102: the Northwind Traders recall went out on 19 November, but the client's recall indemnity expired on 31 October, and the chase planned for 20 November is not on file (Gap)
6. INV-26-4106: Friday's SLA risk list and the Teams channel say Woodgrove Bank agreed by phone to return US$18,720.00, but no message from the bank confirms it, so the reply says only that the recall is with the bank (Unsupported)
7. INV-26-4109: no payment ties to the Coho Winery case. Two payments name Coho Winery as beneficiary but belong to other clients, so the reply only asks for the payment details and names no payment (Gap)
8. The run details say evidence validation passed and no case is blocked, but INV-26-4105 and INV-26-4110 come from Friday's 17:00 snapshot and INV-26-4109 has no payment (Gap)
9. Two changes must reach the beneficiary bank before the value date: INV-26-4110 by 15:00 today and INV-26-4117 by 15:00 on Tuesday 24 November (At risk)
10. The draft procedures RP-2026.4 are set aside because they are not approved, and RP-2026.3 is used for every case (Set aside)
11. INV-26-4113: charge option SHA and the schedule of charges explain the US$35.00 an intermediary bank deducted from VanArsdel's payment. No procedure section covers a charges dispute, so the team lead sets the routing (Supported)
12. INV-26-4115, INV-26-4118 and INV-26-4120 are on time and their records agree, so the replies are ready for review (Supported)

## What it gives back

- SLA risk list for the team lead: Opens on a one-page summary with the cases in review order, what each one needs today and the checks. Workbook.
- Case summary and next action per item: One brief per case: facts with sources, conflicting evidence side by side, the next action and an approval block. Document.
- Reply drafts (unsent): A reply for each case from the approved wording, with bank messages and notes to the team lead and the head of payment operations, none sent. In the document and the workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
