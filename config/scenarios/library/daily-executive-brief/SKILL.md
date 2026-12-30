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
