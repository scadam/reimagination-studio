# Packaged skill: decision-commitment-register

Scenario page: "Help me track CEO commitments and our operating rhythm" (Trading houses and conglomerates; Chief of staff).

## SKILL.md

````markdown
---
name: decision-commitment-register
description: |
  Keeps the CEO register for a chief of staff. Reads the accepted register of the Group CEO's decisions and
  commitments and every minute, note, transcript, mail, Teams message, unit update and calendar entry since the last
  cutoff, proposes each change with the passage behind it (new entries, Done, Overdue, At risk, new dates), records
  conflicts without resolving them, checks limits, forums, papers and pre-reads, and drafts the weekly commitments
  brief and follow-ups to owners. Delivers an Excel register that opens on a visual summary with a change log, a Word
  brief and a one-page web summary. Use when asked to "help me track CEO commitments and our operating rhythm",
  "update the CEO register", "check the commitments against the minutes", "what did the Group CEO commit to and is
  it done", "which CEO commitments are overdue" or "prepare the weekly commitments brief". Do NOT use for the morning
  brief, a single trip or meeting dossier, a review of where the CEO's time went, or recording, approving or closing
  anything in a system.
metadata:
  category: operations
  icon: ClipboardTask
  version: "1.0.0"
---

# CEO register and weekly commitments brief

## Overview

This skill helps a chief of staff keep the CEO register: every decision the Group CEO or a forum must take and every
commitment the Group CEO made, each with an owner, a due date, a source and a status. Cowork reads every source,
reconciles and checks them against the register rules, drafts the weekly brief with sources and lists the open
questions. The user stays in charge: they choose the information and accept or reject every proposed change, owners
confirm their items, and the Group CEO decides and approves the brief. Scripts in `scripts/` do every date, rule,
count and check and build every file, so nothing is typed by hand. This may be the user's first time with Cowork, so
be welcoming, say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- Every Monday after the Friday cutoff, before the weekly sync with the Group CEO.
- Before an Executive Committee, Board Finance Committee or Board meeting, to see which decisions are due and ready.
- Minutes have been issued, or a counterparty asks what the Group CEO committed to and whether it was done.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- The Group CEO's morning brief: use ceo-daily-brief.
- A dossier for one trip or meeting: use trip-meeting-dossier.
- A monthly review of where the Group CEO's time went: use attention-review. This skill shows only a short time check.
- Recording, approving or closing anything in a system, or sending anything. This skill proposes and drafts only.

## Quick start

```
User: "Help me track CEO commitments and our operating rhythm"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/register-inputs/
3. Reads every source        register.py load, confirm the cutoffs and the brief date only if unsettled
4. Reconciles and checks     register.py analyse, confirm how the passages were read
5. Drafts with sources       read evidence.md, write narrative.json, register.py check
6. Lists open questions      questions, open items, check, build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/decision-commitment-register; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/decision-commitment-register 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name decision-commitment-register 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/register-skill/`. The references are in `$D/references/`.
2. Check that `register.py`, `register_common.py`, `register_load.py`, `register_analyse.py`,
   `register_findings.py`, `register_build.py`, `make_sample_files.py` and `cwkit.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the rules or the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   source", "Reconciles and checks", "Drafts with sources", "Lists open questions". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Trading Group, register cutoff Friday 20 November 2026. Your
     own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the CEO register, minutes, call notes, mail and Teams since the last
     cutoff, the unit updates and the CEO calendar, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/register-inputs/

- Sample files: run `python3 working/register-skill/register.py sample --out working/register-inputs`. Tell the user
  these are 13 made-up sources that stand in for what a chief of staff reads each week (the CEO office register with
  its rules, the Corporate Secretary's minutes and call notes, the weekly reporting flash, the Group CEO's calendar,
  a Teams transcript and channel, Outlook mail, last week's brief and a working copy of the register), plus a guide
  that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/register-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The four files offered on the scenario page work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads every source (task "Reads every source")

1. Run `python3 working/register-skill/register.py load --in working/register-inputs --work working/register-run`.
2. Tell the user in three to five short lines what you found: the company and scope, the last accepted cutoff, the
   new cutoff and the brief date, which file plays which part, what was set aside and why (a working copy of the
   register, the guide, a message after the cutoff), and which optional sources are missing.
3. Ask only what the files do not settle, in one AskUserQuestion call with at most three questions. The load summary
   lists them under "To confirm with the user". Offer the value it used as the first option:
   - Last accepted cutoff, then re-run load with `--last-cutoff "YYYY-MM-DD HH:MM"`.
   - New cutoff (default: the last Friday at 18:00), then `--cutoff "YYYY-MM-DD HH:MM"`.
   - Brief date (default: the Monday after the cutoff), then `--brief-date YYYY-MM-DD`.
   With the sample files, and with the four files on the scenario page, the Standards sheet settles the cutoffs, so do
   not ask. If load stops with exit code 2, the accepted register is missing: say so and ask for it. Never rebuild a
   register from mail.

## Step 4: Reconciles and checks (task "Reconciles and checks")

1. Run `python3 working/register-skill/register.py analyse --work working/register-run`.
2. Tell the user in one or two lines what the checks found, for example: "2 of 3 commitments due were closed on time.
   One decision is recorded differently in the minutes and the decision log, and I propose 16 changes for you to
   accept."
3. Read "Readings to confirm" at the end of `working/register-run/evidence.md`: every passage linked to an entry and
   how it was read. If one is clearly misread or a commitment was missed, write `readings.json` in the run folder
   (format in `references/writing-the-brief.md`) and run analyse again. The rules and their defaults are in
   `references/register-rules.md`.

## Step 5: Drafts with sources (task "Drafts with sources")

1. Read `working/register-run/evidence.md` in full.
2. Copy `narrative_template.json` to `working/register-run/narrative.json` and fill the headline, the summary, every
   finding (what, why, action), every brief line, the material changes and the drafts, following
   `references/writing-the-brief.md`. In short:
   - Every number, date and quote comes from evidence.md, never from mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on). Keep entry ids, finding titles and statuses as they are.
   - Where sources disagree, quote both and name who settles it. Never choose a winner.
   - An owner or a due date that no source states stays "Not stated". Say who sets it.
   - Items after the cutoff are listed, never used. Drafts go to owners and are never sent.
   - Personal details are withheld in evidence.md. Never write them.
3. Run `python3 working/register-skill/register.py check --work working/register-run` and fix everything it lists.

## Step 6: Lists open questions (task "Lists open questions")

1. Add to narrative.json five to seven questions the Group CEO is likely to ask, each with a suggested answer that
   cites its sources and names who can confirm it. Close or carry forward each open item of the last brief, add new
   items for the chief of staff with an owner and a date, and write the manager note and two or three next steps.
2. Run `python3 working/register-skill/register.py check --work working/register-run` and fix everything it lists.
3. Run:
   `python3 working/register-skill/register.py build --work working/register-run --out working/register-out --preparer "<user name and role>" --reviewer "<who accepts the changes, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Chief of staff"). The reviewer is
   the person who accepts register changes, usually the user, else leave it empty.
4. Publish the three files in working/register-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/register-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: what needs the Group CEO first and by when, how many changes wait
   for the user to accept, which file to open first (the register workbook opens on its Summary sheet and its Change
   log sheet has a column for each decision, the brief is for the Group CEO), and that the web page is the one to
   share with a manager. Offer one next step: go through the proposed changes one by one here in the chat, put the
   drafts in the user's Outlook drafts folder when they work on their own data (never send them), or run again once
   the pending minutes are issued.

## Output

- **CEO register, proposed (Excel).** Opens on a Summary sheet: key figures, the story, a chart of open entries by due
  date and status, the items for review with their proposed status and why each needs attention, the checks and how
  to read the workbook. Then the proposed Register, Findings, the Change log (each change with its passage and a
  column for the reviewer's decision), Conflicts, Decisions due, Meetings, Material changes, CEO time, the on-time
  record, the Evidence trail, Checks, Questions and open items, Drafts (not sent) and Sources. The accepted register
  is never changed.
- **Weekly commitments brief (Word).** Page one holds the key figures, the result in brief and the chart. Then the
  findings at a glance and the brief in the order of the register standard (decisions, commitments, conflicts,
  material changes, meetings, held drafts) with a source on every line, the changes to accept, what could not be
  used, the findings in detail, questions to expect, open items, the follow-up drafts (not sent), how the brief was
  prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, the
  steps, the items for review, how to read the files, the KPI this work supports and a note for a manager.
- **Follow-up drafts (unsent).** Notes to the owners and the Corporate Secretary, in the brief and the workbook.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post, record, approve, accept or close anything, and never change the register or a source
  file. The proposal is a new workbook. Drafts stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- The register follows evidence. Propose Done only with a quoted passage that records completion. Never fill in an
  owner or a due date that no source states: write "Not stated".
- Never resolve a conflict. Record both passages, let the proposal follow the higher-ranked source, and name who
  settles it.
- Apply the cutoff: later items are listed, never used. Never use a working copy or a draft of the register, and say
  what it would have changed.
- Never invent a number, a reason, a date or a source. Mark what is not supported and name who can confirm it.
- Privacy: no individual pay, awards or personal circumstances, and employees never appear by name or id in the
  outputs. Record the status of commitments only, never a judgement of how a person performs.
- The chief of staff accepts register changes and the Group CEO decides. The brief is a draft until the Group CEO
  approves it. Say so.
- Numbers come from the scripts. Do not copy figures from last week's brief.

## Example

**Request:** "Help me track CEO commitments and our operating rhythm" with the sample files.

**Result** (check values for the sample, never copy them into a brief): 11 sources read and 3 set aside (a working
copy of the register that would have closed CR-201 and approved CR-101, a mail sent after the cutoff, and the guide).
2 of 3 commitments due between the cutoffs were closed on time. The minutes as issued defer CR-101, the 2027 freight
contract with Fabrikam Marine, to 9 December while the decision log records it as approved, before the Group CEO's
14:00 call with Fabrikam Marine. CR-201, the pricing proposal to Northwind Traders, is overdue before Tuesday's
meeting. CR-102, the crane replacement at US$7.5 million, is above the US$5 million limit, so the Board Finance
Committee decides on 2 December. CR-205 and CR-402 are at risk, CR-104 has no committee meeting before its due date,
and a written update the Group CEO agreed with the chair of Litware Metals has no owner or date. 16 changes are
proposed, 2 of 10 owner meetings have a pre-read, and group trading revenue up 0.1% hides a 7.4% fall in freight
revenue.
````

## references/finding-sources.md

````markdown
# Finding the information for the CEO register run

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move, change or send anything. The CEO office's files are restricted: read only what the
user can already open, and ask before reading anything personal.

## What a large group uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The accepted CEO register: entry id, entry, type, forum or counterparty, owner, due date, status, source | "CEO register", "commitment register", "decision and commitment log", "CEO actions" | CEO office library in SharePoint, or a SharePoint list | Required |
| 2 | The register standard, the Group CEO's limits, the Board calendar with paper deadlines | Sheets of the register workbook, "delegation of authority", "board calendar", "committee calendar" | CEO office library, Corporate Secretary site | Strongly advised (defaults otherwise) |
| 3 | The decision log | "decision log", "decisions register" | Corporate Secretary site or the board portal export | Strongly advised |
| 4 | Minutes as issued since the last cutoff | "minutes", "Executive Committee minutes", "Board minutes" | Corporate Secretary site | Strongly advised |
| 5 | Meeting and call notes, transcripts | "notes of the call", "meeting notes", Teams meeting transcripts | Chief of staff's OneNote or OneDrive, Teams meetings | Advised |
| 6 | Mail to and from the CEO office about entries | Replies from owners, counterparties and the Corporate Secretary | Outlook | Advised |
| 7 | CEO office channel | Messages about papers, decisions and commitments | Teams | Advised |
| 8 | Business unit weekly updates and owners' own updates | "weekly flash", "BU update", "KPI pack" | Group Finance or strategy site | Optional |
| 9 | The Group CEO's calendar for the next two to three weeks, with pre-read status, and the time targets | Calendar export, "attention targets" | Outlook calendar, CEO office library | Optional |
| 10 | The last accepted brief, with its open items and on-time record | "CEO commitments brief", "weekly brief" | CEO office library | Optional |

## How to search

1. Fix the window first: from the last accepted cutoff to the new cutoff (Friday 18:00 by default). Ask the user only
   if the register does not say.
2. Files: use the Microsoft 365 search tool with the words above and the period, for example "CEO register",
   "decision log", "Executive Committee minutes November 2026", "board calendar", "weekly flash week 47". Prefer the
   accepted register. Name any working copy or draft you find and leave it out.
3. Mail: messages in the window that mention an entry id, a counterparty or a forum on the register, and replies from
   owners. Read each in full. Leave out HR, medical and personal messages.
4. Teams: the CEO office or Executive Committee channel for the same window. Keep only messages about entries,
   decisions, papers and meetings.
5. Calendar: the Group CEO's meetings from the brief date to two or three weeks ahead, with who they are with and
   whether a pre-read went out.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask them
   to confirm. Drop anything they remove.

## Saving what you found so the scripts can read it

Save everything in working/register-inputs/ and keep the original file names.

- Files: download them as they are (.xlsx, .docx, .pdf).
- Mail: one .eml file per message, written with Python's email library, with From, To, Cc, Date and Subject as in the
  message and the body as written. Name it `Mail_<yyyy-mm-dd>_<subject>.eml`.
- Teams: one text file `CEO_office_Teams_channel.txt`, one line per message:
  `[Wed 18 Nov 2026 11:20] Lee Gu (Head of Energy and Shipping): <the message, as written>`
- Calendar: an .xlsx with the columns Date, Start, End, Event, Type, With and Pre-read.

Copy text exactly as written. Do not summarise or correct it, because the change log quotes it.

## If something is missing

| Missing | What to do |
|---|---|
| The accepted register | Stop. The register is never rebuilt from mail. Ask for it. |
| Cutoffs | Use the defaults and ask once, in the question card. |
| Standards | Use references/register-rules.md and say so in the checks. |
| Minutes, mail, Teams | Carry on and list the gap. A gap never means nothing happened. |
| Calendar or Board calendar | Carry on without the meeting, paper and time checks, and say so. |

## Drafts in Outlook

When the user works on their own data and asks for it, the follow-up drafts can be created in their Outlook drafts
folder with the mail tool, one per draft, unsent. Never send them, and say that they are drafts.
````

## references/register-rules.md

````markdown
# Register rules the scripts apply

The register's own Standards sheet always wins. These defaults apply only to rules it does not state, and the brief
says so in its checks.

## Settings

| Setting | Where it comes from | Default |
|---|---|---|
| Last accepted cutoff | Standards "Last accepted run cutoff", else the register's About sheet ("Accepted at the cutoff of ...") | The latest source date in the register, then asked |
| New cutoff | Standards "New run cutoff" | The last Friday at 18:00, then asked |
| Brief date | The user, or the guide to the sample files | The Monday after the cutoff |
| Scope | The user | Decisions and commitments of the Group CEO |
| Reviewer | The user | The chief of staff accepts each change |

## Source order (rank)

1. Minutes as issued. Draft minutes rank with notes.
2. The decision log.
3. Meeting notes and transcripts.
4. Mail, Teams, business unit updates and owners' own updates.

The last accepted brief is read for its on-time record and open items only. The guide to the sample files and any
working copy of the register are set aside. Evidence dated after the new cutoff is listed and never used. Evidence
dated before the last accepted cutoff is already in the accepted register.

## Status rules

- Status words. Decisions: Pending, Approved, Deferred. Commitments: Open, On track, At risk, Overdue, Done.
- Done: only where a source records completion. The passage is quoted, and the completion date is the earliest date it
  gives. A commitment is on time when it is done on or before its due date.
- Overdue: the due date is before the cutoff and no source records completion. Vague updates ("nearly there", "will
  go shortly") and an owner's own "On track" are not evidence.
- At risk: due within 7 days of the cutoff and no update for 14 days. An update is a progress note, a vague note or a
  completion about the entry. A request or a new date is not an update.
- New date: a later passage in which someone at the company commits to a different date for the same entry. A
  counterparty's request or a counterparty's own date never moves a company due date.
- Decisions: minutes as issued set Approved or Deferred (with the new date). The decision log sets them when no
  minutes are issued, flagged "to confirm" when its source says the minutes are not yet issued or are a draft.
- Conflicts: where the minutes and the decision log disagree, both passages are recorded and not resolved. The
  proposal follows the higher-ranked source and the conflict stays open for the Corporate Secretary and the Group CEO.
- Due date: when no source states one, it is "Not stated". The same applies to an owner. A commitment the Group CEO
  made with no named owner has the owner "Not stated" and "made by the Group CEO".

## New entries

- Decisions: decision log rows dated after the last accepted cutoff that match no register entry.
- Commitments: action tables in minutes, and sentences such as "X will send ... by ..." or "X agreed to send ..." in
  minutes, notes, transcripts, mail and Teams. A sentence by a counterparty ("the chair will send ...") is something
  owed to the company: it is listed with the meetings, not added to the register.
- A candidate that matches an existing entry (same kind of action, same owner, shared distinctive words) corroborates
  that entry instead.
- New ids continue the register's numbering: the next free decision number (CR-1xx) and commitment number (CR-2xx).

## Limits, forums, papers and meetings

- Delegations: an amount in the entry or a linked passage (US$, USD, million, m) is compared with the Group CEO's limit
  for the decision type (capital expenditure, freight and charter contracts, financing and guarantees, disputes and
  settlements). Above the limit, the forum becomes the body named in the table, and the original forum only
  recommends.
- Forums: each open decision needs a meeting of its forum on or before its due date, from the Board calendar or the
  CEO calendar. Papers are final when the status says received, ready, final or submitted.
- Meetings: from the brief date, every meeting of the Group CEO with the owner or the counterparty of an open entry
  needs a pre-read that lists each open entry (Standards "Pre-reads"). The chief of staff's own syncs are left out.
  Commitments to a counterparty that fall due after the meeting with it, or have no date, are flagged.

## Measures and time

- Material change: a measure that moves 5% or more against the prior week, recomputed from the actual and prior
  figures. Revenue lines in the same unit are also added up: when the total moves less than 5% while a line moves 5%
  or more, the total hides it.
- CEO time: calendar hours by category against the targets. Travel and internal one-to-ones are left out. Categories
  follow these words: Governance (committee, Board, Board Chair), People (interview, hiring, retention, town hall),
  Strategic priorities (strategy, portfolio, offsite), Customers and partners (customer, partner, bank, call with,
  meeting with, dinner, lunch), Operations (review, risk, site, visit, safety). A full attention review is separate
  work.

## Ranking

Findings are ranked by severity (High: conflicts, overdue commitments, decisions above a limit. Medium: at risk,
missing owner or date, no forum meeting in time. Low: decisions resting on unissued minutes), then by the date by
which someone must act. Set-aside files, totals that hide a change, closures and the privacy check follow. At most
twelve findings are kept.
````

## references/writing-the-brief.md

````markdown
# Writing narrative.json for the CEO register run

Cowork writes only the words. The scripts have already applied the register standard, proposed every change, ranked
the findings and computed every number and date. Read `evidence.md` in full, copy `narrative_template.json` to
`narrative.json` and fill every empty text. Then run `register.py check` and fix everything it lists.

## Who reads what

- The Group CEO reads the brief on Monday morning: the headline, the summary, the decisions, the commitments, the
  conflicts and the meetings. Write for someone with five minutes before the weekly sync.
- The chief of staff reads the findings and the change log, and accepts or rejects each proposed change.
- Owners read only the drafts addressed to them.

## Rules for every text

- Formal British English, full sentences, no contractions, no semicolons, no Markdown or HTML.
- Every fact cites its source in square brackets, for example [S2] or [S1, S8]. Drafts carry no citations.
- Copy numbers, dates and quotes from `evidence.md`. Never compute, round differently or estimate.
- Dates in prose read "Monday 23 November 2026". In short lines "23 November" is enough.
- Money reads "US$7.5 million". Keep amounts as the sources state them.
- Keep entry ids (CR-101), finding titles and statuses exactly as given.
- Where two sources disagree, quote both and name who settles it. Never choose a winner, and never write that a
  decision was taken unless the minutes as issued say so.
- Where no source gives an owner or a due date, write "Not stated" and say who sets it. Never supply one.
- Personal details were withheld before the analysis. Never write employee ids, individual awards, pay or personal
  circumstances, not even in a draft. A plan's total cost is fine.
- Never write that anything was sent, approved, accepted or recorded by Cowork. Drafts are drafts.
- Avoid the words "promise" and "guarantee". Write "commitment", "agreed" or "undertook".
- No time saved expressed as money.

## Field by field

- `headline`: one sentence, at most 240 characters. What needs the Group CEO first and by when.
- `summary`: two to four sentences, under 100 words in all, each with a citation. The on-time record, what is due or
  overdue, the conflict, and the number of changes waiting for the chief of staff.
- `findings[]`: for each finding keep `id`, `title` and `status`.
  - `what`: one to three sentences with the facts, numbers, dates and citations.
  - `why`: one or two sentences on why it matters to the Group CEO this week (a meeting, a counterparty, a forum, the
    on-time record).
  - `action`: at most 25 words: what to do, who does it and by when.
- `brief_lines[]`: one position per line, at most 20 words: what is needed and by when. These fill the "What is
  needed" column of the brief.
- `material_changes[]`: three to five bullets, each at most 180 characters with a citation. Lead with what the totals
  hide.
- `drafts[]`: one note per draft in the template, to the person named. A subject of at most 80 characters, a
  `purpose` of one short line, and a `body` of at most 150 words: greeting with the first name, the facts with their
  dates, one clear ask with a date, thanks, and the chief of staff's first name. Ask, do not instruct the Corporate
  Secretary or a head of business unit, and do not state a decision the minutes do not record.
- `questions[]`: five to seven questions the Group CEO is likely to ask, each with a suggested answer that cites its
  sources and names who can confirm it.
- `open_items[]`: keep each item from the last brief, set its status to "Closed" or "Carried forward" as proposed in
  `evidence.md` (change it only with a reason), and write a one-sentence `note`. Use the "new" row for one new item
  for the chief of staff (item, owner, due date as YYYY-MM-DD, status Open). Add more rows with `"n": "new"` if needed.
- `manager_note`: four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in
  the Microsoft 365 tenant and nothing was sent, and a plain request for enough Cowork capacity to run it every week.
- `next_steps[]`: two or three steps to run this regularly. The last one usually asks the Copilot administrator for
  capacity.

## When a passage was read wrongly

`evidence.md` ends with "Readings to confirm": every passage linked to an entry and how the scripts read it
(completion, not_done, deferral, approval, new_date, progress, vague, request, schedule or mention). If one is wrong,
write `readings.json` in the run folder and run `register.py analyse` again before writing the narrative:

```json
{"readings": [{"pid": "P27", "kind": "new_date", "date": "2026-11-27"}],
 "unlink": [{"pid": "P46", "entry": "CR-101"}],
 "link": [{"pid": "P46", "entry": "CR-102"}],
 "reject_new": ["CR-212"],
 "add_new": [{"source": "S2", "quote": "exact words from the source", "entry": "Send ...", "type": "Commitment",
              "owner": "Not stated", "due": "Not stated", "forum": "Litware Metals"}]}
```

Use it rarely and only for a clear misreading. `check` confirms that every added quote appears in its source.

## Example lines (sample run, for tone only)

- Headline: "Before the 14:00 call with Fabrikam Marine today, the freight contract record needs settling: the minutes
  defer it to 9 December, while the decision log records it as approved."
- Finding action: "Christie Cline confirms which record stands before 14:00 today. The Group CEO says nothing on
  signing until then."
- Brief line: "Ask Diego Siciliani for the proposal before Tuesday's 14:00 meeting with Northwind Traders."
````

## Its scripts (8): scripts/cwkit.py, scripts/make_sample_files.py, scripts/register.py, scripts/register_analyse.py, scripts/register_build.py, scripts/register_common.py, scripts/register_findings.py, scripts/register_load.py

## What a good run on its sample files finds

1. CR-101: the minutes as issued defer the 2027 freight contract with Fabrikam Marine to 9 December, while the decision log records it as approved from a chair's note. Energy and Shipping told Fabrikam Marine it went through, Fabrikam holds two vessels until 27 November, and the Group CEO calls Fabrikam at 14:00 on Monday 23 November (Conflict)
2. CR-201: the revised pricing proposal to Northwind Traders was due on 12 November and is not sent. Northwind chased it on 18 November, the owner still reports "On track" and "nearly there", and the Group CEO meets Northwind on 24 November with no pre-read (Overdue)
3. CR-102: the Port Alpha crane replacement (US$7.5 million) is above the Group CEO's US$5 million capital limit, so the Board Finance Committee decides on 2 December. The Executive Committee on 25 November can only recommend, and the paper due on 26 November is in draft (Needs decision)
4. CR-205: the signed offtake side letter to Litware Metals is due on 25 November with no update since 3 November (At risk)
5. CR-402: on the Board Chair call of 20 November the offsite agenda was brought forward to 27 November, with no update since 5 November (the chief of staff's own commitment) (At risk)
6. CR-211: the Group CEO agreed on 17 November to send the Litware Metals chair a written update, with no owner and no date. It is in neither the register nor the decision log, the dinner with the chair is on 3 December and the legal view is due on 4 December (Needs decision)
7. CR-104: the auditor for the Metals joint venture is due on 8 December, but the Audit and Risk Committee next meets on 15 December (At risk)
8. CR-107: the sale of the Port Beta cold store to Coho Winery is logged as approved on minutes of 11 November that are issued only on 24 November (Gap)
9. A working copy of the register saved on 19 November, never accepted, closes CR-201 and approves CR-101 without support, so it is set aside (Set aside)
10. Group trading revenue rose 0.1%, which hides a 7.4% fall in freight revenue (and a 6.3% fall in copper shipped) while the Port Alpha berth was closed (Watch)
11. CR-202 (covenant certificate filed 13 November) and CR-203 (service levels sent 10 November) were closed on time, each with its passage (Done)
12. Individual retention awards by employee id and an employee's resignation, in the Group CHRO's mail and the Teams channel, stay out of every output (Pass)

## What it gives back

- Weekly commitments brief: The result on the first page, then decisions, commitments, conflicts, material changes and meetings with a source on every line, the questions to expect and an approval block. Document.
- Decisions due and owners: The proposed register: opens on a one-page summary, then every entry with its owner, date and proposed status, the decisions due with their forum and paper, and a change log to accept or reject. Workbook.
- Follow-up drafts (unsent): Notes to owners and the Corporate Secretary, in the brief and the workbook. Nothing is sent. Email drafts.
- What Cowork did: A one-page summary of the run and the KPI it supports, to share with a manager. Web page.
