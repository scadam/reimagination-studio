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
