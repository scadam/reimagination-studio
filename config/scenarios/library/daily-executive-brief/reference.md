# Packaged skill: daily-executive-brief

Scenario page: "Help me turn today's exceptions into a decision brief" (Engineering, construction and real estate; Business unit leader and chief of staff).

## SKILL.md

````markdown
---
name: daily-executive-brief
description: |
  Turns this morning's exceptions into a decision brief for a chief executive or business unit leader. Reads the
  project, commercial and cash reports, the decision log with its thresholds, yesterday's snapshot and the approved
  recipients, overnight mail, Teams and the leader's calendar, checks how fresh each report is, compares every
  exception with yesterday, ranks today's decisions by the cost of a day of delay and tests what mail says against
  the records. Delivers a Word daily brief with the decisions needed, an Excel action tracker that opens on a visual
  summary, a one-page web summary and follow-up drafts that are never sent. Use when asked to "help me turn today's
  exceptions into a decision brief", "prepare my daily brief for the CEO", "what needs a decision today and which
  cash is blocked", "show what changed since yesterday against our thresholds" or "which executive actions are
  overdue and who owns them". Do NOT use for a weekly executive pack, board papers or minutes, or for recording
  decisions, approving payments or sending anything.
metadata:
  category: operations
  icon: DocumentBulletList
  version: "1.0.0"
---

# Daily exception-to-decision brief

## Overview

This skill helps a chief of staff or business unit leader turn the overnight reports into a short brief for the
chief executive before the first meeting: what needs a decision today and by when, which cash waits on someone,
what crossed an approved threshold since yesterday, which actions are late and what could not be relied on. Cowork
reads every source, reconciles and checks them, drafts with sources and lists the open questions. The user stays in
charge: they choose the information, owners confirm their items, the chief of staff releases the brief, its
recipients and any register events, and the chief executive decides. Scripts in `scripts/` do every date, count,
comparison and ranking and build every file, so no figure is typed by hand. This may be the user's first time with
Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- Every morning before the executive stand-up, once the overnight extracts are in.
- The user wants to know what needs the chief executive today, which cash is blocked and who owns each action.
- A report, the decision log and a message may disagree, and the brief must say so with sources.
- Someone wants to try the scenario with the Contoso Build Group sample files.

## When NOT to use

- A weekly executive pack, board or committee papers, or the minutes of a meeting.
- Recording decisions or events in a register, approving payments, or sending the brief or any message. This skill
  drafts only.
- A general summary of the inbox or the calendar.

## Quick start

```
User: "Help me turn today's exceptions into a decision brief"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/brief-inputs/
3. Reads every source        brief.py load, confirm the brief time, reader and release approver if unsettled
4. Reconciles and checks     brief.py analyse
5. Drafts with sources       read evidence.md, write narrative.json, brief.py check
6. Lists open questions      add the questions and drafts, brief.py check, brief.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/daily-executive-brief; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/daily-executive-brief 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name daily-executive-brief 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/brief-skill/`. The references are in `$D/references/`.
2. Check that `brief.py`, `brief_load.py`, `brief_analyse.py`, `brief_write.py`, `brief_build.py`,
   `make_sample_files.py` and `cwkit.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the checks.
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
   - "Use the sample files": made-up data for Contoso Build Group, the brief of 19 November 2026. Your own files are
     not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for today's project, commercial and cash reports, the decision log, overnight
     mail and Teams, and the chief executive's calendar, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/brief-inputs/

- Sample files: run `python3 working/brief-skill/brief.py sample --out working/brief-inputs`. Tell the user these
  are 12 made-up sources that stand in for what a chief of staff reads each morning (the project controls and
  commercial export, the finance cash export, the executive office decision log, four Outlook messages, the Teams
  channel, the chief executive's calendar, yesterday's brief, the brief standard and yesterday's superseded project
  report), plus a guide whose "If Cowork asks" table answers anything you would otherwise ask.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/brief-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three workbooks offered on the scenario page work on their own: mail, Teams and the
  calendar are then listed as missing and the brief says what it could not test.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it. Read only the times of private calendar entries.

## Step 3: Reads every source (task "Reads every source")

1. Run `python3 working/brief-skill/brief.py load --in working/brief-inputs --work working/brief-run`.
2. Tell the user in three to five short lines what you found: the company and the brief time, which file plays
   which part, what was set aside and why (an older extract, a guide), what was withheld at read time (private
   calendar entries, health details) and which optional sources are missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions. The load
   summary lists them under "To confirm with the user". Offer the value it used as the first option:
   - Brief date and time (default: the day after yesterday's snapshot, at the same time), then re-run load with
     `--brief-time "YYYY-MM-DD HH:MM"`.
   - Reader (default: the chief executive officer), then `--reader "<role>"`.
   - Release approver (default: the release approver on the Distribution sheet, else the chief of staff), then
     `--approver "<role>"`.
   With the sample files the guide settles all three, so do not ask. If load stops with exit code 2, the decision
   log is missing: say so and ask for it.

## Step 4: Reconciles and checks (task "Reconciles and checks")

1. Run `python3 working/brief-skill/brief.py analyse --work working/brief-run`.
2. Tell the user in one or two lines what the checks found, for example: "Two decisions need the chief executive
   at the 11:30 decision slot today, one decision in the log is already signed, and the cash report is 28 hours
   old." The rules and their defaults are in `references/brief-rules.md`.

## Step 5: Drafts with sources (task "Drafts with sources")

1. Read `working/brief-run/evidence.md` in full.
2. Copy `narrative_template.json` to `working/brief-run/narrative.json` and fill the headline, the summary, one
   line per decision, the section texts and every finding (what, why, action), following
   `references/writing-the-brief.md`. In short:
   - Every number comes from evidence.md, never from mental arithmetic. Write money as US$1.15M or US$220K.
   - Lead with what the reader must decide, by when, and what a day of delay costs.
   - Every fact cites its sources ([S1], [S3, S7]). Keep ids, statuses and owners as they are.
   - Where sources disagree, say what each one says and who can settle it. A stale report is the latest one, so
     say its figures are as at its extraction.
   - Never write a private calendar entry, an HR matter or any health detail. A safety incident shows site, time,
     status and next step only.
3. Run `python3 working/brief-skill/brief.py check --work working/brief-run` and fix everything it lists that
   concerns these fields.

## Step 6: Lists open questions (task "Lists open questions")

1. Add to narrative.json five to seven questions the chief executive is likely to ask, each with the answer the
   files support and who can confirm it, then the release note, the delivery draft and one follow-up draft to each
   owner named in the template, the manager note and two or three next steps. The delivery draft goes only to the
   recipients on the Distribution sheet. Keep the `to` of every draft.
2. Run `python3 working/brief-skill/brief.py check --work working/brief-run` and fix everything it lists.
3. Run:
   `python3 working/brief-skill/brief.py build --work working/brief-run --out working/brief-out --preparer "<user name and role>" --reviewer "<release approver name, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Chief of staff"). The reviewer
   is the release approver named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/brief-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/brief-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the decisions the chief executive must
   take first and by when, which file to open first (the daily brief is the one to release, the action tracker opens
   on its Summary sheet), and that the web page is the one to share with a manager. Offer one next step: go through
   the questions here in the chat, put the drafts in the user's Outlook drafts folder when they work on their own
   data (never send them), or re-run after a late extract.

## Output

- **Daily brief with decisions needed (Word).** Page one holds the key figures, the result in brief and the
  milestone chart, so the chief executive can read the morning on one page. Then the findings at a glance, the
  decisions ranked with why each matters today, the cash waiting on someone, the exceptions since yesterday with the
  cost chart and any safety incident, the late actions, the register events proposed for release, what could not be
  used, the release block, the findings in detail, the questions to expect, the drafts (not sent), how the brief was
  prepared, sources and an approval block.
- **Action tracker (Excel).** Opens on a Summary sheet: key figures, the story, the chart of milestone slip
  yesterday and today against the rule, the items for review with their status, the checks and how to read the
  workbook. Then the Action tracker (decisions, cash blockers, actions and proposed events, each with owner and due
  date), Findings, Decisions, Exceptions, Cash blockers, Proposed events, Projects, Report freshness, Mail and Teams,
  Checks, Questions and open items, Drafts (not sent) and Sources.
- **Follow-up drafts (unsent).** The delivery email to the approved recipients and one follow-up to each owner, in
  the document and on the Drafts (not sent) sheet.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, the
  steps, the items for review, how to read the files, the KPI this work supports and a note for a manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post, submit, approve, record or close anything, and never change a source file, the
  decision log or the action register. Drafts stay drafts, and proposed events wait for the release approver.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Use the newest extract of each report. Say which file was set aside and what it would have changed. Never
  present a stale report's figures as today's.
- Never invent a number, a reason, a date, an owner or a source. Mark what is not supported and name who can
  confirm it.
- Privacy: private calendar entries keep only their times, HR matters and health details are withheld at read
  time, operatives and employees appear by ID only, and the brief goes only to the approved recipients.
- The brief is a draft until the chief of staff releases it, and the decisions in it are the chief executive's.
  Say so.
- Numbers come from the scripts. Do not copy figures from yesterday's brief.

## Example

**Request:** "Help me turn today's exceptions into a decision brief" with the sample files.

**Result** (check values for the sample, never copy them into a brief): two decisions need the chief executive at
the 11:30 decision slot on Thursday 19 November 2026, because both fall due on Friday while she is at the board.
D-503, a US$220K second shift that costs US$36K for every day of delay, would bring the Marina Quarter topping out
back from 8 to 1 December after it slipped overnight from 2 to 7 business days late. D-502 releases US$1.15M of
Westbank retention, which waits on a defects list (A-302) that is 6 days late and must be signed at Friday's walk
to be paid on 27 November rather than 11 December. D-501 is a conflict: the log still asks for a signature on
interim application 14, which the commercial report and the finance director show as signed on 18 November. The
cash report is 28 hours old. Four of six open actions are late, A-306 has no owner, event ID E-0908 is used twice,
and three events (E-0909 to E-0911) wait for release. The group cost forecast is 3.7% over plan, inside the 5% rule,
while Marina Quarter Tower (6.9%) and Meadow Park School (6.6%) are over it. 14 findings, 14 checks (5 fail).
````

## references/brief-rules.md

````markdown
# Rules the scripts apply

These are the rules `brief_analyse.py` follows. The approved Thresholds sheet and the daily brief standard in the
user's files always win. The defaults below are used only when a file does not say, and the brief then says so.

## Sources and freshness

- The newest extract of each report is used. Older extracts of the same report are set aside and listed, with what
  they would have changed.
- A report extracted more than 24 hours before the brief is stale (default rule R5). Its figures are shown as at
  its extraction and are never presented as today's.
- Brief time: the user's answer, else the guide to the sample files, else the day after yesterday's snapshot at the
  same time, else the newest extraction. Anything not settled by the files is asked once.

## Exceptions (default rules, executive committee type)

| Rule | Exception | Default threshold |
|---|---|---|
| R1 | Cost forecast over plan | More than 5 percent |
| R2 | Milestone slip against baseline | More than 5 business days (Monday to Friday) |
| R3 | Collections behind plan | More than 1,000 (USD k) |
| R4 | Action past its deadline | Any open action after its deadline |
| R5 | Stale report | Extracted more than 24 hours before the brief |

Each exception is compared with yesterday's snapshot: New (over the rule today only), Worse, Continuing or Better
(over the rule on both days), Cleared (over the rule yesterday only). The group total is computed too, so that a
total inside the rule cannot hide a project over it.

## Decisions

- A decision goes to the reader when "Who may approve" names the reader, including "above N" when the amount is
  above N. Otherwise it stays with its owner.
- A decision is for today when it falls due by the next working day. When the reader is away on the due day, it
  goes to the last decision slot before it in the reader's calendar.
- Ranking: decisions for today first, then by cost of delay per day, then by amount.
- A decision that a newer source shows as already done (signed, approved, agreed) is a Conflict: it comes off the
  list once its owner confirms and closes it in the log.
- A decision that depends on an overdue action is At risk.

## Cash

- An item waiting on someone is Blocked when an overdue internal action holds it, At risk when it waits on an
  internal step, Overdue when the client is late, Pending when it waits on the client within terms, and Resolved
  when a newer source shows it done.
- A client's word that it will pay is Unsupported until a remittance advice or a receipt shows it.
- Client payment runs named in mail set the date an internal action must meet.

## Action register (append only)

- Events are folded per action: the latest event sets the status, the latest named owner and deadline count.
- Every event ID must be unique. A duplicate is corrected by a new event with a new ID, never by editing the old
  one. Proposed events start at the next free ID.
- Every open action needs one named owner. An offer in mail or Teams becomes a proposed owner event, never an
  assumed owner.
- Proposed events wait for the release approver. Cowork never records them.

## Statements in mail and Teams

- A statement that something was done is tested against the newest record. A claimed delay is tested against the
  milestone slip. A statement without a record is Unsupported and names who can supply the record.

## Privacy and release

- Private calendar entries keep only their time (to judge availability). Subjects, places and attendees are
  withheld at read time. HR matters and health details are withheld from every message.
- Safety incidents show site, time, status and next step only. Operatives and employees appear by ID only.
- The brief goes only to the recipients on the Distribution sheet. The chief of staff releases the brief, its
  recipients and the action events. Nothing is sent by Cowork.
````

## references/finding-sources.md

````markdown
# Finding the sources in Microsoft 365

Use this when the user chooses "Search my Microsoft 365". Search with the user's permissions only, show what you
found and ask the user to confirm before you use anything. Never open or copy more than the user confirms.

## What to look for, in this order

| Source | Where it usually is | How to find it | Needed |
|---|---|---|---|
| Project and commercial reports (milestones and cost against plan, commercial positions, with extraction times) | Project controls or commercial system exports saved to SharePoint or OneDrive | Search files modified since yesterday for "project report", "commercial report", "milestones", "cost forecast" | Required |
| Cash and collections report (collections against plan, payment applications, invoices, retention) | Finance system export on SharePoint, or mailed overnight by finance | Search files and mail since yesterday for "collections", "cash report", "receivables", "retention" | Required |
| Decision log, action register, thresholds, yesterday's snapshot, distribution list | Executive office SharePoint site or a workbook the chief of staff keeps | Search for "decision log", "action register", "thresholds" | Required |
| Overnight mail about decisions, cash, delays and incidents | Outlook | Mail received since the last brief that names a decision or action ID, a project, "decision needed", "signed", "defects", "remittance" | Advised |
| Executive office Teams channel | Teams | Messages since the last brief in the executive office channel | Advised |
| The reader's calendar for today and tomorrow | Outlook calendar | The reader's free and busy times and decision slots. Read only the times of private entries | Advised |
| Yesterday's brief as released | Brief archive on SharePoint or the sent mail of the chief of staff | Search for "daily brief" from yesterday | Advised |
| The daily brief standard | Executive office procedures library | Search for "daily brief standard" or "brief procedure" | Advised |

## How to present what you found

1. List each file or message with its name, location, date and what it would stand for, in one short table.
2. Point out duplicates and older extracts of the same report. The newest extract is used and the others are set
   aside.
3. Ask the user to confirm the list in one question. Download only what they confirm into
   `working/brief-inputs/`. Save mail as .eml files and the calendar as an export with start, end, subject, show as
   and sensitivity.
4. If a required source is missing, say which and ask for it. Do not build a brief without the decision log.

## Do not

- Do not read private calendar entries beyond their times, HR folders or health records.
- Do not search other people's mailboxes or sites the user cannot open.
- Do not move, copy to other places, share or send anything.
````

## references/writing-the-brief.md

````markdown
# Writing the daily brief (narrative.json)

The scripts have done every count, date, comparison and ranking. You write only the words, into
`narrative.json`, copied from `narrative_template.json`. The reader is a chief executive who has a few minutes
before the first meeting: lead with what they must decide, by when, and what a day of delay costs.

## Rules for every text

- Formal British English, full sentences, no contractions, no semicolons, no Markdown and no HTML.
- Every number comes from `evidence.md` or `analysis.json`. Never compute a new figure in your head. The check
  rejects numbers it cannot find.
- Money: the sources are in US dollars, thousands. Write US$1.15M for 1,150 and US$220K for 220. Write
  percentages as 6.9%. Write dates as "Friday 20 November" in prose.
- Cite every fact with its source ids in square brackets: [S3] or [S1, S6]. Keep ids (D-503, A-302, PC-14,
  E-0909) exactly as they are.
- Where sources disagree, say what each one says and who can settle it. Never pick a winner the evidence does not
  support.
- A stale report is still the latest one. Say its figures are as at its extraction, never present them as today's.
- Never write that anything was sent, released, approved, posted or recorded. You draft. The chief of staff
  releases, the chief executive decides, owners act.
- Privacy: never write a private calendar entry, an HR matter or any health or medical detail, even where a message
  in the folder holds it. A safety incident is written with its site, time, status and next step only. Name
  operatives by ID only. Say "away" for an absence and never give a reason.
- Plain words. No slogans and no phrases such as "it is not X, it is Y". Use "rather than".

## The fields

| Field | What to write | Length |
|---|---|---|
| `headline` | The one thing the reader must do today, with the decision id, the time and the cost of delay. No citations here (the summary carries them). | One sentence, under 300 characters |
| `summary` | The story of the morning: the decisions for today (name each by id), the cash blocker, what changed since yesterday, what could not be relied on. | Two to four sentences, under 110 words |
| `decision_lines` | For each decision id: why it matters today, in the reader's terms (what a day of delay costs, who waits, what happens if it slips past the slot). For a decision already done elsewhere, say so and that it should come off the list. For a later decision, what must be in place first. | One sentence, about 20 words |
| `sections.decisions` | Introduce the ranked decisions: how many, by when, why that order. | One or two sentences |
| `sections.cash` | The cash waiting on an internal action, who owns it, the client's payment date it must meet. | One or two sentences |
| `sections.exceptions` | What is new, worse or cleared against yesterday's snapshot and which figures come from a stale report. | Two or three sentences |
| `sections.actions` | The late actions, the oldest first, and the one without an owner. | One or two sentences |
| `sections.events` | The register events proposed for release and why each is needed. | One or two sentences |
| `sections.not_used` | The stale report, the set-aside files and any missing source, and what each means for the brief. | One or two sentences |
| `findings.Fn` | `what` (the facts, with numbers and citations), `why` (why it matters to the reader today), `action` (who does what by when). Keep the finding's status as the analysis set it. | what 25 to 70 words, why and action under 45 words each |
| `questions` | Five to seven questions the chief executive is likely to ask, each with the answer the files support (cited) and `who` can confirm it. | Answer under 70 words |
| `release_note` | For the chief of staff: what to check before releasing the brief, the recipients and the events. | Two or three sentences |
| `drafts` | The delivery email to the approved recipients and one follow-up to each owner named in the template. Keep the `to` of every draft. The delivery goes only to the addresses on the Distribution sheet. Sign as the user. Line breaks are allowed in bodies. | Subject under 90 characters, body 60 to 180 words |
| `manager_note` | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. | Under 130 words |
| `next_steps` | Two or three steps to run the brief every morning. The last one usually asks the Copilot administrator for capacity. | One sentence each |

## Examples of the register

Headline: "Decide D-503 at the 11:30 decision slot today: the Marina Quarter second shift costs US$220K and every day
of delay costs US$36K."

Decision line: "The crane supplier needs the instruction by 12:00 on Friday, when you are at the board, and each day of
delay costs US$36K [S7, S9]."

Finding what: "D-501 is still open in the decision log [S3], but the commercial report shows interim application 14
as signed on 18 November [S1] and the finance director confirms it went to the client [S6]."

Follow-up draft body (to an owner): "Hello Lynne,\n\nThe Westbank retention of US$1.15M is waiting on the defects
list (A-302), which was due on 13 November [S3]. ...\n\nKind regards,\nKevin"

## Before you run check

Read your texts once as the chief executive would: is the first decision clear, is every number sourced, is
anything private or promised? Then run `brief.py check` and fix every line it prints.
````

## Its scripts (7): scripts/brief.py, scripts/brief_analyse.py, scripts/brief_build.py, scripts/brief_load.py, scripts/brief_write.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. D-503, a US$220K second shift for Marina Quarter Tower (the chief executive approves above US$200K), costs US$36K for every day of delay. The topping out slipped overnight from 2 to 7 business days late, a new exception against the 5-day rule, and the crane supplier needs the instruction by 12:00 on Friday while the chief executive is at the board, so it goes to the 11:30 decision slot today (Needs decision)
2. D-501 still asks the chief executive to sign interim application 14 (US$3.1M) and the stale cash report says "Awaiting signature", but the commercial report of 19 November shows it signed on 18 November and the finance director's mail confirms it went to the client (Conflict)
3. The Westbank retention of US$1.15M (RET-07) waits on the defects list, whose action A-302 is 6 days late. The client walks the shell on Friday and pays in its run of 27 November, otherwise 11 December, and D-502 needs the chief executive today because she is away on Friday (At risk)
4. The cash and collections report was extracted 28 hours before the brief, so every cash line is as at 17 November, and the overnight extract failed (Stale)
5. Four of six open actions are past the deadline: A-302 (6 days), A-301 (3 days), A-306 (2 days) and A-303 (1 day) (Overdue)
6. A-306, the Marina Quarter risk register update, has no owner. Morgan D. offered in Teams to take it from Monday, so an owner event (E-0909) is proposed rather than assumed (Gap)
7. The append-only register uses event ID E-0908 twice (A-305 closed and A-307 raised). A correcting event (E-0910) is proposed, and old events are never edited (Conflict)
8. The group cost forecast is 3.7% over plan, inside the 5% rule, but Marina Quarter Tower (6.9%) and Meadow Park School (6.6%) are over it (At risk)
9. Two exceptions cleared since yesterday: Central Station cost (4.5%, from 6.7%) and Riverside collections (850 behind plan, from 1,020, in the stale cash report) (Resolved)
10. The Meadow Park roof delay notice (D-505, US$380K) claims 15 days lost, but the roof milestone is forecast on its baseline date and no record is attached. A new action (E-0911) asks for the record (Unsupported)
11. Yesterday's project report (v211) is in the folder and is set aside: it still shows the Marina Quarter topping out on 1 December (Set aside)
12. Privacy guard: two private calendar entries (a private appointment and an HR hearing) keep only their times, and the health details in two Teams messages are withheld at read time and appear in no output (Pass)
13. A reportable safety incident at Northgate Logistics Hub is shown with its site, time, status and next step only (Open)
14. Invoice 2208 (US$850K) is 21 days overdue, and the client's telephone commitment to pay this week has no remittance behind it (Unsupported)

## What it gives back

- Daily brief with decisions needed: Today's decisions ranked by the cost of delay, the cash blockers, the exceptions since yesterday and the late actions, with a source on every line and a release block. Document.
- Action tracker: Opens on a one-page summary with the milestone chart and every decision, cash blocker and action with its owner and due date. Workbook.
- Follow-up drafts (unsent): The delivery email to the approved recipients and one follow-up to each owner, never sent. Email.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
