---
name: prepare-cash-forecast-scenarios
description: |
  Prepares the Treasury cash forecast view for an FP&A and treasury analyst. Reads the deal extract, the actuals and
  prior forecast, the approved price curves and the business notes, builds the base, low and high price views by
  line and quarter, ties the latest month to actual cash, explains the movement against the prior forecast deal by
  deal, flags the deal lines to correct before issue (stale curves, duplicate bookings, missing settlement dates and
  currencies, margin calls, concentration) and drafts the commentary for the Group treasurer with Treasury's
  proposed view on a business case at the gate. Delivers an exceptions and corrections workbook that opens on a
  visual summary, a Word forecast view with drivers and a one-page web summary. Use when asked to "help me with my
  scenarios and cash forecast", "build this cycle's cash forecast under the price scenarios", "flag the deal lines
  to correct before the forecast is issued", "explain the cash forecast against the prior forecast" or "prepare
  Treasury's view on the business case for the gate". Do NOT use for booking or amending deals, hedging or funding
  decisions, daily cash positioning or a P&L variance commentary.
metadata:
  category: finance
  icon: DataTrending
  version: "1.0.0"
---

# Cash forecast view under price scenarios

## Overview

This skill helps an FP&A and treasury analyst issue the cash forecast view on time. Cowork reads the deal data,
builds each forecast view, flags the exceptions to correct before issue and drafts the commentary for the Group
treasurer. The analyst stays in charge: they choose the information, the desks confirm the flagged deal lines and
the Group treasurer approves the view and any gate response. Scripts in `scripts/` do every calculation and build
every file, so no figure, status or date is typed by hand. This may be the user's first time with Cowork, so be
welcoming, say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The forecast cycle has come round (monthly, or daily at quarter end) and the view is due to the Group treasurer.
- Late changes arrived in the deal data and the view has to be rebuilt and checked before issue.
- A business case reaches an investment gate and Treasury must answer prompts P1 to P4, including what the case adds
  to the cash forecast and to concentration.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Booking, amending or cancelling deals, or correcting the trading system. The skill lists corrections for the desks.
- Hedging, funding or liquidity decisions. The view informs them and the Group treasurer decides.
- Daily cash positioning from bank balances, or a P&L variance commentary.

## Quick start

```
User: "Help me with my scenarios and cash forecast"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/cashfc-inputs/
3. Reads the deal data          cashfc.py load
4. Builds each forecast view    cashfc.py analyse
5. Flags exceptions             tell the user, read evidence.md
6. Drafts commentary            write narrative.json, cashfc.py check, cashfc.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-cash-forecast-scenarios; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-cash-forecast-scenarios 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-cash-forecast-scenarios 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/cashfc-skill/`. The references are in `$D/references/`.
2. Check that `cashfc.py`, `cashfc_load.py`, `cashfc_analyse.py`, `cashfc_build.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the deal
   data", "Builds each forecast view", "Flags exceptions", "Drafts commentary". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Energy Group, a fictional energy supplier and trader, for its
     November 2026 cash forecast and a business case gate. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the deal extract, the actuals and prior forecast, the approved price
     curves, the business notes and the business case at the gate, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/cashfc-inputs/

- Sample files: run `python3 working/cashfc-skill/cashfc.py sample --out working/cashfc-inputs`. Tell the user these
  are 14 made-up sources that stand in for what a treasury analyst uses each cycle (the ETRM deal extract with the
  policy and past cases, treasury actuals, the market risk curve set and a draft set, the desks' commentary, the
  business case paper, the credit, collateral and calendar records, last cycle's view, Outlook and Teams), plus a
  guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/cashfc-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the deal data (task "Reads the deal data")

1. Run `python3 working/cashfc-skill/cashfc.py load --in working/cashfc-inputs --work working/cashfc-run`.
2. Tell the user in three to five short lines what you found: the company, the deal data date and the horizon, how
   many deal lines (live, proposed, ended), which file plays which part, the curve set and its validity, the prior
   forecast compared with, and anything set aside and why (a draft curve set, a superseded case version, a guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No deal data date: ask, then re-run load with `--as-at YYYY-MM-DD`.
   - Horizon unclear: ask, then re-run load with `--horizon "Q4 2026 to Q3 2027"` (their quarters).
   - A gate is mentioned but the case, its version, the gate deadline or the named approver is not in the files:
     ask, then re-run load with `--case`, `--case-version`, `--deadline YYYY-MM-DD` or `--approver`.
   If the load ends with exit code 2, a required source is missing (the deal data, the prior forecast or an approved
   curve set): say which one and stop. If only a draft curve set was found, ask for the approved set. Never use the
   draft.

## Step 4: Build each forecast view (task "Builds each forecast view")

1. Run `python3 working/cashfc-skill/cashfc.py analyse --work working/cashfc-run`. If no policy rule sets the
   explanation threshold, the default is a movement of more than 1.0 in any quarter. Pass the user's own value with
   `--threshold` when they give one.
2. If it ends with exit code 2, stop. Show what is wrong and wait for the user. Never force the totals to agree.
3. Tell the user in two or three lines: net cash over the horizon in the base, low and high cases against the prior
   forecast, and the tie-out of the latest month, for example: "Base net cash is 100.2 over four quarters (US dollars
   millions), 88.9 in the low price case and 114.3 in the high, against 141.4 in September. October ties out after
   one explained deferral."

## Step 5: Flag the exceptions (task "Flags exceptions")

1. Tell the user in one or two lines what must be corrected or confirmed before issue, most urgent first, for
   example: "7 items to correct or confirm: the curves expired on 31 October, one counterparty is above the 20%
   limit, one deal looks booked twice and three swaps have no settlement date."
2. Read `working/cashfc-run/evidence.md` in full. `references/forecast-method.md` explains every rule and status.

## Step 6: Draft the commentary and save (task "Drafts commentary")

1. Write `working/cashfc-run/narrative.json` from `narrative_template.json`, following
   `references/writing-commentary.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every paragraph, finding and answer cites its sources (S1, S2 and so on) and names the deal, rule or message.
   - Keep every status the script set. Say plainly where a business note disagrees with the data.
   - Treasury's view on the case is a proposal for the Group treasurer to decide. Name the policy version in force,
     the rules not met, and the closest past cases for and against.
   - Write five to nine questions the Group treasurer is likely to ask, with suggested answers and sources.
   - Close or carry forward each of last cycle's open items, with the evidence.
   - Draft a cover note to the Group treasurer, a query to each desk or team that must correct a deal line, and the
     gate cover note to the Investment Committee secretary, to go only after approval. They are never sent.
   - Never repeat a reason for a colleague's absence. Name only who covers the work and until when.
2. Run `python3 working/cashfc-skill/cashfc.py check --work working/cashfc-run` and fix everything it lists.
3. Run:
   `python3 working/cashfc-skill/cashfc.py build --work working/cashfc-run --out working/cashfc-out --preparer "<user name and role>" --reviewer "<Group treasurer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "FP&A and treasury analyst").
   The reviewer is the Group treasurer named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/cashfc-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/cashfc-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, what must be corrected before issue
   and who confirms it, the gate decision and who takes it, which file to open first (the workbook opens on its
   Summary sheet), and that the web page is the one to share with a manager. Offer one next step, such as putting
   the drafts in the user's Outlook drafts folder (only when they work on their own data, and never sent) or
   re-running when the approved curves arrive.

## Output

- **Exceptions and corrections list (Excel).** Opens on a Summary sheet: key figures, the story, net cash by quarter
  under the three scenarios against the prior forecast, the exceptions with their status, the checks, how to read
  the workbook and links to every sheet. Then Exceptions and corrections, Findings, Forecast by scenario, Drivers
  (deal by deal, with a bridge chart), Actuals tie-out, Concentration, Gate prompts P1 to P4, Past cases, Price
  curves, Deal lines, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Function forecast view with drivers (Word).** Key figures and the result in brief, the commentary for the Group
  treasurer, the scenarios, the forecast by line and its drivers, the tie-out, the exceptions to correct, Treasury's
  proposed view on the case with P1 to P4, findings in detail, questions to expect, open items, drafts (not sent),
  how the view was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the scenario
  chart, what Cowork did step by step, the items for review, how to read the files, the KPI this can move and a note
  the analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never book, amend or cancel a deal, never change a forecast or a system, never send a message and never
  submit or approve a gate response.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never use a draft curve set or a superseded policy rule, and say which was set aside. Flag an expired curve set
  as Stale rather than hiding it.
- Keep proposed deals out of the base. Never force a tie-out. Stop and report the difference.
- Never invent a number, a reason, a rating or a source. Ratings come from the credit report for the contracting
  entity. Mark a movement without evidence Unsupported and name who can confirm it.
- Keep personal details out: never repeat a reason for a colleague's absence.
- The view and the gate response are drafts until the Group treasurer approves them. Say so.
- Numbers come from the scripts. Do not copy figures from last cycle's view.

## Example

**Request:** "Help me with my scenarios and cash forecast" with the sample files.

**Result** (check values for the sample, never copy them into a view): base net cash over Q4 2026 to Q3 2027 is
100.2 (US dollars millions), 41.2 below the September forecast of 141.4, with 88.9 in the low price case and 114.3
in the high. The scenarios rest on the Q3 2026 curve set, valid only to 31 October 2026 (Stale), and the approved Q4
set arrives on Monday 30 November 2026, after the view is due on Thursday 26 November 2026. Fabrikam Energy is 21.3%
of receipts against a 20% limit (Breach). DL-4005 repeats DL-4004 and overstates payments by 5.6, hidden in a gas
purchases line that moves by less. Swaps DL-1101 to DL-1103 hold 2.0 with no settlement date and DL-3004 has no
currency. Margin calls of 3.0 are not in the forecast although the note says none are expected. Power sales fall
30.7, of which 28.8 is the Fabrikam renewal no longer assumed (Supported). Gas supply receipts fall 7.8, of which 1.6
has no reason (Partly supported). October ties out after a Northwind Traders deferral of 1.9, paid on 5 November.
For BC-2026-31 Treasury proposes approval with conditions, for the Group treasurer to decide: the contracting entity
is unrated although the case summary says BBB, the guarantee covers 30% against 50% required and the closest past
case, BC-2024-02, was declined. The 15-year tenor needs Board Risk Committee approval under policy v4.2 and the
committee meets on 15 December, after the 4 December gate, and the euro share has no hedging plan before close. The
case adds 2.3 in Q3 2027. The draft Q4 curve set and the superseded rule P-01 v4.1 are set aside, and a colleague's
reason for absence is not repeated. On the app's four files alone the base is 105.8, low 94.5 and high 119.9.
