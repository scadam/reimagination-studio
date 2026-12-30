---
name: impact-assessment-pack
description: |
  Prepares the source-traced impact assessment of a new or changed regulation for a regulatory change lead. Builds
  the obligations register from the final text, maps every paragraph to the current policy clause and a tested
  control, proposes Met, Partly met, Gap or Question for Legal by the house rule, checks each first-line status and
  plan against the evidence, the operative date and the house buffer, and drafts the committee paper, the action
  plan, the questions for owners and Legal and the challenge messages. Delivers an Excel workbook that opens on a
  visual summary, a Word committee paper with the clause-to-control mapping and a one-page web summary. Use when
  asked to "help me assess the impact of a regulatory change", "prepare the impact assessment pack for this
  regulation", "assess these new requirements against our policies and controls", "draft the paper and action plan
  for the Executive Risk Committee" or "which first-line plans miss the regulator's dates". Do NOT use for a legal
  interpretation of a rule, horizon scanning for new rules, or tracking remediation evidence once the plan is agreed.
metadata:
  category: risk
  icon: ShieldCheckmark
  version: "1.0.0"
---

# Impact assessment pack

## Overview

This skill helps a regulatory change lead assess the impact of a new rule. Cowork reads the rules, maps them to
evidence, checks the dates and gaps, and drafts the pack. The lead stays in charge: they choose the information,
first-line owners answer the challenges, Legal settles applicability and the Chief Compliance Officer approves the
paper. Scripts in `scripts/` do every calculation and build every file, so no rating, date or count is typed by
hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one
sentence at each step, and keep messages short.

## When to use

- A final rule, standard or supervisory statement has been published and an impact assessment is commissioned.
- First-line self-assessments have come back and the committee paper is due.
- The committee or the Chief Compliance Officer asks which plans miss the regulator's dates.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A legal interpretation of a rule. Questions for Legal are listed, never answered.
- Horizon scanning for rules that are not yet published.
- Tracking remediation evidence after the action plan is agreed.
- Several legal entities or markets in one run. Run the pack once for each confirmed scope.

## Quick start

```
User: "Help me assess the impact of a regulatory change"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/iap-inputs/
3. Reads the rules            iap.py load
4. Maps to evidence           iap.py analyse
5. Checks dates and gaps      read evidence.md, write narrative.json, iap.py check
6. Drafts the pack            iap.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/impact-assessment-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/impact-assessment-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name impact-assessment-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/iap-skill/`. The references are in `$D/references/`.
2. Check that `iap.py`, `iap_load.py`, `iap_analyse.py`, `iap_build.py`, `iap_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the analysis.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   rules", "Maps to evidence", "Checks dates and gaps", "Drafts the pack". Move each to in progress and completed as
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
   - "Use the sample files": made-up data for Contoso Insurance, assessing a made-up resilience standard published
     on 29 September 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the final rule, your policy and control library, the first-line
     responses, the last impact assessment and the related mail and Teams messages, and show you what I find before
     I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/iap-inputs/

- Sample files: run `python3 working/iap-skill/iap.py sample --out working/iap-inputs`. Tell the user these are 11
  made-up sources that stand in for what a regulatory change lead uses (the regulator's final text and its
  consultation draft, the policy and control library, first-line returns, last year's paper, the procedure, the
  incident, third-party and scenario test registers, Outlook and Teams), plus a guide that answers anything you would
  otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/iap-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the rules (task "Reads the rules")

1. Run `python3 working/iap-skill/iap.py load --in working/iap-inputs --work working/iap-run`.
2. Tell the user in three to five short lines what you found: the rule and its publication date, how many
   paragraphs and operative dates, which file plays which part, the entity, market and committee dates, and anything
   set aside and why (a consultation draft, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No entity or market: ask, then re-run load with `--entity "<name>" --market "<market>"`.
   - No committee or papers date: ask, then re-run load with `--committee-date YYYY-MM-DD --papers-due YYYY-MM-DD`.
   - No house rules or procedure: offer the defaults (30 calendar days buffer, 12 months evidence age) or their own
     values, and pass them with `--buffer-days` and `--evidence-months`.
   - The Chief Compliance Officer's name, only if no file names one. It goes in the approval block.
   If the load ends with exit code 2, a required source is missing: say which one and stop. If only a consultation
   draft was found, offer an early view with `--use-draft` and say it cannot go to the committee as a paper.

## Step 4: Map to evidence (task "Maps to evidence")

1. Run `python3 working/iap-skill/iap.py analyse --work working/iap-run`.
2. Tell the user in one or two lines how the paragraphs map, for example: "7 of 17 requirements are met on current
   evidence, 5 are partly met and 5 are gaps. One scope paragraph waits for Legal, and 4 first-line statuses do not
   agree with the evidence."

## Step 5: Check dates and gaps (task "Checks dates and gaps")

1. Tell the user in one or two lines what the date checks found: plans within regulatory dates, plans late or inside
   the buffer, plans without an owner, missing responses and any latest house date that passes before the committee.
2. Read `working/iap-run/evidence.md` in full.
3. Write `working/iap-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-narrative.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every reason cites its sources (S1, S2 and so on) and names the clause, control, response or message behind it.
   - Keep the ratings the house rule gives. Lower one only with a reason. Raise one only with a current clause and an
     effective control named as evidence. Never rate a question for Legal. `references/rating-rules.md` has the rules.
   - Write a specific challenge for every flagged response, the wording of every proposed action, the question for
     Legal, the open questions for owners and the decisions the committee must take.
   - Write five to nine questions the Chief Compliance Officer is likely to ask, with suggested answers and sources.
   - Draft one message per owner with all their challenges, a reminder for each missing response (delegate in copy)
     and the question to Legal, each asking for a reply by the date evidence.md gives. They are drafts and are never
     sent.
   - Cite incidents by ID. Never copy customer initials, policy numbers or telephone numbers.
4. Run `python3 working/iap-skill/iap.py check --work working/iap-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/iap-skill/iap.py build --work working/iap-run --out working/iap-out --preparer "<user name and role>" --reviewer "<Chief Compliance Officer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Regulatory change lead"). The
   reviewer is the Chief Compliance Officer named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/iap-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/iap-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the most urgent date, what needs a
   decision and who decides, which file to open first (the workbook opens on its Summary sheet), and that the web
   page is the one to share with a manager. Offer one next step, such as putting the challenge drafts in the user's
   Outlook drafts folder (only when they work on their own data, and never sent) or re-running when replies arrive.

## Output

- **Impact assessment workbook (Excel).** Opens on a Summary sheet: key figures, the story, readiness by operative
  date, the items for review with their status, the checks, how to read the workbook and links to every sheet. Then
  Items for review, Findings, Obligations register, Mapping and gap (clause to control, with ratings by theme),
  First-line review, Action plan (with each plan's margin before its operative date), Evidence from registers,
  Checks, Questions and open items, Drafts (not sent) and Sources.
- **Impact assessment paper (Word).** The committee paper in the house section order: key figures and the result in
  brief, what the rule requires and what changed, where the firm stands, the obligations that need work, the
  first-line action plan drafts, decisions requested and lessons applied, the questions for Legal and owners, the
  clause-to-control mapping as an annex, questions to expect, open items, drafts (not sent), how the pack was
  prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, readiness by
  operative date, what Cowork did step by step, the items for review, how to read the files, the KPI this can move
  and a note the lead can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, submit a return, approve a plan, accept a risk or change a policy, control,
  register or source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Assess only the final text. Set aside a consultation draft and say so. Never mix entities or markets in one run.
- Never invent a rating, a date, an owner, a reason or a source. Mark what is not supported and name who can
  confirm it.
- Never decide applicability or give a legal interpretation: list it as a question for Legal. Only the committee
  can accept a risk that runs beyond an operative date.
- Keep customer data out of every output: cite incidents and complaints by ID. Name staff only by name and role.
- The pack is a draft until the Chief Compliance Officer approves it. Say so.
- Numbers and dates come from the scripts. Do not copy figures from an earlier paper.

## Example

**Request:** "Help me assess the impact of a regulatory change" with the sample files.

**Result** (check values for the sample, never copy them into a pack): the Operational Resilience Standard for
Insurers has 19 paragraphs across four operative dates. 7 of 17 requirements are Met, 5 Partly met and 5 Gap, and
paragraph 1.2 (branches) is a question for Legal. Paragraph 4.2 (notify a major incident within 12 hours, from
Friday 1 January 2027) is a gap: POL-02 clause 5 allows 48 hours, control CTL-131 failed its test on 9 March 2026,
2 of 3 major incidents took longer than 12 hours, and Operations rates it Met. Its latest house date, Wednesday
2 December 2026, passes before the committee on Tuesday 8 December 2026, so it needs a decision now. 6 of 7
first-line plans land by their operative date, but only 2 clear the 30-day buffer with an owner: R-09 (4.4) lands
91 days late, R-11, R-13 and R-14 sit inside the buffer and R-12 (5.3) has no owner. Exit plans are documented for
52 of 60 arrangements (87%) but for only 3 of 8 critical ones, and none is tested. Claims has not responded on 3.2.
The consultation draft of 16 March 2026 is set aside.
