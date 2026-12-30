# Packaged skill: prepare-weekly-executive-brief

Scenario page: "Help me with my weekly executive brief and decision log" (Insurance; Executive and chief of staff).

## SKILL.md

````markdown
---
name: prepare-weekly-executive-brief
description: |
  Prepares the one-page weekly executive brief and updates the decision log for an executive or chief of staff.
  Reads the business unit updates and KPIs, the risk and incident reports, the decision and commitment register,
  the minutes, mail and Teams, checks every status, figure, paper, approver and deadline against the sources, and
  drafts the brief in the order of the brief standard with a source on every line, plus questions to challenge.
  Delivers an Excel decision log that opens on a visual summary, a Word brief and a one-page web summary. Use when
  asked to "help me with my weekly executive brief and decision log", "prepare this week's executive brief",
  "update the decision log for the executive committee", "which decisions are due this week" or "what should the
  CEO challenge this week". Do NOT use for a daily inbox or calendar summary, taking minutes, or recording,
  approving or sending decisions in any system.
metadata:
  category: operations
  icon: DocumentBulletList
  version: "1.0.0"
---

# Weekly executive brief and decision log

## Overview

This skill helps a chief of staff prepare the weekly one-page brief for the Group CEO and keep the decision log
that the Executive Committee runs on. Cowork reads every source, reconciles and checks them, drafts the brief with
sources and lists the open questions. The user stays in charge: they choose the information, owners confirm their
items, and the Group CEO approves the brief. Scripts in `scripts/` do every count, date and check and build every
file, so no figure is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you
are about to do and why in one sentence at each step, and keep messages short.

## When to use

- Every week before the Executive Committee, once the unit updates and the risk reports are in.
- The chief of staff wants to know which decisions are due, which are ready and which will slip.
- A register entry, a unit update and the minutes may disagree, and the brief must say so with sources.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A daily summary of the inbox or the calendar. The standard daily briefing covers it.
- Taking or writing the minutes of a meeting.
- Recording, approving or closing decisions in a system, or sending anything to anyone. This skill drafts only.

## Quick start

```
User: "Help me with my weekly executive brief and decision log"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/brief-inputs/
3. Reads every source        brief.py load, confirm the reporting date, readers and cut-off if unsettled
4. Reconciles and checks     brief.py analyse
5. Drafts with sources       read evidence.md, write narrative.json, brief.py check --part brief
6. Lists open questions      add the questions, brief.py check, brief.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-weekly-executive-brief; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-weekly-executive-brief 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-weekly-executive-brief 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/brief-skill/`. The references are in `$D/references/`.
2. Check that `brief.py`, `brief_load.py`, `brief_analyse.py`, `brief_build.py`, `make_sample_files.py` and
   `cwkit.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the
   user the skill is not fully installed and stop. Never improvise the checks.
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
   - "Use the sample files": made-up data for Contoso, a fictional insurance group, week 47 of 2026. Your own files
     are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this week's unit updates, the risk and incident reports, the decision
     register, the last minutes and the mail and Teams messages about the meeting, and show you what I find before
     I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/brief-inputs/

- Sample files: run `python3 working/brief-skill/brief.py sample --out working/brief-inputs`. Tell the user these
  are 11 made-up sources that stand in for what a chief of staff reads each week (the KPI pack, the GRC and
  incident exports, the CEO office register, the Group Finance flash, the claims report, the minutes, last week's
  brief, a procedure, a draft policy, Outlook and Teams), plus a guide that answers anything you would otherwise
  ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/brief-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three files offered on the scenario page work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads every source (task "Reads every source")

1. Run `python3 working/brief-skill/brief.py load --in working/brief-inputs --work working/brief-run`.
2. Tell the user in three to five short lines what you found: the company and week, which file plays which part,
   the next Executive Committee and its paper deadline, anything set aside and why (a draft, a guide), what arrived
   after the cut-off and is listed but not used, and which optional sources are missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions. The load
   summary lists them under "To confirm with the user". Offer the value it used as the first option:
   - Reporting date (default: the Monday after the week), then re-run load with `--report-date YYYY-MM-DD`.
   - Readers (default: the Group CEO), then `--readers "<readers>"`.
   - Source cut-off (default: Friday 18:00 of the week), then `--cutoff "YYYY-MM-DD HH:MM"`.
   With the sample files the guide settles all three, so do not ask. If load stops with exit code 2, the decision
   and commitment register is missing: say so and ask for it.

## Step 4: Reconciles and checks (task "Reconciles and checks")

1. Run `python3 working/brief-skill/brief.py analyse --work working/brief-run`.
2. Tell the user in one or two lines what the checks found, for example: "5 decisions fall due in the next ten
   days and none has a final paper. One must be decided by 11:40 today, and two sources disagree on two points."
   The rules and their defaults are in `references/brief-rules.md`.

## Step 5: Drafts with sources (task "Drafts with sources")

1. Read `working/brief-run/evidence.md` in full.
2. Copy `narrative_template.json` to `working/brief-run/narrative.json` and fill the headline, the summary, every
   finding (what, why, action), every brief line, the material changes and the drafts, following
   `references/writing-the-brief.md`. The analysis keeps at most nine findings, ranked by the date by which someone
   must act. Items on its watch list (W ids) stay in the brief and the decision log and need only their brief line.
   In short:
   - Every number comes from evidence.md or analysis.json, never from mental arithmetic.
   - Keep it short: the summary under 90 words, each action and brief line about 20 words.
   - Every fact cites its sources (S1, S2 and so on). Keep ids, titles, statuses and owners as they are.
   - Where sources disagree, quote both and name who can settle it. Never pick a winner the evidence does not
     support.
   - Items after the cut-off are listed, never used. Drafts are notes to owners and are never sent.
   - Personal details are withheld in evidence.md. Never write them. Customers by count, staff by role.
3. Run `python3 working/brief-skill/brief.py check --work working/brief-run --part brief` and fix everything it
   lists.

## Step 6: Lists open questions (task "Lists open questions")

1. Add to narrative.json five to nine questions the Group CEO should challenge, each with what the sources say and
   whom to ask, then close or carry forward each of last week's open items, and write the manager note and two or
   three next steps.
2. Run `python3 working/brief-skill/brief.py check --work working/brief-run` and fix everything it lists.
3. Run:
   `python3 working/brief-skill/brief.py build --work working/brief-run --out working/brief-out --preparer "<user name and role>" --reviewer "<approver, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Chief of staff"). The reviewer
   is the approver named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/brief-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/brief-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, what needs the Group CEO first and by
   when, which file to open first (the decision log opens on its Summary sheet, the brief is the one to send for
   approval), and that the web page is the one to share with a manager. Offer one next step: go through the
   questions to challenge here in the chat, put the drafts in the user's Outlook drafts folder when they work on
   their own data (never send them), or re-run after a late update.

## Output

- **Decision log (Excel).** Opens on a Summary sheet: key figures, the story of the week, a chart of decisions
  taken on time and decisions coming due with or without a final paper, the items for review with their status,
  the checks and how to read the workbook. Then the Decision log (every open decision, commitment and missing
  minutes action with owner, forum, due date, paper, approver, status and sources), Findings, KPIs against target,
  Incidents, Risks, Coming up, Checks, Questions and open items, Drafts (not sent) and Sources.
- **One-page weekly brief (Word).** Page one holds the key figures, the result in brief and the decisions chart,
  so the Group CEO can read the week on one page. Then the findings at a glance, the brief in the six sections of
  the brief standard (decisions due, commitments, conflicts, material changes, pre-reads, held drafts) with a source
  on every line, the findings in detail, the questions to challenge, open items, drafts (not sent), how the brief
  was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the decisions
  chart, the steps, the items for review, how to read the files, the KPI this work supports and a note for a
  manager.
- **Questions to challenge (in the chat).** The five to nine questions in the brief and the workbook, each with
  what the sources say and whom to ask. Go through them with the user when asked.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post, submit, approve, record or close anything, and never change a source file or a
  register. Drafts stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never rely on a draft or superseded document. Say which file was set aside and what it would have changed.
- Apply the cut-off. Later items are listed, never used, and the brief says what they may settle.
- Never invent a number, a reason, a date or a source. Mark what is not supported and name who can confirm it.
- Privacy: no customer details, no individual pay or performance, restricted matters by title only.
- The brief is a draft until the Group CEO (or the named approver) approves it. Say so.
- Numbers come from the scripts. Do not copy figures from last week's brief.

## Example

**Request:** "Help me with my weekly executive brief and decision log" with the sample files.

**Result** (check values for the sample, never copy them into a brief): the Group CEO and the Group General
Counsel must decide by 11:40 on Monday 23 November 2026 whether to notify the regulator about INC-2045, which
affected 37 customers. Five decisions fall due in the next ten days and none has a final paper. 12 of 17 decisions
in the last six weeks were taken on time. Two conflicts: the register records D-118 as approved while Claims says
the 40 temporary handlers still await approval, and Technology reports 99.7% availability while two P1 outages of
95 minutes each give about 98.1%. D-125 (US$3.2 million a year) is above the CEO's US$3.0 million limit and needs
the Board. A draft delegation update that would raise that limit was set aside. C-305 is late at 91% and the R-02
risk acceptance expired on 15 November.
````

## references/brief-rules.md

````markdown
# Rules the scripts apply, and the defaults

The scripts read the rules from the brief standard in the register when it has them, and use these defaults
otherwise. Every default that is used is named in the checks.

| Rule | Default | Where it comes from when present |
|---|---|---|
| Decision horizon | Decisions due from the reporting date to ten days after it | Brief standard, "Horizon" |
| Commitments window | Due within seven days, overdue, or marked at risk | Brief standard, "Commitments" |
| Stale item | No update for 14 days | Brief standard, "Stale" |
| KPI status | The dashboard's red threshold. Without one, Red when more than 10% worse than target, Amber when worse but within 10%, Green at or better than target | Brief standard, "KPI status", and the KPI pack |
| Material change | A KPI that moved 5% or more against the prior week | Brief standard, "Material change" |
| Group totals | A total within 5% of plan that holds a unit beyond 5% is flagged | Fixed |
| Figures of record | Group Finance figures win over unit figures, with a 1% tolerance | Brief standard, "Figures of record" |
| Availability | Outage minutes against a week of 24 hours a day (10,080 minutes) unless the definition says otherwise | KPI definitions |
| Personal data breach | Notify within 72 hours of detection unless decided otherwise | Incident notification procedure |
| Impact tolerance | Checked only when a procedure states it | Incident notification procedure |
| Cut-off | Friday 18:00 of the reporting week | The user, or the sample guide |

## Statuses the scripts set

- Decisions: Conflict (recorded as decided while another source says it is not), Late (past due and open),
  Needs decision (due on the reporting date, or above the holder's limit and headed for the wrong forum), Gap
  (the delegation does not cover it and the forum and approver differ), At risk (due within the horizon without
  a final paper), Open (beyond the horizon), On track (within the horizon with a final paper and a valid route).
- Commitments: Late (past due), At risk (marked at risk, a message says it will slip, a dependency in conflict,
  or stale), Open (not started), On track.
- Ready: a decision due within the horizon with a final paper, a valid route and no conflict.

## Ranking

Items are ranked by the date by which someone must act, soonest first. Late items count as the reporting date.
On the same date a decision comes before a late item, a conflict, a risk, an unsupported claim and a gap.

The brief carries at most nine findings: every Needs decision, Late, Conflict and Unsupported item first, then the
soonest At risk and Gap items. The rest go on the watch list (W ids). They stay in the brief's tables, the decision
log and the checks, so nothing is dropped. A draft that was set aside and the checks that passed are reported on the
Checks and Sources sheets rather than as findings.

## Privacy

Customer initials, policy and account numbers, employee numbers and individual pay found in restricted notes,
mail or Teams are withheld from evidence.md and from every output. The check fails if any of them appears.
Restricted matters appear by title only.

## Approval

The chief of staff prepares the brief. The Group CEO (or the named approver) approves it. Nothing is sent,
posted, approved or changed in any system.
````

## references/finding-sources.md

````markdown
# Finding the information for the weekly executive brief

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Decision and commitment register, with the Board calendar, the delegation of authority and the brief standard | "decision log", "decision register", "action log", "commitments tracker", "Board calendar", "delegation of authority", "DoA" | CEO office site or a SharePoint list, Company Secretariat site | Required |
| 2 | Business unit updates and KPIs (target, actual, prior week, status, one-line update) | "KPI pack", "business unit updates", "weekly scorecard", "performance dashboard export" | Group performance or strategy team site, exported from the EPM or BI tool | Required |
| 3 | Risk register and incident log | "risk register", "GRC export", "incident log", "major incidents" | Group Risk site, exported from the GRC and incident management systems | Required |
| 4 | Group Finance weekly flash | "weekly flash", "premium flash", "trading update" | Group Finance site | Strongly advised (figures of record) |
| 5 | Minutes of the last Executive Committee | "ExCo minutes", "Executive Committee minutes" | Company Secretariat library | Strongly advised (register check) |
| 6 | Operational reports such as the claims service report | "claims MI", "service report", "operations dashboard" | Operations team sites | Advised |
| 7 | Last week's brief | "weekly executive brief", "CEO brief" | CEO office folder | Advised (open items, house style) |
| 8 | Policies that set clocks and limits | "incident notification procedure", "operational resilience", "data breach procedure" | Policy library | Advised |
| 9 | Mail about the coming meeting | Replies from owners, the DPO, the Company Secretary, Group Finance | Outlook | Advised |
| 10 | Teams messages about the coming meeting | The Executive Committee office channel or chats | Teams | Advised |

## How to search

1. Fix the window first: the reporting week (Monday to Friday) and the source cut-off, usually Friday 18:00.
2. Files: use the Microsoft 365 search tool with the week in the query, for example "KPI pack week 47",
   "risk register November 2026", "incident log week 47", "decision log", "Executive Committee minutes 18 November
   2026", "weekly flash week 47", "weekly executive brief week 46". Prefer the newest approved file of each kind.
   Drafts, copies marked "v0.x" or "DRAFT" and personal copies are set aside unless nothing else exists, and then
   say so.
3. Mail: read mail sent to the user about the coming meeting from Monday of the reporting week to the cut-off
   (search words: Executive Committee, ExCo, paper, decision, the decision and incident ids, the owners' names).
   Read each message in full. Note later messages separately: they are listed, never used.
4. Teams: read the Executive Committee office channel or chats for the same window.
5. Download each file into working/brief-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Write one Word or text file for mail and one for Teams messages in working/brief-inputs/, or save each mail as an
.eml file.

ceo-office-mail.txt, one block per message:

```
From: Lidia Holloway <lidia.holloway@contoso.com>
To: Joni Sherman
Sent: Friday, 20 November 2026 12:30
Subject: INC-2045 personal data incident: decision needed by Monday 11:40
<the message body, as written>
```

exco-channel.txt, one line per message:

```
[Fri 20 Nov 2026 16:45] Nestor Wilke (Group CRO): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the brief quotes it. Personal details in messages
are found and kept out of the outputs by the scripts.

## If something is missing

| Missing | What to do |
|---|---|
| Decision and commitment register | Stop. There is no decision log to update. Ask for it. |
| KPI pack or risk and incident reports | Carry on, say which sections are thin, and show the gap on the first page. |
| Delegation of authority | Carry on. Approval routes are not checked, and the brief says so. |
| Group Finance flash | Carry on. Unit figures are not checked against the figures of record, and the brief says so. |
| Minutes | Carry on. The register is not checked against the record, and the brief says so. |
| Brief standard | Use the defaults in brief-rules.md and say so. |
````

## references/writing-the-brief.md

````markdown
# Writing narrative.json for the weekly executive brief

Start from working/brief-run/narrative_template.json and save the result as working/brief-run/narrative.json.
Read evidence.md in full first. It holds, for every finding and every line of the brief, the facts, the numbers,
the quotes from mail and Teams and the source locators. The scripts have already decided every status, date and
count. You write the words.

## Rules

- Take every number from evidence.md or analysis.json. If you need a new figure, compute it with Python and check
  that it appears in the evidence. Never do arithmetic in your head. The quickest way is a short Python script
  that loads the template, fills it with your wording and saves narrative.json.
- Cite every fact as [S1] or [S2, S9], with the source ids from evidence.md. A quote from mail or Teams cites the
  export it came from.
- Keep every id, title, status, owner and section from the template as it is. The check fails if you change them.
- Write for the Group CEO, who reads the brief in two minutes: short sentences, the point first, a date and an
  owner on every action. No adjectives such as "significant" without a number.
- Formal British English, full sentences, no contractions, no semicolons, no Markdown. Dates as "Monday
  23 November 2026" or "Wednesday 25 November". Money as "US$3.2 million". Percentages as "12.9%".
- Say plainly where two sources disagree and who can settle it. Never pick a winner the evidence does not support.
- Items after the cut-off are listed, never used. You may mention that a later message may settle a point, and
  that it needs confirming.
- Never say that anything was sent, approved, notified or changed. Drafts are drafts. The decider decides.
- Privacy: evidence.md shows personal details as [withheld]. Never write them, never guess them. Refer to
  customers by count ("37 customers") and to staff by role. No individual pay, no health details.
- A draft or superseded document is set aside. Do not use its figures except to say what it would change.

## Statuses (set by the scripts, explained by you)

| Status | Meaning |
|---|---|
| Needs decision | Someone with authority must decide, and the date is close or today. Name the decider and the deadline. |
| Late | The due date or an expiry date has passed. Say by how long and what it blocks. |
| Conflict | Two sources disagree about the same fact. Quote both and name who can settle it. |
| At risk | Due soon, with a paper or a dependency that is not ready. Name what is missing and by when. |
| Unsupported | A status or claim that the figures do not support. Give the figures and the rule. |
| Gap | Something the register or an update should hold is missing. Say what and who adds it. |

A draft that was set aside and the checks that passed are not findings. They appear on the Checks and Sources sheets,
and evidence.md lists them under "What passed and what was set aside". Mention them only where they help the reader,
for example that the draft delegation update would have changed who approves D-125.

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most 200 characters: the most urgent decision and its deadline, and how many decisions in the next ten days are ready. |
| summary | Three or four sentences, at most 90 words in all, in the order of the brief standard: what the Group CEO must decide, what is late or at risk, the conflicts to settle, and the performance picture. Cite each fact. With the key figures and the chart it makes the first page, so it must stand on its own. |
| findings[].what | One or two sentences with the facts, numbers and citations. |
| findings[].why | One sentence on why it matters to the Group CEO this week. |
| findings[].action | One sentence of at most 20 words: who does what, by when. Use the owner and confirm_with names from the template. |
| brief_lines[].position | At most 20 words: the position on that line for the Group CEO, with a citation. For a decision, say what stands between it and a decision. For a commitment, say whether it will land. For a conflict, say what each source says. |
| material_changes | Three to five bullets of at most 20 words each, from section 4 of evidence.md: the moves that matter, worst first, each with its citation. |
| drafts[] | One note per recipient in the template, from the preparer: to, cc, subject, body and purpose. Ask for one specific thing by a specific time, quote the fact that makes it urgent, at most 150 words, no personal details. Bodies may use line breaks. They are never sent. |
| questions[] | Five to nine questions the Group CEO should put to owners at the meeting. q is the question, answer is what the sources say (with citations), ask is the person to answer it. Cover each Needs decision, Conflict, Late and Unsupported finding, and any claim in mail that the figures do not support. |
| open_items[] | Each of last week's open items, with the wording kept: status Closed or Carried forward (the template suggests one from the evidence) and a note with a citation. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |
| next_steps | Two or three steps to run the brief every week (the last one asks the Copilot administrator for capacity). |

## Example (one finding and one brief line, from a different company)

```json
{
  "id": "F3",
  "title": "D-207: the paper is not started and Executive Committee papers are due at 12:00 on Monday 7 December 2026",
  "status": "At risk",
  "what": "The register shows the paper for D-207, the data centre exit plan, as not started, and Executive Committee papers are due at 12:00 on Monday 7 December 2026 [S1]. The owner estimates US$1.4 million to US$1.9 million, above the CEO's limit of US$1.5 million for technology spend [S1, S8].",
  "why": "Without a paper the decision moves to the next meeting, and above US$1.5 million it needs the Board Risk Committee rather than the CEO.",
  "action": "Patti Fernandez to send the paper with a firm cost by 12:00 on Monday, and the CEO office to hold a Board Risk Committee slot."
}
```

```json
{"id": "D-207", "section": "decisions", "position": "No paper yet and the cost may exceed the CEO's limit. Hold a Board Risk Committee slot [S1, S8]."}
```

The check holds you to these lengths, because the brief must stay short enough to read in two minutes. Then run
`python3 working/brief-skill/brief.py check --work working/brief-run` (with `--part brief` in step 5) and fix
everything it lists.
````

## Its scripts (6): scripts/brief.py, scripts/brief_analyse.py, scripts/brief_build.py, scripts/brief_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. D-121: the Group CEO and the Group General Counsel must decide by 11:40 on Monday 23 November whether to notify the regulator about INC-2045 (37 customers), when its 72-hour clock ends. The paper is a draft (Needs decision)
2. D-118: the register records the 40 temporary claims handlers as approved, while the Claims update and its owner say they still await approval. The minutes made the approval subject to the Group CFO confirming the funding by 20 November (action A-18-1, missing from the register). The Group CFO's Saturday mail is after the cut-off (Conflict)
3. Technology and Operations reports 99.7% availability and "two short interruptions", but INC-2041 and INC-2043 were P1 outages of 95 minutes each, about 98.1% for the week (Conflict)
4. D-124: the fix plan paper is not started and Executive Committee papers are due at 12:00 on Monday. The estimate of US$0.8 million to US$1.2 million straddles the CEO's US$1.0 million limit, and the vendor's root cause arrives after C-303 is due (At risk)
5. D-125: US$3.2 million a year is above the CEO's US$3.0 million limit for a new supplier, so the Board decides on Thursday 10 December (papers by Thursday 3 December), while the register lists the Executive Committee (Needs decision)
6. The draft delegation of authority update v0.4 would raise that limit to US$5.0 million but is not approved, so it is set aside and the delegation in force is used (Set aside)
7. Complaints at 1.7 per 1,000 policies against 1.5 are 13.3% worse than target and beyond the red threshold, but reported Amber and called stable (Unsupported)
8. Group premium is 2.9% below plan for the week and on plan for the year, which hides Commercial Lines at 12.9% below plan this week and 4.8% below for the year (At risk)
9. C-305: the cyber awareness training committed to the Audit Committee was due on Friday 20 November and stands at 91% (Late)
10. R-02: policy platform stability is rated 15 against an appetite of 12, and its risk acceptance expired on Sunday 15 November (Late)
11. Customer initials, policy and employee numbers and individual pay in restricted notes, mail and Teams stay out of every output (Pass)
12. Clean checks: unit premium agrees with the Group Finance flash, claims figures agree with the claims system, both outages stayed inside the 4-hour tolerance, and D-118, D-121 and D-123 follow the delegation (Pass)

## What it gives back

- One-page weekly brief: The week on the first page, then the brief in the order of the brief standard with a source on every line, the questions to challenge, the drafts and an approval block. Document.
- Decision log with owners and dates: Opens on a one-page summary with decisions on time and coming due, then every decision and commitment with its owner, date, paper, approver and status. Workbook.
- Questions to challenge: Each with what the sources say and whom to ask, in the brief and the workbook. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it supports, to share with a manager. Web page.
