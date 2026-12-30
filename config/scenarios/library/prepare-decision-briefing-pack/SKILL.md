---
name: prepare-decision-briefing-pack
description: |
  Prepares a decision briefing pack in the house template for a ministerial or board briefing officer. Reads the
  departmental submissions, the requesting branch's forecast and ledger actuals, the delegations, the act and the
  decision register, earlier briefings, stakeholder mail and Teams, then checks the funds left, who may approve each
  amount, the legal test, earlier conditions and every figure against its source. Sets out the decision options with
  sources and lists the open questions for departments, each with an owner and a date. Delivers an Excel briefing
  workbook that opens on a visual summary, the briefing pack in Word and a one-page web summary. Use when asked to
  "help me build a decision briefing pack", "prepare the briefing pack for the decision meeting", "draft the
  briefing note in the house template", "set out the decision options with sources" or "which questions do
  departments still need to answer before the decision". Do NOT use for minutes or action logs, for building or
  changing a forecast, or for recording, announcing or sending a decision.
metadata:
  category: writing
  icon: DocumentBulletList
  version: "1.0.0"
---

# Decision briefing pack

## Overview

This skill helps a ministerial or board briefing officer build the pack for a decision meeting. Cowork reads every
source, reconciles and checks the figures, drafts the pack in the house template with a source for every figure and
lists the open questions for departments. The officer stays in charge: they choose the information, departments
answer the questions, and the decider (here the Deputy Minister) decides. Scripts in `scripts/` do every calculation
and build every file, so no figure is typed by hand. This may be the user's first time with Cowork, so be welcoming,
say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- A decision meeting is coming and the submissions from several departments must become one pack by the deadline.
- A request may exceed what the decider can approve, the funds left, or the rules for the fund it draws on.
- An earlier decision set conditions and someone must check whether they were met.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Minutes, action logs or a record of the decision once it is taken.
- Building or changing a forecast. The forecast is evidence for the pack, and the branch owns it.
- Sending the pack, the questions or any reply, or recording a decision in a register. This skill drafts only.

## Quick start

```
User: "Help me build a decision briefing pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/dbp-inputs/
3. Reads every source       dbp.py load, confirm the meeting and the deadline only if the files do not give them
4. Reconciles and checks    dbp.py analyse
5. Drafts with sources      read evidence.md, write the pack part of narrative.json, dbp.py check --part pack
6. Lists open questions     write the rest, dbp.py check, dbp.py build, publish three files, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-decision-briefing-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-decision-briefing-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-decision-briefing-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/dbp-skill/`. The references are in `$D/references/`.
2. Check that `dbp.py`, `dbp_common.py`, `dbp_load.py`, `dbp_analyse.py`, `dbp_check.py`, `dbp_build.py`,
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
   files", or "search my Microsoft 365"), change only that last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for the Contoso Ministry of Transport, a winter funding decision in
     November 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the departmental submissions, the forecast, the policy rules and decision
     register, the earlier briefing and the correspondence about the decision, and show you what I find before I use
     it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/dbp-inputs/

- Sample files: run `python3 working/dbp-skill/dbp.py sample --out working/dbp-inputs`. Tell the user these are 11
  made-up sources for one decision, the winter top-up requests to the Deputy Minister of the Contoso Ministry of
  Transport for the meeting on Wednesday 2 December 2026: the four files on the scenario page and seven more a
  ministry would use (the earlier briefing note, the reserve ledger, a works cost report, the meeting agenda, a
  Teams channel, a resident's message and a draft works plan), plus a guide whose "If Cowork asks" table answers
  anything you would otherwise ask.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/dbp-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose. If they are the four Contoso files from the scenario page, use the page's "If Cowork asks" answers:
  the pack is due on Friday 27 November 2026 and the Deputy Minister decides on Wednesday 2 December 2026 (pass
  `--due 2026-11-27 --meeting 2026-12-02` to load), the house template and the materiality rules are in the policy
  workbook, amounts are in US dollars, thousands, and the user reviews.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads every source (task "Reads every source")

1. Run `python3 working/dbp-skill/dbp.py load --in working/dbp-inputs --work working/dbp-run`.
2. Tell the user in three to five short lines what you found: the decision, the meeting and the pack deadline,
   which file plays which part, the requests and the fund they draw on, anything set aside and why (a draft, a
   guide), personal details withheld, and which optional sources are missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions. The load
   summary lists them under "To confirm with the user":
   - The date of the decision meeting, then re-run load with `--meeting YYYY-MM-DD`.
   - The date the pack is due, then `--due YYYY-MM-DD`.
   - The date to work from, only if no file gives one, then `--as-of YYYY-MM-DD`.
   With the sample files the agenda and the guide settle all three, so do not ask. If a request amount could not be
   read, ask for it and pass `--request "Branch=amount"`. If load stops with exit code 2, the requests, the
   delegations or the decision register are missing: say which and ask for them.

## Step 4: Reconciles and checks (task "Reconciles and checks")

1. Run `python3 working/dbp-skill/dbp.py analyse --work working/dbp-run`.
2. Tell the user in one or two lines what the checks found, for example: "The two requests need US$4,500K and the
   reserve has US$3,950K left. Roads Maintenance's US$3,000K needs the Minister, so two of four options can be
   decided on Wednesday 2 December." The rules and their defaults are in `references/briefing-rules.md`.

## Step 5: Drafts with sources (task "Drafts with sources")

1. Read `working/dbp-run/evidence.md` in full.
2. Copy `narrative_template.json` to `working/dbp-run/narrative.json` and fill the headline, the summary, every
   finding (what, why, action), the seven sections of the house template and the handling of each stakeholder
   message, following `references/writing-the-briefing.md`. In short:
   - Every number comes from evidence.md or analysis.json, never from mental arithmetic. Money as US$3,950K.
   - Every fact cites its sources (S1, S2 and so on). Keep ids, titles, statuses, owners and dates as they are.
   - The recommendation starts with "Proposal:" and names an option the decider can take on the day. The decider
     decides.
   - Where sources disagree, quote both and name who can settle it. A draft that was set aside is never evidence.
   - Never commit the Ministry in a reply, and never say anything was sent, approved or decided by this pack.
   - Personal details are withheld in evidence.md. Never write them. A member of the public is "a resident" with
     the case number.
3. Run `python3 working/dbp-skill/dbp.py check --work working/dbp-run --part pack` and fix everything it lists.

## Step 6: Lists open questions (task "Lists open questions")

1. Add to narrative.json the wording of each open question for departments (the owners and dates are set), five to
   eight questions the decider may ask with suggested answers and sources, the status and a note for each item from
   the earlier briefing, one draft per entry in the template (never sent), the manager note and two or three next
   steps.
2. Run `python3 working/dbp-skill/dbp.py check --work working/dbp-run` and fix everything it lists.
3. Run:
   `python3 working/dbp-skill/dbp.py build --work working/dbp-run --out working/dbp-out --preparer "<user name and role>" --reviewer "<reviewer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Ministerial and board briefing
   officer"). The reviewer is the user unless the files or the user name someone else.
4. Publish the three files in working/dbp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/dbp-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
6. Under the card, write no more than 120 words: what the decider can decide on the day and what stops the rest,
   the proposal, the questions due first and to whom, which file to open first (the workbook opens on its Summary
   sheet, the Word pack is the one to send for review) and that the web page is the one to share with a manager.
   Offer one next step: go through the questions here in the chat, put the drafts in the user's Outlook drafts
   folder when they work on their own data (never send them), or re-run when the answers arrive.

## Output

- **Briefing workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the reserve against
  the requests, the decision options with status colours, the checks and how to read the workbook. Then Decision
  options (cost, funds left, who may approve, decided on the day, Treasury notice date, sources), Findings, Open
  questions, Sources compared (the same point in two sources), Forecast check, Forecast accuracy, Stakeholders,
  Earlier decisions, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Decision briefing pack (Word).** A front page with the status, the key figures, the result in brief, the chart
  and the findings at a glance, then the briefing note in the seven sections of the house template (decision sought,
  background, options, financial position, stakeholders, recommendation, open questions) with a source on every
  figure, then the findings in detail, the questions the decider may ask, the items carried from the earlier
  briefing, the drafts (not sent), how the pack was prepared, the sources and the decision block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the reserve chart,
  the steps, the items for review, how to read the files, the KPI this work supports and a note for a manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post, submit, approve, record or release anything, and never change a source file, a
  register or a forecast. Drafts stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never rely on a draft or superseded document. Say which file was set aside and what it would have changed.
- Never invent a number, a reason, a date or a source. Mark what is not supported and name who can confirm it.
- Never give legal advice of the pack's own. Quote the act, the procedure and Legal Services' view where they exist.
- Privacy: no names, addresses, telephone numbers, health or family details of members of the public, and no
  individual pay. Refer to a resident by case number.
- The pack proposes. The decider decides, within their delegation. Say so.
- Numbers come from the scripts. Do not copy figures from an earlier briefing note.

## Example

**Request:** "Help me build a decision briefing pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): 10 sources read, the draft works plan and the
guide set aside, 17 checks with 4 failed. Roads Maintenance asks US$3,000K and Rail Operations US$1,500K from the
Winter Readiness Reserve, which has US$3,950K left after a US$250K draw on 18 November, so a full approval is
US$550K short and the Finance note of 10 November is out of date. Roads' US$3,000K is above the Deputy Minister's
US$2,500K limit and the Minister is away until Friday 4 December. US$1,180K of it is resurfacing brought forward
from 2027-28, which section 40 does not allow. Option B (Rail in full and Roads less the work brought forward,
US$3,320K, leaving US$630K) and Option C can be decided on Wednesday 2 December. The DR-26-14 conditions were not met,
Fleet fuel for September is US$598K in the forecast and US$684K in the ledger, Winter maintenance materials rose
US$718K with no explanation, and Fabrikam County Council believes US$2,000K was approved. Eight questions go to
five owners, the first due Thursday 26 November 2026.
