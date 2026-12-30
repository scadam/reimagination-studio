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
