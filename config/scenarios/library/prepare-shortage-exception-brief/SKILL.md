---
name: prepare-shortage-exception-brief
description: |
  Prepares the daily shortage brief and the S&OP exceptions for a production and materials planner. Uses the newest
  supplier date for every purchase order, nets stock week by week against the work orders in the production
  schedule, finds the parts that will stop a line, ranks them by the value of customer orders at risk, tests
  alternates, other plants, supplier offers, partial builds and resequencing, and drafts the expedite requests and
  the approval request without sending them. Delivers an Excel workbook that opens on a visual summary, a Word S&OP
  exceptions summary and a one-page web summary. Use when asked to "help me with my shortage and S&OP exception
  brief", "build today's shortage brief", "which shortages will stop a line", "rank the shortages by the customer
  orders at risk", "prepare the S&OP exceptions for the supply review" or "draft the expedite requests".
  Do NOT use for running MRP, changing purchase orders, sales orders or the schedule, capacity planning or a full
  S&OP demand review, or sending messages to suppliers.
metadata:
  category: operations
  icon: VehicleTruckProfile
  version: "1.0.0"
---

# Shortage and S&OP exception brief

## Overview

This skill helps a production and materials planner catch shortages before they stop a line. Cowork reads the
planning exceptions, ranks the shortages by impact, sets out the options and drafts the expedite requests. The
planner stays in charge: they choose the information, colleagues answer the drafts, and the VP supply chain approves
any premium freight or price premium. Scripts in `scripts/` do every calculation and build every file, so no
quantity, date or amount is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what
you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- Every morning after the MRP run, to see which parts will stop a line in the coming weeks.
- Before the weekly S&OP supply review, to bring the exceptions, the options and the premium costs for decision.
- A supplier has moved a date or offered air freight and the planner needs to know what it changes.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Running MRP or changing purchase orders, sales orders or the production schedule. The skill reads only.
- Capacity planning, a full demand review or a new S&OP plan. The brief covers material exceptions.
- Sending expedite requests or approving premiums. The drafts stay drafts until people act on them.

## Quick start

```
User: "Help me with my shortage and S&OP exception brief"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/shortage-inputs/
3. Reads planning exceptions   shortage.py load
4. Ranks shortages by impact   shortage.py analyse
5. Sets out the options        read evidence.md, write narrative.json
6. Drafts expedite requests    add the drafts, shortage.py check, shortage.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-shortage-exception-brief; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-shortage-exception-brief 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-shortage-exception-brief 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/shortage-skill/`. The references are in `$D/references/`.
2. Check that `shortage.py`, `sb_load.py`, `sb_engine.py`, `sb_analyse.py`, `sb_build.py`, `sb_common.py`,
   `sb_mail.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the netting or the ranking.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads
   planning exceptions", "Ranks shortages by impact", "Sets out the options", "Drafts expedite requests". Move each
   to in progress and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Manufacturing, a fictional maker of industrial pumps, for the
     planning run of 22 November 2026 and weeks 48 to 53. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this week's MRP exception report, the supplier confirmations and mail,
     the production schedule and the open customer orders, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/shortage-inputs/

- Sample files: run `python3 working/shortage-skill/shortage.py sample --out working/shortage-inputs`. Tell the user
  these are 12 made-up sources that stand in for what a planner uses after the weekly MRP run (the ERP MRP report
  and order book, the scheduling system, the supplier portal log, Outlook, the PLM bill of materials and engineering
  register, the stock overview, the expedite log, the planning procedure, the plant's Teams channel and last week's
  S&OP summary), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If
  Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/shortage-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the planning exceptions (task "Reads planning exceptions")

1. Run `python3 working/shortage-skill/shortage.py load --in working/shortage-inputs --work working/shortage-run`.
2. Tell the user in three to five short lines what you found: the company and plant, the planning run and the
   horizon, the run date, which file plays which part, the supply review and the decider if the files give them,
   and anything set aside and why (an older confirmation log, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The run date is unclear: ask, then re-run load with `--as-of YYYY-MM-DD`.
   - No S&OP supply review date: ask when the next one is (the user may skip), then re-run load with
     `--review "YYYY-MM-DD HH:MM"`.
   - The VP supply chain's name, only if no file names one. It goes in the approval block (`--reviewer`).
   If the load ends with exit code 2, a required source is missing (the MRP exception report or the production
   schedule): say which one and stop.

## Step 4: Rank the shortages (task "Ranks shortages by impact")

1. Run `python3 working/shortage-skill/shortage.py analyse --work working/shortage-run`.
2. Tell the user in one or two lines what the ranking shows, for example: "5 of 17 parts run short and put
   US$649,700 of customer orders at risk. MRP did not flag 3 of them. Bearings rank first because A. Datum moved
   PO-4468 to 8 December."

## Step 5: Set out the options (task "Sets out the options")

1. Tell the user in one or two lines which decisions are needed and which cannot wait for the supply review, for
   example: "Six decisions are needed. Two cannot wait: the scheduler needs an answer on WO-5201 by 14:00 today, and
   Trey Research holds the air freight only until Tuesday at 12:00."
2. Read `working/shortage-run/evidence.md` in full.
3. Write `working/shortage-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on) and names the purchase order, work order or message behind it.
   - Write a note for each shortage: why it is short, the suggested option and its effect, who decides by when.
   - Keep the finding statuses. Write why each finding matters and what to do next, by whom.
   - Close or keep open each of last week's actions, with the message or record that shows it.
   - Write five to nine questions the VP supply chain is likely to ask, with suggested answers and sources.
   - Write the headline, the summary and a short note the planner can send to their manager.
   - Keep personal details out: capacity in shifts only, no employee IDs, no reasons for an absence.
   `references/planning-rules.md` explains how the dates, the netting, the ranking and the options work.

## Step 6: Draft the expedite requests and save (task "Drafts expedite requests")

1. Add the drafts to `narrative.json`, one for each line under "Drafts to write" in evidence.md: the expedite
   requests to suppliers (to go only after the VP supply chain approves any premium), the approval request to the
   VP supply chain with each deadline, the answers to colleagues and the chase to any supplier whose reply gave no
   date or quantity. They are drafts and are never sent.
2. Run `python3 working/shortage-skill/shortage.py check --work working/shortage-run` and fix everything it lists.
3. Run:
   `python3 working/shortage-skill/shortage.py build --work working/shortage-run --out working/shortage-out --preparer "<user name and role>" --reviewer "<VP supply chain, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Production and materials
   planner"). The reviewer is the VP supply chain named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/shortage-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/shortage-run/result-card.json` to render_ui unchanged. If it cannot be
   drawn, give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the decision that cannot wait and who
   takes it, which file to open first (the workbook opens on its Summary sheet), that the S&OP exceptions summary is
   for the supply review and the web page is the one to share with a manager. Offer one next step, such as putting
   the drafts in the user's Outlook drafts folder (only when they work on their own data, and never sent) or
   running the brief again when a supplier replies.

## Output

- **Shortage list with impact and options (Excel).** Opens on a Summary sheet: key figures, the story, a chart of
  the orders at risk by short part coloured by who decides, the ranked shortages with their status, the checks, how
  to read the workbook and links to every sheet. Then Shortage list, Findings, Options (every option re-run through
  the allocation), Supplier dates (MRP, portal and mail, and the date used), Customer orders, Weekly position (with
  the MRP view against the supplier dates), Work orders (plan changes since the baseline), All parts, Checks,
  Questions and open items, Drafts (not sent) and Sources.
- **S&OP exceptions summary (Word).** Key figures and the result in brief, the decisions for the supply review with
  their deadlines, the shortages ranked, the options side by side, where MRP and the suppliers disagree, demand and
  supply by pump family, inventory and service, last week's actions, findings in detail, questions to expect, open
  items, the drafts (not sent), how the brief was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the orders at
  risk by short part, what Cowork did step by step, the items for review, how to read the files, the KPI this work
  moves and a note the planner can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, place, change or cancel an order, change the schedule, approve a premium or
  change a source file or a system.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Use the newest supplier date for every purchase order and say where it came from. Never count a supplier
  statement without a date and a quantity. Set aside older confirmation logs and say so.
- Never use an alternate that is not released for the product, or a deviation that is out of date.
- Never invent a quantity, a date, a cost, a reason or a person. Mark what is not known and name who can confirm it.
- Count each customer order once and query duplicates with customer service.
- Keep personal details out of every output: capacity in shifts only, no employee IDs, no reasons for an absence.
- Premium freight and price premiums need the VP supply chain. The brief is a draft until the VP supply chain
  approves it. Say so.
- Numbers come from the scripts. Do not copy figures from last week's summary.

## Example

**Request:** "Help me with my shortage and S&OP exception brief" with the sample files.

**Result** (check values for the sample, never copy them into a brief): 5 of 17 parts run short and put US$649,700
of customer orders at risk across 7 orders, 2 with a penalty clause. MRP flagged only 2 of them. Bearings CM-BR-205
rank first: A. Datum moved PO-4468 from 27 November to 8 December, so WO-5202 on Line 3 is 180 short in week 49
(SO-7713, US$158,700), and air freight of 300 on 1 December for US$2,400 covers it. The scheduler needs an answer
on WO-5201 before 14:00 today, and the approved alternate CM-TB-195 covers the 90 terminal boxes short. Trey
Research holds air freight for 2 control panels (US$1,800) only until Tuesday 24 November at 12:00, before the
review, or SO-7731 for Alpine Ski House ships 5 working days late with a US$6,200 penalty. Seals look covered over
the horizon but are 14 short in week 50 after a partial shipment. Litware's newer mail leaves 20 motors short in
week 51, and the shutdown pushes those orders into January unless the US$960 premium is approved. SO-7716 repeats
SO-7714 and is counted once, the expired deviation DV-0412 rules out the alternate seal, a vague supplier reply is
not counted and last week's confirmation log is set aside. The premium to approve is US$5,160. With only the app's
three files, the same five shortages rank in the same order. Needs then fall at the start of each work order, the
panel air freight shortens the delay rather than removing it, and the penalties and the motor premium are not
priced.
