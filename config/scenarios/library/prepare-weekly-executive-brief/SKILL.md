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
