# Packaged skill: escalation-fact-pack

Scenario page: "Help me handle complex cases and escalations" (Retail, consumer and hospitality; Client service advisor (luxury)).

## SKILL.md

````markdown
---
name: escalation-fact-pack
description: |
  Prepares the fact pack for one complex or escalated client case for a client service advisor at a luxury house.
  Reads the case record, its notes and contact log, the repair orders and the escalation thread, finds the mail,
  call records, workshop reports and Teams messages behind each fact, dates every fact with its source and marks what
  is confirmed or disputed, applies the client service guidelines in force (reply deadlines, warranty, repeat repairs,
  goodwill limits by role) and sets out the resolution options. Drafts the reply in the client's language with an
  English version, one clarification email per party and an escalation note, never sent. Delivers an Excel workbook
  that opens on a visual summary, a Word case summary with the resolution options and a one-page web summary. Use when
  asked to "help me handle complex cases and escalations", "prepare the fact pack for this escalated case", "the
  market has escalated this complaint, what do we know so far", "who do I need to ask to close this escalation",
  "which guidelines apply to this case" or "draft the reply for this escalated case". Do NOT use for shipment or
  delivery exceptions (handle-shipment-exceptions), a general guideline question with no case, deciding compensation
  or contacting the client.
metadata:
  category: operations
  icon: PersonFeedback
  version: "1.0.0"
---

# Escalation fact pack

## Overview

This skill helps a client service advisor handle a complex or escalated case before anyone replies to the client.
Cowork reads the case, finds the documents behind every fact, applies the policy and drafts the reply. The advisor
stays in charge: they choose the information, the market customer care lead approves any gesture or loan, and the
advisor and the head of client service decide the outcome. Scripts in `scripts/` do every date, count, match and check
and build every file, so nothing is typed by hand. This may be the user's first time with Cowork, so be welcoming,
say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- A market or a senior client contact has escalated a complaint to HQ client service.
- A case has passed between the boutique, the workshop, the market and HQ quality, and nobody holds the full history.
- The advisor needs to know what is confirmed, what is disputed and who to ask for each missing fact.
- A decision on a gesture, a courtesy watch, an exchange or a refund is coming and the facts must be in one place.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Shipment or delivery exceptions in logistics. Use handle-shipment-exceptions.
- A question about what the guidelines say in general, with no case.
- Deciding compensation or liability, or contacting the client. The pack prepares the decision and the drafts.

## Quick start

```
User: "Help me handle complex cases and escalations"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/efp-inputs/
3. Reads the case          efp.py load, then efp.py analyse
4. Finds the documents     report what the records confirm and where the accounts differ
5. Applies the policy      report the deadlines, the rules in conflict and who decides what
6. Drafts the reply        read evidence.md, write narrative.json, efp.py check, efp.py build, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/escalation-fact-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/escalation-fact-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name escalation-fact-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/efp-skill/`. The references are in `$D/references/`.
2. Check that `efp.py`, `efp_common.py`, `efp_load.py`, `efp_analyse.py`, `efp_findings.py`, `efp_check.py`,
   `efp_build.py`, `make_sample_files.py` and `cwkit.py` are present and that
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
   - "Use the sample files": made-up data for Contoso Maison, one escalated client case in autumn 2026. Your own files
     are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the case record, the escalation emails, the repair records and the client
     service guidelines, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/efp-inputs/

- Sample files: run `python3 working/efp-skill/efp.py sample --out working/efp-inputs`. Tell the user these are 13
  made-up sources that stand in for what a client service advisor uses (the case management system, the market's
  mailbox, the guidelines library, the approved reply library, the clienteling record, the boutique call log, the
  service centre's repair report, the Teams escalations channel, the market's goodwill register, three Outlook
  messages and a draft authority matrix that must not be used), plus a guide that answers anything you would
  otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/efp-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose. The four files on the scenario page (case record and repair data, escalation thread, guidelines, prior
  replies) work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found (files, and mail and messages by sender
  and date) and ask them to confirm before you use it.

## Step 3: Reads the case (task "Reads the case")

1. Run `python3 working/efp-skill/efp.py load --in working/efp-inputs --work working/efp-run`.
2. Tell the user in three to five short lines what you found: the case, the client (initials only), the product, the
   date the days are counted to, which file plays which part, and anything set aside and why (a draft, a guide, a
   duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions, for
   example:
   - More than one case, or the case asked for is not the one in the files: ask which, then re-run load with
     `--case CS-...`.
   - No dated note or message to count the days up to: ask, then re-run load with `--as-of YYYY-MM-DD`.
   - The client's language, only if no file gives it: ask, then re-run load with `--language "<language>"`.
   - Who decides the outcome, only if no file names the head of client service: pass it with
     `--decider "<name>, Head of client service"`.
   If load ends with exit code 2, a required source is missing (the case record, the escalation messages or the
   guidelines). Stop, say what is needed and wait.
4. Run `python3 working/efp-skill/efp.py analyse --work working/efp-run`. It dates every fact, checks every claim in
   the messages against the records, applies the guidelines and writes the findings. If it ends with exit code 2,
   stop and say what it printed.
5. Tell the user in one line, for example: "47 days since the hand-in, 10 days past the date given, and the first full
   reply is due on Tuesday 10 November."

## Step 4: Finds the documents (task "Finds the documents")

The analysis matches each fact across the case record, the repair records, the mail, the call log, the service
centre's report and Teams. A fact is Confirmed when two independent records agree, Recorded when one system holds it,
Stated when one person says it in a message, and Disputed when the accounts differ. Every sentence in the messages
that can be checked (a date, a count, a contact, an offer, the same fault, a cause) is tested against the records. A
remark in a chat is not evidence.

Tell the user in one or two lines what the case record alone would have missed, for example: "25 facts are dated and
14 are confirmed by two records. The call of 24 October is disputed: the call log shows a 38-second call that reached
voicemail, and no case note records it."

## Step 5: Applies the policy (task "Applies the policy")

The analysis applies only approved guidelines in force on the case dates, the later effective date where two
disagree (it sets aside drafts such as a proposed authority matrix), every deadline in business days, the warranty,
the repeat repair rule, the repair-time standard and the goodwill limits by role. It sets out the options with their
basis and who decides each, and lists the parties to ask with their questions.

Tell the user in two or three lines: the deadline that cannot slip, the offers that need a decision and by whom, and
any guidelines in conflict. Where accounts differ, say that both are shown and that Cowork does not choose.

## Step 6: Drafts the reply (task "Drafts the reply")

1. Read `working/efp-run/evidence.md` in full.
2. Write `working/efp-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-pack.md` (and `references/escalation-rules.md` to explain a status). In short:
   - Every number, date and ID comes from evidence.md, never from mental arithmetic.
   - Each finding gets what, why and action with sources [S1]. Do not change a status.
   - Recommend one option that is not "Not offered", and say why in two or three sentences.
   - The reply to the client is in her language with an English version, under the word limit, in the formal form,
     with no internal teams, no blame, no disputed fact stated as true and no return date the workshop has not
     confirmed. It names one contact and the date she will hear from us.
   - One email for each party in the template with their questions, the escalation note to the decider, five to eight
     questions with suggested answers, the headline, the summary and the manager note.
3. Run `python3 working/efp-skill/efp.py check --work working/efp-run` and fix everything it lists.
4. Run:
   `python3 working/efp-skill/efp.py build --work working/efp-run --out working/efp-out --preparer "<user name and role>" --reviewer "<head of client service, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Client service advisor"). The
   reviewer is the head of client service named in the files or the user's answer, else leave it empty.
5. Publish the three files in working/efp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
6. Show the result card: pass `working/efp-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
7. Under the card, write no more than 120 words: the result in one sentence, the decisions needed and who takes them,
   which file to open first (the workbook opens on its Summary sheet, and the case summary holds the options, the
   reply in both languages and every draft), and that the web page is the one to share with a manager. Offer one next
   step, such as placing the drafts in the user's Outlook drafts (only on the user's own data, and only as drafts) or
   re-running when HQ quality's opinion arrives.

## Output

- **Escalation fact pack workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the wait
  against the date given, the guideline points for review with status colours, the checks and how to read the
  workbook. Then Guidelines applied (each point with its effective date and result), Findings, Case timeline (every
  dated fact with its source and a chart of contacts by week), Claims checked, What the client was told, Resolution
  options, Case facts, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Case summary and resolution options (Word).** Key figures, the result in brief, the findings at a glance, what
  happened, the timeline, where the accounts differ, how the guidelines apply, the options with the recommendation,
  the reply in the client's language with the English version, what is still missing and who can answer, the findings
  in detail, questions to expect, open items, every draft (not sent), how the pack was prepared, sources and the
  approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  advisor can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or submit anything, never contact the client, never offer, approve or record a gesture,
  a loan or a remedy, and never change a case, a repair order or a source file. Drafts stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Apply only approved guidelines in force on the case dates, with the later effective date where two disagree. Set
  aside drafts and superseded versions, and say which were used.
- Never decide who is right where accounts differ. Show each account with its source and name who can confirm.
- Never invent a date, an amount, a reason or a source. A remark in a chat is not evidence.
- Never give the client a return date the workshop has not confirmed, and never state a disputed fact as true.
- Privacy: the client appears by initials and client ID only. Her phone number, email address, home address, date of
  birth and payment details stay out of the pack, the drafts and the chat. Describe what staff did, never their
  character.
- Gestures follow the limits by role. The market customer care lead approves a loan and gestures within the market's
  limit, and the advisor and the head of client service decide the outcome. The pack is a draft until they approve
  it. Say so.

## Example

**Request:** "Help me handle complex cases and escalations" with the sample files.

**Result** (check values for the sample, never copy them into a pack): case CS-2026-08817, Claire D., Aurore 38. As at
Monday 9 November 2026 the watch was handed in 47 days ago, and the date given to the client, 30 October, passed 10
days ago, although the repair is within the eight-week standard (Late). The first full reply is due on Tuesday 10
November, three days before the market's 13 November (At risk). The boutique manager offered a €300 voucher against a
€150 limit and a courtesy watch without approval (Needs decision). The call of 24 October is disputed: a 38-second
call that reached voicemail and no case note (Conflict). The client was not told of the new date by 7 October (Not
met). The watch cannot be back on 13 November, only on 17 November at the earliest (At risk). Warranty 4.4 and general
conditions 7.3 define a repeat repair differently and the later rule applies (Conflict). HQ quality's opinion is due
by 12 November (Open). The remark that she knocked the watch is unsupported. The contact counts, the warranty and the
same-day acknowledgment hold (Supported). 25 facts are dated, 14 confirmed. The draft 2027 authority matrix is set
aside. Six drafts are written, and none is sent.
````

## references/escalation-rules.md

````markdown
# How the scripts judge an escalated case

The scripts apply these rules. Use them to explain a status to the user, never to change one.

## Facts on the timeline

| Status | Meaning |
|---|---|
| Confirmed | Two independent records agree: for example the case notes and the repair system, or the case notes and the call log. Two notes in the same case record count once. |
| Recorded | One system records it and nothing contradicts it. |
| Stated | One person says it in a message or a chat and no record shows it. |
| Disputed | Two accounts differ. Both are shown with their sources. The pack never decides who is right. |

## Claims in the messages

Every sentence in a message or a chat post that carries something checkable is tested against the records: a date
(hand-in, the date given to the client, a change of date, an expected finish), a count ("contacted us four times"), a
contact ("I phoned her on 24 October"), an offer, "the same fault", a cause ("she knocked the watch") or a plan. A
remark in a chat is not evidence. A cause that would exclude the warranty is Unsupported unless an inspection or a test
shows it.

## Guidelines

- Only approved guidelines in force on the case dates apply. A draft or a superseded version is set aside and named.
- Where two guidelines in force disagree, the later effective date applies, and the conflict is reported so that the
  guideline owner can align them.
- Business days are Monday to Friday. Public holidays are not counted, so the market should check them.
- The first full reply is counted from the client's complaint. The market's deadline is counted from the escalation.
  The pack shows both and uses the earlier.
- A return date is given to the client only once the workshop has confirmed it. The workshop's expected finish is not
  the date the client gets the watch back.
- Gestures follow the limits by role. An offer above the limit of the person who made it, or not recorded before it
  was made, needs a decision by someone with the authority: keep it, change it or withdraw it.

## Findings, in this order

1. The first full reply deadline (At risk when two business days or fewer remain, Not met when it has passed).
2. Offers made without the authority or the approval they need (Needs decision).
3. Accounts that differ about what the client was told (Conflict).
4. A changed date not told to the client in time (Not met).
5. A date given to the client that has passed, even when the repair is within the usual repair time (Late).
6. A return date that cannot be given yet (At risk).
7. Guidelines that disagree on the case (Conflict).
8. An opinion or a decision that is still awaited (Open).
9. A remark that no record supports (Unsupported).
10. Clean passes, so that the decider sees what holds: the contact counts, the warranty, the acknowledgment
    (Supported, or Gap when nothing is on file).

## Options

The options come from the guidelines found: finish the repair with a courtesy watch when the guidelines allow a loan,
confirm a gesture already offered when someone with the authority can approve it, an exchange when the repeat repair
rule and HQ quality's opinion allow it, and a refund only where the guidelines provide for it. An option the
guidelines do not allow is listed as Not offered with the reason. The decider chooses. Cowork recommends one.

## Privacy

The pack refers to the client by the initials in the case and the client ID. The client's phone number, email
address, home address, date of birth and payment details are read only to match calls and never written into the pack,
the drafts or the chat.
````

## references/finding-sources.md

````markdown
# Finding the information for an escalation fact pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything. Never contact the client.

## What a luxury house uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Case record: the case, its notes, the contact log (activities) and the people to ask | "case export", the case number, "CS-" | Case management system (for example Dynamics 365 Customer Service), exported to Excel, or the case's SharePoint folder | Required |
| 2 | Escalation messages: the client's complaint, the boutique's and the market's messages, HQ quality's answer | The case number, the client's initials, "escalation", "réclamation" | Outlook: the market's shared mailbox and the user's inbox | Required |
| 3 | Client service guidelines with numbered clauses and effective dates: complaint handling, warranty, general conditions of service, voice and tone, goodwill limits by role | "guidelines", "complaint handling", "warranty", "conditions of service", "goodwill" | Guidelines library on SharePoint | Required |
| 4 | Product and repair data: the watch record, the repair orders and their status history | The serial number, the repair order "RO-" | After-sales repair system, often copied into the case export | Strongly advised |
| 5 | Service centre repair report: intake inspection, operations, timing tests, the plan | "repair report", the repair order number | Service centre site or the repair system | Advised |
| 6 | Client record: form of address, language, preferred channel, segment, consents | The client ID "CL-" | Clienteling CRM export | Advised (read only the fields the pack needs) |
| 7 | Approved replies in the house voice | "approved replies", "reply library", "templates" | Client service team site | Advised |
| 8 | Boutique call log | "call log", "call detail", the boutique name | Boutique telephony export | Optional |
| 9 | Teams messages about the case | The case number, the client's initials | The client service escalations channel and chats | Optional |
| 10 | Goodwill and courtesy watch register | "goodwill register", "loan watches" | The market's SharePoint list | Optional |

## How to search

1. Start from the case number. If the user gave only a client name, search the case system export for it and ask
   which case is meant when more than one matches. Never choose between two clients with the same name.
2. Files: use the Microsoft 365 search tool with the case number, the serial number and the repair order number, then
   "client service guidelines", "complaint handling guideline", "warranty guideline", "general conditions of service",
   "voice and tone", "goodwill limits" and "approved replies". Prefer the approved version of each guideline. Note any
   draft or superseded version so that it can be set aside.
3. Mail: search for the case number, the client's initials and the product name from the date the watch was handed in
   to today. Read each message in full, including the client's original language.
4. Teams: read the escalations channel and the chats that name the case for the same window. Keep only messages
   about the case.
5. Download each file into working/efp-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask them
   to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each email as an .eml file, or write one text file for the thread in working/efp-inputs/ with one block per
message, in date order:

```
Message 1
From: Celeste Burton <customercare.fr@contoso.com>
To: clientservice.hq@contoso.com
Date: 2026-11-06 08:45
Subject: ESCALATION: Claire D., CS-2026-08817
<the message body, as written>
```

Write Teams messages one per line:

```
[Fri 6 Nov 2026 09:05] Celeste Burton (Customer care lead, France): <the message, as written>
```

Copy text exactly as written. Do not summarise, translate or correct it: the pack quotes it and checks it against the
records. When the client wrote in another language, keep the original and add "English version:" with a translation
marked as such.

## If something is missing

| Missing | What to do |
|---|---|
| Case record | Stop. A fact pack is not built from mail alone. Ask for the case export. |
| Escalation messages | Ask the user to forward or attach them. |
| Guidelines | Stop and ask for them. Never quote a guideline from memory. |
| Repair data | Carry on, say that the repair dates come from the case notes only, and name the service centre as the party to ask. |
| Client record | Use the language in the case record and the formal form of address. |
| Call log, Teams, register | Carry on and say what they would have settled, for example whether a call was made. |
````

## references/writing-the-pack.md

````markdown
# Writing narrative.json

Start from working/efp-run/narrative_template.json and save the result as working/efp-run/narrative.json. Read
evidence.md in full first. It holds the case, the dates and counts, the timeline, the claims checked against the
records, the guidelines applied, the findings with their facts, the options, what the client has been told, the
voice and tone rules with the approved replies, and the parties to write to with their questions.

## Rules for every text

- Take every number, date, amount and ID from evidence.md. Never do arithmetic in your head. If you need a new figure,
  compute it with Python from analysis.json.
- Cite sources as [S1] or [S2, S6] after the fact they support. Use only the ids listed in evidence.md.
- Formal British English, full sentences, no contractions, no semicolons, plain text (no Markdown, no bullets with
  asterisks). Dates as "Tuesday 10 November 2026", or "10 November" when the year is clear. Amounts in euros as the
  case shows them, for example €300.
- Keep the ids, titles and statuses from the template. The scripts set the statuses.
- Never decide who is right where accounts differ. Write what each party says and what the records show.
- Never invent a reason, a date or a source. Say what is not known and who can confirm it.
- Describe what people did, never their character. No blame, in the pack or in any draft.
- Prefer "the date given to the client" to "promised". Never write that anything was sent, approved or agreed by
  Cowork.
- Refer to the client by the initials in the case (for example Claire D.). Never write her email address, phone
  number, home address, date of birth or payment details.

## Fields

| Field | What to write |
|---|---|
| headline | One sentence, under 300 characters: where the case stands and the most urgent point, for example the reply deadline and the decisions it needs. |
| summary | Two to four sentences with citations: what happened, what is disputed, what the guidelines require next, what is recommended. |
| case_summary | Three to six short lines in date order: the purchase and any earlier repair, this repair and the date given, the change of date and what the client was told, the complaint and the escalation, where the repair is now. |
| findings[].what | What the files show, with numbers and citations, in two to four sentences. |
| findings[].why | Why it matters for closing the case at the first full reply. One or two sentences. |
| findings[].action | What to do next, by whom and by when. One or two sentences. |
| recommendation | option: one option id that is not "Not offered". why: two or three sentences with citations. Prefer an option that honours what the client has already been told when it can be approved within the limits, and leave the remedy until HQ quality has given its opinion. |
| client_reply | subject and body in the client's language, subject_en and body_en in English. See below. |
| drafts | One email for each party in the template, to the person named. See below. |
| escalation_note | To the decider. Subject with the case number and the decision date. Body: the case in three sentences, each decision needed with who takes it and by when, the recommended option and why, what is disputed. |
| questions | Five to eight questions the head of client service is likely to ask, each with a suggested answer that cites its sources. Cover what the client was told, the offer, the repeat repair, when the client gets her watch back, the deadlines and whether an exchange or a refund is possible now. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never present time saved as money. |

## The reply to the client

Follow the voice and tone guideline quoted in evidence.md and the approved replies:
- Open with the form of address from the client record ("Chère Madame," in French), thank the client for her
  message, restate her concern in her terms, give the outcome or the next step, and name one contact with the shared
  client service address.
- Stay under the word limit in each language. Avoid the words the guideline lists, and in French also
  "malheureusement" and "problème". Use "vous" throughout.
- Regret the wait and that she had to ask for news. Never state a disputed fact as true (do not write "nobody told
  you" or "we did not call you").
- No internal teams, no blame, no escalation. "Our workshop" and "the boutique" are fine.
- Give no return date that the workshop has not confirmed (evidence.md lists them). Give instead the date by which
  she will hear from us (the next contact date in evidence.md).
- Mention only what the recommended option includes. Write it as it would be sent once the decisions are recorded.
  Acknowledge her request for an exchange or a refund and say when she will have an answer, without promising either.
- The English version says the same as the reply, sentence for sentence.

## Emails to the parties

One email for each party listed in evidence.md: greet the person by first name, give the context in one or two
sentences with the dates, ask the questions listed for that party (numbered if there are more than one), give the
date by which the answer is needed (usually the reply deadline), thank them and sign with the user's first name.
Neutral and short. These are drafts and are never sent.

## Example (one finding and a reply, from a different case)

```json
{
  "id": "F2",
  "what": "The boutique manager offered a gift voucher of €200 by phone on 12 May [S2, S6]. The limit for the role is €150, and the market customer care lead may approve up to €500 [S3]. No approval is recorded in the register [S9].",
  "why": "An offer made without the authority to make it either has to be approved or withdrawn, and a withdrawal would be the client's second disappointment.",
  "action": "Ask the market customer care lead to approve or withdraw the voucher before the reply goes, and to record the decision in the case."
}
```

Reply body in English for that case: "Dear Mr K., thank you for your message of 12 May about your bracelet. We
understand how much you were looking forward to wearing it again, and we regret the wait and that you had to ask us
for news. Our workshop is checking the clasp, and we will write to you by Friday 22 May with the result and the next
step. In the meantime we are pleased to confirm the gift voucher of €200 that the boutique mentioned. Paul N., client
service advisor, remains your contact at clientservice.hq@contoso.com. Yours sincerely, Contoso Maison Client Service"

Then run `python3 working/efp-skill/efp.py check --work working/efp-run` and fix everything it lists.
````

## Its scripts (9): scripts/cwkit.py, scripts/efp.py, scripts/efp_analyse.py, scripts/efp_build.py, scripts/efp_check.py, scripts/efp_common.py, scripts/efp_findings.py, scripts/efp_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. The first full reply is due by Tuesday 10 November 2026, five business days after the complaint of 3 November and three days before the market's 13 November, which counts from the escalation of 6 November. The acknowledgment gave the client the same date (At risk)
2. The boutique manager offered a €300 gift voucher (her limit is €150) and a courtesy watch (which needs the market customer care lead) by phone on 4 November, with no approval and recorded only afterwards (Needs decision)
3. The boutique manager says she phoned the client on 24 October about the delay, and the client says nobody called. No case note or contact log entry exists, the call log shows a 38-second call that reached voicemail, and on 28 October the client still asked about 30 October (Conflict (accounts differ))
4. The workshop moved the date on 5 October and asked the boutique to tell the client. The guideline required it by 7 October, and on 14 October she was told only that the watch was at the workshop (Not met)
5. The date given to the client, 30 October, passed 10 days ago, while the repair is still within the eight-week standard to 18 November, so a report against the standard shows the case on track (Late)
6. 13 November is the workshop's finish date rather than a return date: the final test runs from 10 to 12 November and the watch reaches the boutique on 17 November at the earliest (At risk)
7. Warranty 4.4 (2025, six months) and general conditions 7.3 (2026, twelve months) define a repeat repair differently. The watch came back 195 days after the first return, so it is a repeat repair under the later rule only (Conflict)
8. No exchange or refund can be decided before HQ quality's opinion, expected by Thursday 12 November (Open)
9. A Teams remark that the client knocked the watch: the intake inspection found no marks of impact and a sealed case back (Unsupported)
10. The client's four contacts after the hand-in, and her "asked twice for news", are confirmed by the contact log (Supported)
11. The fault is the same as in February, the warranty runs to 12 December 2027 and the rate of +20 s/day is outside the standard of -2 to +6 (Supported)
12. The complaint was acknowledged on the day it arrived (Supported)
13. The draft goodwill authority matrix for 2027, which would put the €300 offer within the boutique manager's limit, is set aside (Check: set aside)
14. The client record's mobile number, email, address, date of birth and card digits stay out of the pack, and the client appears as Claire D. (Check: Pass (privacy))
15. The hand-in, the date given, the date change and the expected finish agree across the case record, the messages and the repair records (Check: Pass)

## What it gives back

- Escalation fact pack workbook: Opens on a one-page summary with the wait against the date given and the guideline points for review, then the timeline, the claims checked and the options. Workbook.
- Case summary and resolution options: Every fact with its source, where accounts differ, the options within policy, the reply in the client's language with an English version, one email per party and the escalation note, all unsent. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
