---
name: draft-paper
description: |
  Drafts a board or committee paper in the house template from the author's own evidence, front sheet first, and
  checks it against the house paper standard: every front sheet field, the rules, sign-offs and the versions they
  cover, deadlines, earlier decisions and their conditions, the risk appetite position, declared interests and
  personal data. Lists the questions a reviewer will ask, with suggested answers. Delivers an Excel standards check
  that opens on a visual summary, the draft paper in Word and a one-page web summary. Use when asked to "help me get
  my board and committee papers right the first time", "draft the paper", "draft this in the house template",
  "check my committee paper against the paper standard" or "what will the Corporate Secretary send back?". Do NOT use
  for choosing the forum or route of a new commission, for minutes or action logs, or to submit, circulate or
  approve a paper.
metadata:
  category: writing
  icon: DocumentEdit
  version: "1.0.0"
---

# Board and committee paper, right first time

## Overview

This skill helps a board or committee paper author get a paper through the Corporate Secretary's office the first
time. Cowork reads the house paper standard, drafts the paper in the template, front sheet first, checks it against
every requirement and lists the questions a reviewer will ask. The author stays in charge: they choose the
information, reviewers sign the version, the sponsor signs last and the Corporate Secretary decides whether the
paper goes forward. Scripts in `scripts/` do every calculation and build every file, so no figure is typed by hand.
This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence
at each step, and keep messages short.

## When to use

- A paper is on the forward agenda and the author needs a draft that meets the house standard.
- An earlier draft exists and the author wants to know what the Corporate Secretary would send back.
- An offer, a figure or a sign-off changed and the paper must be brought up to date before the deadline.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A new commission whose forum, route or paper type is still open. Settle the route first.
- Minutes, action logs, committee packs or chair reports. They follow their own templates.
- Submitting, circulating, signing or approving a paper. The skill drafts and checks only.

## Quick start

```
User: "Help me get my board and committee papers right the first time"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/paper-inputs/
3. Reads the standard          paper.py load, then paper.py analyse
4. Drafts in the template      read evidence.md, write the paper part of narrative.json
5. Checks completeness         paper.py check --stage paper, report the standards check
6. Lists reviewer questions    write the review part, paper.py check, paper.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/draft-paper; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/draft-paper 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name draft-paper 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/paper-skill/`. The references are in `$D/references/`.
2. Check that `paper.py`, `paper_load.py`, `paper_analyse.py`, `paper_check.py`, `paper_build.py`, `paper_common.py`,
   `make_sample_files.py` and `cwkit.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   standard", "Drafts in the template", "Checks completeness", "Lists reviewer questions". Move each to in progress
   and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only that last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", "Which information should I use?"):
   - "Use the sample files": made-up data for Contoso Financial Services, committee cycle of November and December
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the paper standard, the forward agenda, the minutes, the evidence and
     sign-offs for your paper, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/paper-inputs/

- Sample files: run `python3 working/paper-skill/paper.py sample --out working/paper-inputs`. Tell the user these
  are 14 made-up sources for one paper, the Fabrikam hosting renewal for the Board Risk Committee of Thursday
  3 December 2026: the four files on the scenario page and ten more a firm would use (an older standard, the
  incident export, the risk appetite dashboard, the outsourcing register, the register of interests, a Teams channel
  and four mails), plus a guide whose "If Cowork asks" table answers anything you would otherwise ask.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/paper-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. If they are the four Contoso files from the scenario page, use the page's "If Cowork asks"
  answers: Board Risk Committee on 3 December 2026, for approval, sponsored by the Chief Operating Officer, Word in
  the house template, date to work from Monday 16 November 2026 (pass `--as-of 2026-11-16` to load), and the
  Corporate Secretary decides.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads the standard (task "Reads the standard")

1. Run `python3 working/paper-skill/paper.py load --in working/paper-inputs --work working/paper-run`.
2. Tell the user in three to five short lines what you found: the standard used and anything set aside (an older
   version, a guide), the paper on the forward agenda (forum, meeting, item, paper type, sponsor), the earlier draft
   if any, the date to work from, and what is missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions, then re-run
   load with the answers:
   - The paper, when the agenda has several and no draft names one: `--title "<agenda item>"`, `--forum`,
     `--meeting YYYY-MM-DD`.
   - The date to work from, only when load says it assumed today and the files are dated well before today:
     `--as-of YYYY-MM-DD`. Deadlines are counted from it.
   - The paper type, the sponsor or the author, only when no file names them: `--type`, `--sponsor`, `--author`.
   If load ends with exit code 2, the standard, the calendar or the meeting is missing. Stop, say what is needed
   and wait. Never draft from memory of an old template.
4. Run `python3 working/paper-skill/paper.py analyse --work working/paper-run`. Tell the user in one or two lines
   what it found, for example: "Draft v2 meets 11 of 36 requirements. The figures in the recommendation come from a
   superseded offer and none of the four sign-offs covers the current version."

## Step 4: Drafts in the template (task "Drafts in the template")

1. Read `working/paper-run/evidence.md` in full.
2. Write `working/paper-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-paper.md`. In this step fill only the `paper` part:
   - The decision requested: one sentence in the standard wording for the paper type, matching the recommendation.
   - Each section in the house order, leading with its conclusion, every fact cited [S1], [S2] and so on, and every
     term listed under "Must cover" in evidence.md.
   - A mitigation and an owner for every risk.
   The scripts fill the rest of the front sheet and add the tables. Every number comes from evidence.md or a Python
   calculation, never from the earlier draft or from mental arithmetic.

## Step 5: Checks completeness (task "Checks completeness")

1. Run `python3 working/paper-skill/paper.py check --work working/paper-run --stage paper` and fix everything it
   lists, until it passes.
2. Tell the user in two or three lines where the paper stands, from the standards check in analysis.json: how many
   requirements the new draft meets against the earlier draft, what must be fixed before submission and who acts,
   and the business days left before the paper deadline. Statuses come from the scripts. Do not change them.

## Step 6: Lists reviewer questions (task "Lists reviewer questions")

1. Fill the `review` part of narrative.json, following the writing guide: the headline, two to four summary
   sentences, why each finding matters and what to do, six to nine questions a reviewer is likely to ask with
   suggested answers and sources, one draft message for each person the template lists (never sent), and the
   manager note.
2. Run `python3 working/paper-skill/paper.py check --work working/paper-run` and fix everything it lists.
3. Run:
   `python3 working/paper-skill/paper.py build --work working/paper-run --out working/paper-out --preparer "<user name and role>" --reviewer "<Corporate Secretary, if named>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Paper author"). The reviewer is
   the Corporate Secretary named in the files, else leave it empty.
4. Publish the three files in working/paper-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/paper-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: where the paper stands in one sentence, what must be fixed and who
   acts, which file to open first (the workbook opens on its Summary sheet, the document holds the paper), and that
   the web page is the one to share with a manager. Offer one next step, such as putting the drafts in the user's
   Outlook drafts folder (only on their own data, and never sent) or running the check again when a sign-off
   arrives.

## Output

- **Standards check workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the
  requirements met by the earlier draft and the new one, the items for review with status colours, the checks, and
  how to read the workbook with links to every sheet. Then Standards check, Findings, Front sheet, Sign-offs,
  Timetable, Prior decisions, Service levels, Costs, Market check, Risk appetite, Changes from the earlier draft,
  Checks, Questions and open items, Drafts (not sent) and Sources. Sheets appear only when their evidence exists.
- **Draft paper (Word).** The result in brief, then the paper in the house template (front sheet, the body in the
  standard's order with its tables, and the source list), the standards check, the findings, the reviewer questions
  with suggested answers, open items, drafts (not sent), how it was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, what Cowork did step
  by step, the items for review, how to read the files, the KPI this work moves and a note for a manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, submit, circulate, sign or approve a paper, never send a message and never change a source
  file. Drafts to other people stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Always use the current paper standard. Set aside an older version and say which one.
- Never use a figure from a superseded offer or an earlier draft as current. An earlier draft is compared, never
  used as evidence.
- Never invent a figure, a date, a sign-off, a decision or a source. Write "Not stated", say why and name who can
  confirm it.
- Show both figures when two sources disagree, and say which the paper relies on.
- No personal data: never describe a customer or employee as an individual, or their health or circumstances. Use
  counts. Customers appear as initials or IDs only in working notes, never in the paper.
- Declare every interest of a forum member that touches the parties to the paper. The Chair decides how it is
  managed.
- The paper is a draft until reviewers sign the version, the sponsor signs last and the Corporate Secretary decides
  that it goes forward. Say so.

## Example

**Request:** "Help me get my board and committee papers right the first time" with the sample files.

**Result** (check values for the sample, never copy them into a paper): the paper renews the Fabrikam digital
channels hosting contract for the Board Risk Committee of Thursday 3 December 2026 at US$14.4 million over three
years. Draft v2 met 11 of 36 requirements and the new draft meets 24. Draft v2 quoted US$15.0 million from the
superseded offer of 28 October. None of the four sign-offs covers the new version: Finance signed before v2 existed
and reviewed v1, Legal has not replied and Conduct was not asked. Fabrikam reports 99.82% availability for the third
quarter, while Contoso's records show 99.64% after an outage logged as maintenance. Three risk appetite measures are
outside appetite, Kat Larsson's interest in Northwind Traders must be declared, and the 2023 re-tender condition
needs the sponsor's decision. The paper is due on Thursday 19 November, three business days away.
