---
name: quarterly-business-review-pack
description: |
  Prepares the quarterly business review (QBR) pack for one key retail account. Reconciles our sell-in with the
  retailer's sell-out, receipts and stock on the retailer's fiscal calendar, checks every action and trading term from
  the last review against the evidence, finds what the totals hide and proposes growth actions with a value, an owner
  and what each side commits. Delivers a QBR deck draft with sources, a reconciliation workbook with the growth actions
  and commitments list, and a one-page web summary. Use when asked to "help me prepare my quarterly business review
  pack", "prepare the quarterly business review pack for this key retail account", "reconcile the retailer's sell-out
  with our sell-in and build the review pack", "update last quarter's review deck and check every open commitment" or
  "which growth actions should we propose at the QBR". Do NOT use for a price or terms negotiation, a review that mixes
  several retailers, demand forecasting or approving trade investment.
metadata:
  category: sales
  icon: Handshake
  version: "1.0.0"
---

# Quarterly business review pack

## Overview

This skill helps a key account manager prepare the quarterly business review with a key retail account. Cowork reads
the account, finds the context, drafts the brief and drafts the follow-ups. The account manager stays in charge: they
choose the information, the head of sales approves the pack before anything goes to the retailer, and a growth action
counts as agreed only when both sides confirm it in writing. Scripts in `scripts/` do every calculation and build every
file, so no number is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are
about to do and why in one sentence at each step, and keep messages short.

## When to use

- The retailer's fiscal quarter has closed and the QBR pack is due with the head of sales before the meeting.
- Our sell-in and the retailer's sell-out or stock disagree, and the difference must be explained before the review.
- Last quarter's actions and the trading terms in force have to be checked one by one.
- The review should end with growth actions rather than a report on the past.
- Someone wants to try the scenario with the Contoso and Northwind sample files.

## When NOT to use

- Preparing a price or trading terms negotiation. This skill uses the terms in force and sets drafts aside.
- A review that mixes several retailers. Each account has its own pack and its own confidential data.
- Forecasting demand or setting next quarter's plan.
- Approving promotions, markdowns or trade investment. Those follow their own approvals.

## Quick start

```
User: "Help me prepare my quarterly business review pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/qbr-inputs/
3. Reads the account     qbr.py load
4. Finds the context     qbr.py analyse
5. Drafts the brief      read evidence.md, write the brief in narrative.json
6. Drafts follow-ups     write the follow-ups, qbr.py check, qbr.py build, publish three files, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/quarterly-business-review-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/quarterly-business-review-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name quarterly-business-review-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/qbr-skill/`. The references are in `$D/references/`.
2. Check that `qbr.py`, `qbr_load.py`, `qbr_analyse.py`, `qbr_build.py`, `cwkit.py` and `make_sample_files.py` are
   present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is
   not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   account", "Finds the context", "Drafts the brief", "Drafts follow-ups". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If files
   or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use the files
   you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample files",
   or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the sample
   files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I use?"):
   - "Use the sample files": made-up data for Contoso Manufacturing and its retailer Northwind Traders, fiscal Q3
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the account's sell-in, sell-out and stock exports, the last review notes
     and terms, and the account mail and channel, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/qbr-inputs/

- Sample files: run `python3 working/qbr-skill/qbr.py sample --out working/qbr-inputs`. Tell the user these are 12
  made-up sources that stand in for what a key account manager uses before a review (ERP, CRM and planning exports,
  the retailer's supplier portal and forecast, supply, quality and receivables reports, the last review, the review
  standard, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the
  guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/qbr-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you use
  it.

## Step 3: Reads the account (task "Reads the account")

1. Run `python3 working/qbr-skill/qbr.py load --in working/qbr-inputs --work working/qbr-run`.
2. Tell the user in three to five short lines what you found: the customer and banner, the retailer's fiscal quarter,
   the knowledge cutoff, the review date and the pack due date, which file plays which part, and what was set aside
   and why (another banner's rows, another account's note, consumer details, a draft, anything after the cutoff).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions. The load
   output names them after "ASK THE USER". Then re-run load with the answers:
   - Customer and banner: `--customer "<retailer>, <banner> banner"`.
   - Review period: `--period-start YYYY-MM-DD --period-end YYYY-MM-DD`, the retailer's fiscal quarter, never calendar
     months.
   - Knowledge cutoff, review date or pack due date: `--cutoff`, `--review-date`, `--pack-due`.
   - The approver, only if no file names one: `--approver "<name>, Head of sales"`.
   - The account manager's trade investment authority, only when a request in the files needs it and no standard
     gives it: `--authority <amount in US dollars>`.
   When the files hold no account review standard, the scripts use `references/qbr-rules.md` and say so.
4. If load ends with exit code 2, a required source is missing (sell-in by week, the retailer's sell-out and stock, or
   the last review's actions and terms). Stop and say which file is needed.

## Step 4: Finds the context (task "Finds the context")

1. Run `python3 working/qbr-skill/qbr.py analyse --work working/qbr-run`.
2. If it ends with exit code 2, the figures do not reconcile: the stock bridge does not close within 1% of the units
   available, sell-in does not agree with receipts after goods in transit, or the weekly sell-in does not agree with
   the year-to-date totals. Stop. Show the lines that do not reconcile and the differences, say what could explain
   them (a missing week, another banner's rows, a calendar shifted by a week, cases against units) and wait for the
   user. Never adjust a figure.
3. Otherwise tell the user in two or three lines what the analysis found, for example: "Sell-in, receipts and stock
   reconcile on Northwind's fiscal weeks. The checks found 12 items: total cover hides AR-100 at 15.2 weeks, tier 2 of
   the rebate is US$573K short and Northwind's forecast adds a model we have not quoted."

## Step 5: Drafts the brief (task "Drafts the brief")

1. Read `working/qbr-run/evidence.md` in full.
2. Copy `narrative_template.json` to `narrative.json` in the same folder and write the brief, following
   `references/writing-the-narrative.md`: the headline, the story, each finding's explanation, action and who can
   confirm it, the six deck sections and the questions to expect. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every explanation, talking point and answer cites its sources as [S1] or [S2, S5].
   - Keep each finding's id, title and status. The scripts set the statuses from the evidence.
   - A note that says the retailer "agreed" is not an agreement. Say where sources disagree.
   - Never put another account's data or consumer details in any text.

## Step 6: Drafts follow-ups and save (task "Drafts follow-ups")

1. Complete `narrative.json`: a talking point for each growth action, the asks of the retailer, the decisions for the
   head of sales, the body of each draft (to current contacts only, never sent), the note for the user's manager and
   the next steps.
2. Run `python3 working/qbr-skill/qbr.py check --work working/qbr-run` and fix everything it lists.
3. Run:
   `python3 working/qbr-skill/qbr.py build --work working/qbr-run --out working/qbr-out --preparer "<user name and role>" --reviewer "<approver, if known>" --source-choice "<one sentence on the information the user chose>" --run-date <today, YYYY-MM-DD>`
   The preparer is the signed-in user (name and job title from their profile, else "Key account manager"). The
   reviewer is the approver named in the files or the user's answer, else leave it empty. With the sample files use
   `--run-date 2026-11-09`, the Monday after the knowledge cutoff, so that the dates read as they would before the
   review.
4. Publish the three files in working/qbr-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/qbr-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the item to raise first, which file to
   open first (the workbook opens on its Summary sheet, the deck is the draft for the review), and that the web page is
   the one to share with a manager. Offer one next step: to show the growth actions and commitments list in the chat
   (from the workbook sheet of that name), on the user's own data to put the drafts in their Outlook drafts folder
   (never send them), or to re-run when a newer export arrives.

## Output

- **QBR deck draft (PowerPoint).** The result, the key figures, the main chart and what needs a decision, then one
  slide each for performance, the proposed growth actions with an owner, a date and what each side commits (straight
  after performance, so that the review spends its time on what to agree), stock and cover, supply and quality,
  commitments from the last review, and the asks and decisions, then questions to expect, next steps and sources.
  Speaker notes carry the text with its citations. Marked as a draft for the head of sales.
- **Reconciliation workbook (Excel).** Opens on a Summary sheet: key figures, the story, the main chart, the items for
  review with status colours, the checks and how to read the workbook. Then the growth actions and commitments list,
  Findings, Performance by family, Weekly trend, Stock bridge, Sell-in to receipts, Weeks of cover, Supply and quality,
  Quality and returns, Promotions and funding, Rebate tracker, Forecast check, Checks, Questions and open items, Drafts
  (not sent) and Sources. Calculated cells keep their formulas.
- **What Cowork did (web page).** One page: the result, the main chart, the four steps, the items for review, how to
  read the files, the KPI this work moves and a note the user can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or share the pack, a figure or a request, never change a CRM, ERP or tracker record and
  never change a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Every figure is on the retailer's fiscal calendar. Never replace it with calendar months or ISO weeks.
- Never force a reconciliation. Stop and report the difference.
- Never use a draft, a proposal for next year or a superseded forecast, and say which version was set aside.
- Never invent a number, a reason or a source. Mark what is not supported and name who can confirm it.
- A growth action is proposed until both sides confirm it in writing. Never present a note that says the retailer
  agreed as an agreement.
- Rebate, funding and markdown amounts are amounts at stake until finance agrees them. A request above the account
  manager's authority goes to the head of sales.
- One retailer per pack. Never copy another account's data, or consumer names, phone numbers or order numbers, into
  any output.
- The pack is a draft until the head of sales approves it. Say so.

## Example

**Request:** "Help me prepare my quarterly business review pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): Northwind's fiscal Q3 2026 sell-out is
US$7.12M at retail, up 9.9% on last year, and net sell-in is US$6.58M, 3.6% above the US$6.35M plan. Sell-in, receipts
and stock reconcile on fiscal weeks 27 to 39 once 9,600 units in transit are counted. Total cover of 8.5 weeks hides
AR-100 at 15.2 weeks and AR-200 at 11.4. The tracker shows the 45-day payment terms (A-05) as done, but the letter was
never countersigned. Tier 2 of the rebate is US$573K short on our plan. Claim C-03 (US$24,000) is for a promotion that
did not run and was already deducted. Northwind asks for US$80,040 of AR-100 markdown support, above the US$25,000
authority. Its 4 November forecast adds PU-330, about US$1.23M a year, with no quote. Four growth actions are proposed.
The draft 2027 terms and the October forecast are set aside.
