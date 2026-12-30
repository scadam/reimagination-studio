# Packaged skill: client-call-preparation-and-report

Scenario page: "Help me prepare for client calls and handle the follow-up" (Financial services; Relationship manager).

## SKILL.md

````markdown
---
name: client-call-preparation-and-report
description: |
  Prepares a relationship manager for one client call and handles the follow-up. Reads the CRM record, the lending
  system exposure, service cases, the last call report, client mail and Teams, reconciles them in the bank's source
  order, tracks every open next step against the five-business-day rule, and writes a one-page call brief in which
  every line cites its source, with follow-up drafts and proposed CRM changes for approval. After the call it turns
  the approved notes into the call report and the client follow-up. Delivers an Excel next-step tracker that opens
  on a visual summary, a Word call brief and a one-page web summary. Use when asked to "help me prepare for client
  calls and handle the follow-up", "prepare me for this client call and handle the follow-through", "pull the
  account history and reconcile it with email, Teams, KYC and prior call notes", "write the call report and the
  follow-up from my meeting notes" or "which next steps for this client have stalled". Do NOT use for a periodic
  KYC review, a credit application or a pipeline review across a whole portfolio, and never to send mail or change
  a CRM record.
metadata:
  category: sales
  icon: Handshake
  version: "1.0.0"
---

# Client call preparation and follow-up

## Overview

This skill helps a relationship manager in commercial banking prepare for one client call and follow it through.
Cowork reads the account, finds the context, drafts the one-page brief and drafts the follow-ups that move every
stalled next step. The relationship manager stays in charge: they choose the information, approve each draft and
each CRM change one at a time, and the head of commercial banking decides anything sensitive, such as what may be
said about a renewal. Scripts in `scripts/` do every calculation and build every file, so no figure is typed by
hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one
sentence at each step, and keep messages short.

## When to use

- A client call is in the calendar and the relationship manager wants a brief with sources before it.
- Next steps from earlier calls have stalled and need an owner, a date and a chaser.
- A relationship has just changed hands and the new relationship manager needs the full picture.
- The call has happened and the approved notes must become the call report, the client follow-up and the CRM
  changes.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A periodic KYC review or a refresh of the client file.
- A credit application, a limit increase or pricing approval. Those follow the credit process.
- A pipeline review across a whole portfolio. This skill handles one client and one meeting at a time.

## Quick start

```
User: "Help me prepare for client calls and handle the follow-up"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/ccp-inputs/
3. Reads the account        ccp.py load
4. Finds the context        ccp.py analyse, then report the next steps that wait
5. Drafts the brief         read evidence.md, write narrative.json, ccp.py check
6. Drafts follow-ups        ccp.py build, publish three files, show the result card
After the call: add the approved notes, run load, analyse, check and build again for the call report
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/client-call-preparation-and-report; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/client-call-preparation-and-report 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name client-call-preparation-and-report 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/ccp-skill/`. The references are in `$D/references/`.
2. Check that `ccp.py`, `ccp_load.py`, `ccp_analyse.py`, `ccp_build.py`, `ccp_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   account", "Finds the context", "Drafts the brief", "Drafts follow-ups". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Financial Services, a client call on 1 December 2026. Your own
     files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the client's CRM record and exposure report, the last call report,
     recent client mail and Teams messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/ccp-inputs/

- Sample files: run `python3 working/ccp-skill/ccp.py sample --out working/ccp-inputs`. Tell the user these are 12
  made-up sources that stand in for what a relationship manager uses before a call (the CRM, the lending, credit and
  KYC systems, loan servicing, the client folder, Outlook, Teams, the calendar and the call standard), plus a guide
  that answers anything you would otherwise ask. In the sample, the user is Isaiah L., who took over Wide World
  Importers on 23 November. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/ccp-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Find the meeting first, then the sources for that one client.
  Show the user what you found and ask them to confirm before you use it. If the Dynamics 365 Sales plugin is
  connected, you may read the account, contacts, activities and opportunities from it, read only.

## Step 3: Reads the account (task "Reads the account")

1. Run `python3 working/ccp-skill/ccp.py load --in working/ccp-inputs --work working/ccp-run`. With the user's own
   files, add `--as-of <today, YYYY-MM-DD>` so that business days count to today. With the Contoso sample files
   (Wide World Importers), leave it out: the scripts then count to the newest export in the files.
2. Tell the user in three to five short lines what you found: the client and the meeting, who attends, which file
   plays which part, the relationship manager (and any handover), and anything set aside and why (a draft memo, a
   guide file).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The client name matches more than one account: list them and ask which, then re-run load with `--client`.
   - No meeting found, no meeting time, or the purpose is marked "inferred": ask, then re-run load with
     `--meeting "2026-12-01 10:00"` and `--purpose "<purpose>"`.
   - Client attendees, or the preparation and close-out deadlines, when neither the invitation nor the request
     gives them: `--attendees "Jordan P., Sam T."`, `--prep-deadline`, `--closeout-deadline`.
   If load ends with exit code 2, a required source is missing (the CRM record). Stop and say what is needed.

## Step 4: Finds the context (task "Finds the context")

1. Run `python3 working/ccp-skill/ccp.py analyse --work working/ccp-run`.
2. It merges the last call's actions, open CRM tasks and opportunity next steps, client requests in mail and chat,
   commitments made by the bank, open service cases, the credit checklist and expired KYC documents into one ranked list
   of next steps, counts business days against the call rules and reconciles the sources. Tell the user in one or
   two lines, for example: "11 next steps are open and 6 have waited more than five business days. The client has
   waited 38 business days for the euro pricing, and the CRM shows that opportunity as lost."

## Step 5: Drafts the brief (task "Drafts the brief")

1. Read `working/ccp-run/evidence.md` in full.
2. Write `working/ccp-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never from memory.
   - Every brief line, finding and answer cites its sources ([S3]). Client drafts carry no source tags or internal
     references.
   - The brief fits on one page: short lines, three or four points to raise, three or four questions to ask.
   - Nothing on the do-not-raise list appears anywhere: undisclosed credit decisions or terms, figures from a draft,
     another client's name or deal, health or family details about client staff.
   - Keep the finding statuses the analysis set. Where sources disagree, give both values with their dates.
   - Write four to eight questions the client is likely to ask, with suggested answers inside the call rules.
3. Run `python3 working/ccp-skill/ccp.py check --work working/ccp-run` and fix everything it lists.

## Step 6: Drafts follow-ups and save (task "Drafts follow-ups")

1. Run:
   `python3 working/ccp-skill/ccp.py build --work working/ccp-run --out working/ccp-out --preparer "<user name and role>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Relationship manager").
2. Publish the three files in working/ccp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/ccp-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the item that needs the user today,
   which file to open first (the call brief for the meeting, the workbook for the tracker) and that the web page is
   the one to share with a manager. Offer one next step: on the user's own data, to put the approved drafts in
   their Outlook drafts folder one at a time (never sent), or to write the call report once the call has happened.

## After the call

1. Ask for the relationship manager's approved notes (a file, or text they paste). Never write a call report from
   the calendar, the brief or memory, and use a transcript only when the client consented to the recording. With the
   sample files, run `python3 working/ccp-skill/ccp.py sample-notes --out working/ccp-inputs`.
2. Save pasted notes as `working/ccp-inputs/approved-call-notes.txt`: a title line "Approved call notes: <client>",
   a line such as "Tuesday 1 December 2026, 10:00 to 11:05. Notes approved by Isaiah L. on 1 December 2026.", a line
   "Attendees: ...", then one numbered point per topic ("4. Documents. Jordan P. will send ...").
3. Run load, analyse, check and build again into a new run folder (`working/ccp-run-2`, `working/ccp-out-2`). The
   template now asks for `call_report`, `followup_email` and `internal_drafts` in place of the brief and the
   findings. Quote amounts and dates exactly as noted, and write "Not stated" where the notes give no owner or
   date. The checks say whether the dates agreed on the call still meet the renewal paper date: say so in the
   headline when they do not, and draft a note to the credit analyst.
4. Show the call report, the follow-up with its exact recipients and each proposed CRM change, and take each
   approval separately. Apply nothing yourself. On the user's own data, create an Outlook draft only for an email
   the user approved, and never send it.

## Output

- **Next-step tracker (Excel).** Opens on a Summary sheet: key figures, the story, a chart of how long each open
  next step has waited against the five-day mark, the next steps with their status, the checks and how to read the
  workbook. Then Next steps (the tracker, ranked, with the follow-up that moves each step), Findings, Call brief,
  Exposure (with the revolving line's use over time), Account history, Opportunities, Service cases, Proposed CRM
  changes, Sector news, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Call brief (Word).** Page 1 holds the key figures and the result in brief. Page 2 is the one-page call brief to
  take into the meeting (objective, what we know with a source on every line, what to raise, questions to ask, do
  not raise). Then the chart of waiting next steps, the findings at a glance, the next steps, the CRM changes to
  approve, what the call report will need, findings in detail, questions to expect, the follow-up drafts (not
  sent), how the pack was prepared, sources and approval. After the call, page 2 is the call report and the pack
  holds the client follow-up and the internal drafts.
- **What Cowork did (web page).** The run on one page, to share with a manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or forward a message, never change a CRM record or a source file, and never contact
  the client. Drafts stay drafts until the relationship manager sends them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never mention a credit decision, proposed limit, margin or pricing that the client has not been told in writing,
  and never use figures from a draft or unapproved document.
- Never name another client or repeat its figures. Never repeat health or family details about client staff, and
  refer to client staff by first name and initial.
- Never invent a figure, a commitment, a date or an attendee. Write "Not stated" or "Not available" and name who
  can confirm it.
- Exposure comes from the lending system. Where sources disagree, show both values with their dates rather than
  choosing one silently.
- If the client cannot be matched to one CRM record, stop and ask rather than merge two histories.
- The relationship manager approves every draft and every CRM change, one at a time. The head of commercial
  banking decides escalations and anything said about a renewal before the credit committee.

## Example

**Request:** "Help me prepare for client calls and handle the follow-up" with the sample files.

**Result** (check values for the sample, never copy them into a pack): Wide World Importers owes US$15.18M of
US$19.75M in limits (76.8%), but the revolving line is 91.4% used, peaked at 97.6% on 30 October and matures on 29
January 2027, 59 days after the call. The CRM still shows US$13.98M from 31 August. Of 11 open next steps, 6 are
late: the euro forward pricing promised for 2 October is 38 business days late while the CRM shows that
opportunity closed lost, and the letter of credit discrepancy WWI-4471 has had no client update since 9 November.
The renewal paper is due on 3 December without the Q3 management information and with the beneficial ownership
certification expired. Sam T.'s question on renewal terms needs Joni S.'s decision. The draft memo, another
client's deal and a health detail are kept out. Six follow-ups and nine CRM changes wait for approval.
````

## references/call-rules.md

````markdown
# Call rules, statuses and how the scripts decide

Read this when the user asks why an item has its status, or when their bank's rules differ from the defaults.

## The rules the scripts apply

The scripts read the bank's own rules from a "Call rules" sheet or a contact and call reporting standard when one is
supplied. Otherwise they use these defaults, which match the scenario page, and the Checks sheet says so.

| Rule | Default | Where it shows |
|---|---|---|
| Source order | Lending system, then CRM, then call reports, then mail and chat | Exposure always comes from the lending system. A CRM figure that differs is shown with its date as a Conflict. |
| Utilisation flag | Above 85% of the limit | Exposure sheet, brief, a finding when the total hides it. Term loans amortise and are not flagged. |
| Maturity flag | Within 90 days of the call | Exposure sheet and brief. |
| Next step flag | More than 5 business days | Next-step tracker, chart, checks. |
| News window | 30 days before the call, older items only when the event is still ahead | Sector news sheet and brief. |
| Call report and client follow-up | Within 3 business days of the call | The close-out deadline and the after-call step. |
| Renewal approval | At least 30 days before the facility matures | Renewal finding. |
| Credit decisions | Never raised until communicated to the client in writing | Do-not-raise list. |
| Other clients | Never named | Do-not-raise list. |
| Approval | The relationship manager approves each draft and each CRM change, one at a time | Everywhere. |

To use the user's own values, they supply their rules sheet or standard. Never change a threshold silently.

## Business days

Monday to Friday. A step with a due date counts from the due date. A step with no due date counts from its last
movement (the last update, reply or message). A client request counts from the day the client asked. The count is
taken on the "information as of" date, which is the date of the newest export unless the user gives another.

## Next-step statuses

| Status | Meaning |
|---|---|
| Late | Past its due date, or more than 5 business days with no movement. |
| At risk | Inside its time today, but due before the call, reaching 5 business days by the call, or needed for a renewal that is at risk. |
| Needs decision | The step cannot move without a decision by someone other than its owner, for example renewal terms before the credit committee. |
| On hold | Held until a committee or a review, as a record in the sources says (for example a card limit change held until the credit review). |
| Open | Moving and inside its time. |
| Done | Evidence shows it happened (a reply, a received file, a closed case). |

Ranking: client requests that wait for an answer first, then late steps needed for the renewal, then other late
steps, then other steps needed for the renewal, then the rest, the longest wait first in each group, with done
steps last.

## Finding statuses

| Status | Use |
|---|---|
| Conflict | Two sources disagree (the CRM says closed, the client is asking). Both values are shown with their dates. |
| At risk | A limit, a date or a timetable that may be missed. |
| Gap | Something required is missing or expired. |
| Late | A commitment or a case past its time. |
| Needs decision | Only the named decider can settle it. |
| Unsupported | A claim with no evidence from the client. |
| Set aside | A draft, a superseded file or information that must be kept out. |
| Resolved | Done, but not yet recorded. |
| Pass | Checked and consistent. |

## What is never written

A credit decision, proposed limit or pricing that the client has not been told in writing. Figures from a draft
that is not approved. Another client's name, deal or figures. Health or family details about client staff. Hedge
pricing or a hedging recommendation, unless a licensed Markets salesperson leads that part of the call.
````

## references/finding-sources.md

````markdown
# Finding the information for a client call

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything. Search for one client and one meeting only.

## First, pin down the client and the meeting

Find the meeting in the user's calendar (the next meeting with the client's name, or the one the user named). Take
the date, time, location, attendees and agenda from it. If the client's name matches more than one account in the
files you find, list the candidates and ask which one is meant. Never merge two clients' histories.

## What a bank uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | CRM export of the client: record, contacts, activities and tasks, opportunities | "CRM export", "account history", "client record", "opportunities" | Exported from the CRM to the client folder, or the Dynamics 365 Sales plugin when it is connected | Required |
| 2 | Lending system exposure report: facilities, limits, outstanding, maturities | "exposure report", "facility report", "limits and utilisation" | Credit or client folder in SharePoint, exported from the lending system | Required |
| 3 | Products held and service cases | "holdings", "product summary", "service cases", "case export" | Core banking and case management exports | Strongly advised |
| 4 | Last call report and its actions | "call report", "meeting notes", "visit report" | Client folder or the CRM | Strongly advised |
| 5 | Client mail and internal mail about the client since the last call | Mail from the client's domain, and mail naming the client | Outlook | Strongly advised |
| 6 | Deal team chat | Chats and channel posts naming the client | Teams | Advised |
| 7 | Call rules or the client contact and call reporting standard | "call rules", "call reporting standard", "client contact policy" | Policy library | Advised (else the defaults in call-rules.md are used and said) |
| 8 | Renewal case and credit committee calendar | "credit workflow", "renewal checklist", "committee calendar" | Credit workflow export | Optional |
| 9 | KYC periodic review and documents | "KYC status", "periodic review", "due diligence" | KYC system extract | Optional |
| 10 | Daily balances | "daily balances", "loan servicing", "drawn balances" | Loan servicing download (.csv) | Optional (peaks and movements) |
| 11 | Sector news | "sector digest", "market news", "research" | Research mail or site | Optional |
| 12 | The relationship manager's approved notes, after the call | "call notes", "meeting notes" | The user | Needed for the call report |

## How to search

1. Fix the window: from the last call report (or 12 months back when there is none) to today.
2. Files: use the Microsoft 365 search tool with the client's name and the source words above, for example
   "Wide World Importers exposure report", "Wide World Importers call report", "call reporting standard". Prefer the
   newest export of each kind. Leave out drafts and personal copies, and say so if they are all there is.
3. Mail: messages from the client's mail domain and messages that name the client, in the window. Read each one in
   full, including forwarded messages.
4. Teams: chats and channel posts that name the client, in the window.
5. Download each file into working/ccp-inputs/ with the file tool and keep the original names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove. Mention any file that belongs to another client and leave it out.

## Saving mail and messages so the scripts can read them

Write mail to working/ccp-inputs/client-mail.txt, one block per message, and Teams messages to
working/ccp-inputs/teams-messages.txt, one line per message. Copy the text exactly as written.

```
From: Jordan P. <jordan.p@wideworldimporters.com>
Sent: Thursday, 12 November 2026 09:12
To: Avery R. <avery.r@contoso.com>
Subject: Euro forward quote and the line renewal
<the message body, as written>
```

```
[Mon 23 Nov 2026 09:48] Morgan D. (Trade finance specialist): <the message, as written>
```

## Saving CRM records read from the Dynamics 365 Sales plugin

When the CRM is read through the plugin rather than an export, save each table as a CSV file in
working/ccp-inputs/, one row per record, with these headers (extra columns are fine):

| File | Headers |
|---|---|
| crm-client-record.csv | Account ID, Client, Segment, Industry, Relationship manager, Client since, Total exposure per CRM (USD k), Exposure updated, Credit review status |
| crm-contacts.csv | Contact ID, Name, Role, Email, Preferred channel, Last contacted |
| crm-activities.csv | Activity ID, Date, Type, Subject, Owner, Status, Due date, Linked opportunity, Notes |
| crm-opportunities.csv | Opportunity ID, Opportunity, Product, Stage, Size (USD k), Expected close, Owner, Last updated, Next step |

Write dates as 2026-11-13 and client staff by first name and initial. Read only: never update a record through the
plugin.

## If something is missing

| Missing | What to do |
|---|---|
| CRM record | Stop. The brief cannot be built from mail alone. Ask for the export. |
| Exposure report | Carry on, show exposure as "Not available" and say so on the first page. |
| Meeting details | Ask once for the date, time and attendees. |
| Call report | Carry on from the CRM activities and say that no call report was found. |
| Call rules | Use the defaults in call-rules.md and say so. |
| Approved notes after the call | Wait. Never write a call report from the calendar entry or from memory. |
````

## references/writing-the-brief.md

````markdown
# Writing narrative.json for the call pack

Start from `working/ccp-run/narrative_template.json` and save the result as `working/ccp-run/narrative.json`.
Read `evidence.md` in full first. It holds the exposure, the renewal timetable, the KYC documents, every next step
with its business days and status, the findings with their facts, the proposed CRM changes, the follow-ups to
draft with the facts each may use, the messages as written and the do-not-raise list.

## Rules for every text

- Take every number and date from evidence.md or analysis.json. When you need a new figure, compute it with Python.
  The quickest way is a short Python script that loads the template, holds your wording and writes narrative.json.
- Cite sources as [S3] or [S3, S10] after the fact they support, in every text except the client drafts.
- Never use anything on the do-not-raise list, even in internal text: a credit decision or proposed terms that the
  client has not been told in writing, figures from a draft, another client's name or deal, and health or family
  details about client staff. The check blocks the patterns listed in evidence.md.
- Client staff appear by first name and initial (Jordan P.). Colleagues appear as the files name them.
- Never write that a draft was sent or that a record was changed. Cowork drafts and proposes, and the relationship
  manager decides. Avoid the words "promise" and "guarantee", which the check reads as a commitment: write "due
  date" or "commitment" instead.
- Where two sources disagree, give both values with their dates and say which one the source order prefers.
- Formal British English, short full sentences, no contractions, no semicolons, no Markdown. Dates as "Tuesday 1
  December" or "1 December 2026". Money as US$15.18M, US$690K or US$1,590.
- Keep the finding titles and statuses as they are in the template. The analysis set them.

## The one-page call brief

The brief must fit on one page, so every line is short and holds only what the relationship manager needs in the
room. The check enforces the limits.

| Field | Content | Limit |
|---|---|---|
| objective | What the call must achieve, in one or two sentences, with citations. | 200 characters |
| brief[] | One line per topic, in the template's order. Rewrite the script's text in plain sentences, keep its facts and sources, and leave out what does not help on the call. | 190 characters each |
| to_raise[] | Three or four points to raise, most important first, each with its reason and citation. | 170 characters each |
| questions_to_ask[] | Three or four open questions for the client, each tied to a fact (a news item, a request, a gap). | 140 characters each |

The limits count the text without its source tags.

The "Do not raise" box, the next-step tracker and the CRM changes are written by the script.

## Findings

For each finding write three short texts:
- `what`: what Cowork found, with the numbers, dates and citations from evidence.md.
- `why`: why it matters for this call or this client, in one or two sentences.
- `action`: what to do next and who does it, in one or two sentences. Name the follow-up draft or the CRM change
  that moves it when there is one ("Approve U4 to reopen the opportunity").

## Follow-up drafts (never sent)

evidence.md lists each draft with its recipient, purpose, the next steps it moves and the facts it may use. Write
`subject` (keep the template's unless it reads badly) and `body`.
- Open with a greeting by first name and close with the relationship manager's first name (for colleagues) or
  name and role (for the client).
- One purpose per message. Ask for one thing with a date, before the call where it helps.
- Client drafts hold no internal references (no NS, ACT, OPP, CON or U numbers, no source tags), nothing on terms,
  limits or pricing, and only what the client already knows or may be told. Apologise plainly for a missed
  commitment.
- The draft to the head of commercial banking states what you plan to say on anything sensitive, lists the steps
  past five business days and asks for the decision only they can take, with a date.
- Line breaks: use "\n\n" between paragraphs.

## Questions to expect

Four to eight questions the client is likely to ask on the call, each with a suggested answer that stays inside
the call rules and cites its sources. Include the awkward ones: the missed commitment, the terms of the renewal,
the open service case.

## Headline, summary and manager note

- `headline`: one sentence, under 300 characters, with the result that matters most before the call.
- `summary`: two to four sentences that tell the story: exposure and the line that matters, how many next steps are
  late and which client requests wait, what needs a decision, and what was drafted.
- `manager_note`: four or five sentences in the relationship manager's voice: what Cowork did, what it found, that
  everything stayed in the tenant and nothing was sent, and a plain request for Cowork capacity for the team.

## After the call

When the analysis says the phase is "after", the template holds `call_report`, `followup_email` and
`internal_drafts` in place of the brief, the findings and the drafts written before the call. Write them from the
approved notes only (never from the calendar, the brief or memory, and never from a transcript without the client's
consent). evidence.md lists what the brief found before the call as context, and the checks show whether the dates
agreed on the call still meet the renewal paper date.

| Field | Content |
|---|---|
| call_report.client_said[] | What the client said, one item per point, as close to the notes as possible. |
| call_report.we_confirmed[] | What the relationship manager confirmed or decided. "No commitment was made" is a confirmation. |
| call_report.actions[] | `action`, `owner` and `due` (2026-12-02) exactly as the notes give them. When the notes give no owner or no date, write "Not stated". The check refuses a date that is not in the notes. |
| call_report.open_questions[] | What is still open after the call. |
| followup_email | To the client attendees: thanks, what was confirmed, the actions with their dates, and nothing the notes do not say. No terms, no internal references. |
| internal_drafts[] | One short message per colleague who owns an action from the call (`to`, `cc`, `subject`, `purpose`, `body`), for example the credit analyst when an agreed date misses the paper date. Remove the empty example if there are none. |

## Example (one finding and one draft, from a different client)

```json
{"id": "F3", "title": "Renewal timetable at risk: paper due Friday 11 December, 1 client document outstanding",
 "status": "At risk",
 "what": "The paper for the committee on 17 December is due to Credit on Friday 11 December [S5]. The audited accounts, due on 30 November, have not arrived [S5, S6].",
 "why": "If the paper misses its date, the next committee falls after the latest approval date for the line.",
 "action": "Ask Lynne R. on the call for the accounts by 9 December, and tell the credit analyst the date the same day."}
```

```json
{"id": "D3", "to": "Kevin S.", "subject": "Card limit letter for Fourth Coffee",
 "body": "Hello Kevin,\n\nThe client asked on 3 November when the revised card limit letter will arrive. It was due on 6 November.\n\nCould you tell me by Friday 20 November when it will go out, so that I can give the client a date on our call?\n\nThank you,\nMegan"}
```

Then run `python3 working/ccp-skill/ccp.py check --work working/ccp-run` and fix everything it lists.
````

## Its scripts (7): scripts/ccp.py, scripts/ccp_analyse.py, scripts/ccp_build.py, scripts/ccp_common.py, scripts/ccp_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Jordan P. asked again on 12 November for a euro forward quote for about EUR 5 million, while the CRM shows OPP-3102 closed lost and the pricing due on 2 October (ACT-5009) is 38 business days late (Conflict)
2. The revolving line is 91.4% used, above 85% every business day since 28 September with a peak of 97.6% on 30 October, and the 76.8% across all facilities hides it (At risk)
3. The renewal paper is due to Credit on Thursday 3 December for the committee on 10 December, the client still owes the Q3 management information (due 31 October) and the KYC certification, and the next committee on 14 January falls after the latest approval date (At risk)
4. The beneficial ownership certification expired on 2 November, requested on 5 October with no reply (Gap)
5. The CRM shows US$13.98M of exposure from 31 August against US$15.18M in the lending system on 20 November, and the daily balances explain the whole difference (Conflict)
6. Sam T. asked on 18 November whether the renewal keeps today's terms. An internal credit note has not been communicated, the CRM plans to agree terms on the call and the committee only sits on 10 December (Needs decision)
7. The draft annual review memo v0.3 has not been reviewed by Credit: set aside, and its figures are kept out (Set aside)
8. Another client and its deal are named in a colleague's mail and in the deal team chat: kept out (Set aside)
9. The letter of credit discrepancy WWI-4471 (SC-88211) has been open since 5 November with no client update since 9 November, and the client chased it on 12 November (Late)
10. "Ready to sign in January" for supply-chain finance has no client evidence, and OPP-3104 has sat at Discovery since 12 October (Unsupported)
11. The 2027 import forecast arrived on 20 November as Sam T. said it would, but it is not logged and OPP-3103 still waits for it (Resolved)
12. The meeting details agree across the invitation, the CRM and the mail (Pass)

## What it gives back

- One-page call brief with sources: Page 2 of the call brief: every line cites its source, with what to raise, what to ask and what not to raise. Document.
- Call report and follow-up drafts (unsent): Before the call, a drafted follow-up for every stalled next step. After the call, the call report, the client follow-up and the CRM changes from your approved notes. Document.
- Next-step tracker: Opens on a one-page summary: how long each next step has waited, its status and the follow-up that moves it. Workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
