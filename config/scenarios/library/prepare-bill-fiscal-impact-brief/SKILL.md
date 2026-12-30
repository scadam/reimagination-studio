---
name: prepare-bill-fiscal-impact-brief
description: |
  Prepares the impact brief and fiscal estimate on a bill for a legislative and fiscal analyst at a council or public
  body, when the bill is filed or amended. Reads the latest text and the amendments, maps each clause to the statutes,
  council policies, controls and department returns it touches, prices it for each fiscal year with recurring and
  one-off costs apart, rebuilds the earlier estimate to show what the amendments changed, and checks plan dates,
  evidence and the dates that fall before the committee. Delivers an Excel workbook of fiscal estimate workings that
  opens on a visual summary, a Word impact brief with every finding cited and the questions for the policy team, and a
  one-page web summary. Use when asked to "help me write a bill and fiscal impact brief", "prepare the fiscal impact
  brief for this bill", "what does the amended bill cost the council", "analyse the bill as amended against our
  statutes and budget" or "draft the questions for the policy team on this bill". Do NOT use for drafting legislation
  or amendments, giving a legal opinion, submitting anything to the legislature, preparing the council's budget, or a
  company's regulatory change impact assessment.
metadata:
  category: analysis
  icon: Gavel
  version: "1.0.0"
---

# Bill and fiscal impact brief

## Overview

This skill helps a legislative and fiscal analyst brief a committee on a bill. Cowork reads the rules, maps them to
evidence, checks the dates and gaps, and drafts the pack: an impact brief in which every finding is cited, the fiscal
estimate workings year by year and the questions for the policy team. The analyst stays in charge: they choose the
information and review the brief, owners answer the questions, the legal adviser settles readings of the law, and the
Director of government relations approves the brief and decides any council view. Scripts in `scripts/` do every
calculation and build every file, so no figure, date or status is typed by hand. This may be the user's first time
with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep messages
short.

## When to use

- A bill that changes the council's duties, costs or liabilities has been filed or amended in committee.
- A committee needs the brief and the fiscal estimate by its papers deadline.
- The Director asks what the amendments changed against the earlier estimate, or which dates fall before the committee.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Drafting the bill, an amendment or a submission to the legislature. The brief informs those, it does not write them.
- A legal opinion. Questions for legal advice are listed with the cost they decide, never answered.
- Preparing or changing the council's budget. The estimate shows the cost, the budget process decides funding.
- A company's regulatory change impact assessment, or several bills in one run. Run the brief once for each bill.

## Quick start

```
User: "Help me write a bill and fiscal impact brief"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/bfb-inputs/
3. Reads the rules            bfb.py load
4. Maps to evidence           bfb.py analyse
5. Checks dates and gaps      read evidence.md, write narrative.json, bfb.py check
6. Drafts the pack            bfb.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-bill-fiscal-impact-brief; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-bill-fiscal-impact-brief 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-bill-fiscal-impact-brief 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/bfb-skill/`. The references are in `$D/references/`.
2. Check that `bfb.py`, `bfb_load.py`, `bfb_analyse.py`, `bfb_evidence.py`, `bfb_build.py`, `bfb_common.py`,
   `cwkit.py` and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the analysis.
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
   - "Use the sample files": made-up data for Contoso City Council and a regional bill under review in November 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the bill and its amendments, your statutes and policy library, the budget
     and claims data, department returns and related mail, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/bfb-inputs/

- Sample files: run `python3 working/bfb-skill/bfb.py sample --out working/bfb-inputs`. Tell the user these are 14
  made-up sources that stand in for what an analyst uses when a bill is amended (the bill tracking service, the
  statutes and policy library, the control register, the ERP budget, the claims system, department returns, outside
  submissions, the analysis procedure, system exports, the last brief, Outlook and Teams), plus a guide that answers
  anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/bfb-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose. The skill also works with the four files the scenario page offers on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the rules (task "Reads the rules")

1. Run `python3 working/bfb-skill/bfb.py load --in working/bfb-inputs --work working/bfb-run`. For the user's own
   files or a search, add `--as-of <today's date, YYYY-MM-DD>`. For the sample files leave it out: the run is dated
   the working day after the newest dated item in the files.
2. Tell the user in three to five short lines what you found: the bill, the version assessed and the date it was
   amended, the stage that decides any pending amendment, the papers deadline and the committee, which file plays
   which part, and anything set aside and why (an earlier version, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Two files claim to be the latest text: ask which, then re-run load with `--version <n>`.
   - No papers deadline or committee date: ask, then re-run load with `--papers-due YYYY-MM-DD` and
     `--committee-date YYYY-MM-DD`.
   - The decider's role, only if no file names one: re-run load with `--decider "<role>"`.
   If the load ends with exit code 2, the bill text is missing: say so and stop. Never assess a summary or a press
   release in place of the text.

## Step 4: Map to evidence (task "Maps to evidence")

1. Run `python3 working/bfb-skill/bfb.py analyse --work working/bfb-run`.
2. Tell the user in one or two lines how the clauses map and what they cost, for example: "7 of 11 clauses change what
   the council does. Once in force they cost US$790,200 a year, plus US$845,000 once, against US$143,000 a year in the
   September estimate."

## Step 5: Check dates and gaps (task "Checks dates and gaps")

1. Tell the user in one or two lines what the date checks found: plans late or inside the margin, plans without an
   owner, clauses with no response, and any stage or expiry that falls before the committee.
2. Read `working/bfb-run/evidence.md` in full.
3. Write `working/bfb-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every effect, finding and answer cites its sources (S1, S2 and so on) and names the clause, input or record.
   - Keep the statuses the script gives. `references/fiscal-estimate-rules.md` explains them.
   - Say "must" or "should" as the bill does. Never price a pending amendment or reuse an earlier figure.
   - Word each question for the policy team so it can be answered, with the options the evidence shows.
   - Write five to nine questions the Director is likely to ask, with suggested answers and sources.
   - Draft one message to each person in "Drafts to write", asking for a reply by the date evidence.md gives. They
     are drafts and are never sent.
   - Cite claims by ID. Never copy claimant initials, injury details or addresses.
4. Run `python3 working/bfb-skill/bfb.py check --work working/bfb-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/bfb-skill/bfb.py build --work working/bfb-run --out working/bfb-out --preparer "<user's name>" --reviewer "<reviewer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user's name from their profile, else "Legislative and fiscal analyst". The reviewer
   is the user unless a file or the user names someone else.
2. Publish the three files in working/bfb-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/bfb-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
4. Under the card, write no more than 120 words: the cost in one sentence, the most urgent date and what needs a
   decision and from whom, which file to open first (the workbook opens on its Summary sheet), and that the web page
   is the one to share with a manager. Offer one next step, such as putting the drafts in the user's Outlook drafts
   folder (only when they work on their own data, and never sent) or re-running after the next stage of the bill.

## Output

- **Fiscal estimate workings (Excel).** Opens on a Summary sheet: key figures, the story, a bridge from the earlier
  estimate to the latest version, the clauses for review with their status, the checks, how to read the workbook and
  links to every sheet. Then Clause by clause, Findings, Fiscal estimate by year (with a chart of recurring and one-off
  cost), Costing workings (input by input), Amendments, Law and policy, Department readiness, Outside submissions,
  Budget lines, Policy questions, Checks, Questions and open items, Drafts (not sent) and Sources. Calculated cells
  keep their formulas.
- **Impact brief (Word).** Key figures and the result in brief, the bridge, the findings at a glance, what the bill
  does clause by clause, what the amendments changed, the cost by fiscal year, department readiness, what outside
  groups said, the questions for the policy team, assumptions and limits, findings in detail, questions to expect,
  open items carried from the earlier brief, drafts (not sent), how the pack was prepared, sources and approval.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the bridge, what
  Cowork did step by step, the clauses for review, how to read the files, the KPI this work moves and a note the
  analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, submit anything to the legislature, publish, approve a plan or change a policy,
  register, budget or source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Assess the latest text only. Set aside earlier versions and say so. Never price a pending amendment as adopted.
- Never invent a cost, a date, an owner, a reason or a source. Mark what is not costed or not supported and name who
  can confirm it. Report outside figures without workings and never use them in the estimate.
- Never give a legal opinion or take a political position: list the legal question and the policy questions, and let
  the decider decide.
- Keep claimants and residents out of every output: cite claims by ID. Name staff only by name and role. Never show
  an individual's pay.
- The brief is a draft until the Director of government relations approves it. Say so.
- Numbers and dates come from the scripts. Do not copy figures from an earlier brief.

## Example

**Request:** "Help me write a bill and fiscal impact brief" with the sample files.

**Result** (check values for the sample, never copy them into a brief): the Public Spaces Safety and Liability Bill,
version 3, as amended in committee on Tuesday 10 November 2026, would cost Contoso City Council US$790,200 a year once
in force (FY2029 on) and US$845,000 once, with US$1,494,700 in FY2028, against US$143,000 a year and US$85,000 once in
the September estimate on version 1, which the same inputs reproduce. Amendment A7 is decided at the report stage on
Tuesday 1 December 2026, before the papers are due on Friday 4 December, so the Director must decide the council's
view first. Clause 7 is a "should" duty with a US$760,000 reserve top-up. Public Works says 94% of repairs meet 30
days, the work orders show 88.0% (463 of 526). The inspection plan lands 62 days after clause 3 commences. Clause 6
doubles the cap in section 41 and is an upper bound of US$111,000 a year until the City Attorney advises. The register
has no owner and its quotation expires on Friday 4 December. Litware's 8% and Fabrikam's 10 to 15% have no workings.
Two of five plans are on time with an owner. Version 2 of the bill and the guide are set aside.
