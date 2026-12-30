# Packaged skill: prepare-cash-forecast-scenarios

Scenario page: "Help me with my scenarios and cash forecast" (Energy and utilities; FP&A and treasury analyst).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for the cash forecast view

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large energy company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Deal extract with cash by quarter (deal ID, counterparty, product, forecast line, dates, currency, rating, status, price sensitivities) | "deal data", "trade data", "cash extract", "ETRM extract", "deal lines" | Treasury forecast folder, exported from the energy trading and risk management (ETRM) system | Required |
| 2 | Actual cash by line for recent months and the prior forecast by line and quarter (by deal when available) | "actuals", "prior forecast", "cash actuals", "forecast archive" | Treasury forecast folder, from the treasury management system and the planning system | Required |
| 3 | Approved price curve set with base, low and high scenarios, issue date and validity | "price scenarios", "curve set", "forward curves", "market risk curves" | Market risk team site | Required for the scenarios |
| 4 | Business commentary on the movements, with the case summary and the assurance prompts at a gate | "business commentary", "desk notes", "forecast commentary", "case summary" | Treasury forecast folder or mail from the desks | Advised |
| 5 | Treasury policy rules with versions and effective dates, and the register of past business cases with Treasury's decisions | "Treasury policy", "policy rules", "past cases", "investment committee register" | Policy library and the investment committee site (often sheets in the deal extract) | Needed for the gate view |
| 6 | Business case paper at the gate, with its version | "business case", "BC-", "investment paper" | Gate document library | Needed for the gate view |
| 7 | Counterparty credit report (ratings, parents, limits) | "credit report", "ratings", "counterparty limits" | Credit risk site, from the credit risk system | Advised |
| 8 | Collateral and margin report (margin calls, broker statements) | "margin calls", "collateral report" | Treasury operations site, from the collateral management system | Advised |
| 9 | Treasury calendar with the cycle deadline and committee dates | "treasury calendar", "forecast cycle", "governance calendar" | Treasury SharePoint site | Advised |
| 10 | Last cycle's issued forecast view, with its open items | "cash forecast view", "forecast pack" | Treasury forecast folder | Advised |
| 11 | Mail from market risk, the desks, trading operations and the business case owner | Curve issue dates, late bookings, data fixes, guarantees and hedging | Outlook | Optional, used as evidence |
| 12 | Treasury forecast channel messages | Late changes, margin calls, cover arrangements, the review date | Teams | Optional, used as evidence |

## How to search

1. Fix the window first: the current forecast cycle, from the prior forecast's issue date to today.
2. Files: use the Microsoft 365 search tool with the cycle in the query, for example "deal data November 2026",
   "cash forecast actuals October 2026", "price scenarios curves 2026", "business commentary November 2026",
   "Treasury policy", "business case BC-", "credit report November 2026", "margin calls November 2026",
   "treasury calendar", "cash forecast view September 2026". Prefer the newest approved file of each kind. Never use
   a draft curve set or a superseded case version unless nothing else exists, and then say so.
3. Mail: search for the cycle's messages from market risk, the power and gas desks, trading operations and the
   business case owner (search words: curve set, deal data, booking, settlement date, currency, margin call,
   guarantee, hedging, the case ID). Read each message in full.
4. Teams: read the Treasury forecast channel for the same window. Keep only messages about the forecast and the gate.
5. Download each file into working/cashfc-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save mail as .eml files when the tool allows it. Otherwise write one text file for mail and one for Teams messages in
working/cashfc-inputs/.

mail-export.txt, one block per message:

```
From: Pradeep Gupta <pradeep.gupta@contoso.com>
Sent: Wednesday, 18 November 2026 09:40
To: Colin Ballinger
Subject: Q4 2026 curve set: issue date
<the message body, as written>
```

treasury-channel.txt, one line per message:

```
[Thu 19 Nov 2026 10:15] Miriam Graham (Trading operations lead): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the commentary quotes it. Leave out personal messages
that have nothing to do with the forecast.

## If something is missing

| Missing | What to do |
|---|---|
| Deal extract | Stop. There is nothing to forecast. Ask for it. |
| Prior forecast | Stop and ask for it. The view cannot be explained without it. |
| Actuals for the latest closed month | Carry on, say the tie-out was not possible, and show it on the first page. |
| Approved curve set | Stop and ask market risk for the approved set. Never use a draft set. An expired approved set is used and flagged as Stale. |
| Business commentary | Carry on. Every material movement is Unsupported until the desk confirms it, and the desk head is named. |
| Policy rules or past cases | Carry on with the forecast. Say the gate view cannot be proposed until the policy in force is supplied. |
| Credit, margin or calendar records | Carry on and say which checks could not be made (ratings, margin calls not yet in the forecast, the dates the view depends on). |
````

## references/forecast-method.md

````markdown
# How the scripts build the cash forecast view

Read this to explain a figure or a status to the user. The scripts apply these rules. Never change a status by hand.

## Units and signs

- Every amount is converted to US dollars millions. Extracts in thousands or whole dollars are scaled, and payments
  are made negative when a source shows them as positive amounts with a direction column.
- Quarters run over the horizon in the deal extract (for example Q4 2026 to Q3 2027), or the one given with
  `--horizon`.

## The three views

- Base: the cash of every live deal by forecast line and quarter, plus carried lines. A carried line has no deals
  behind it (for example collateral and margin) and is held at the prior forecast's amount.
- Proposed deals stay out of the base. They are shown only as the business case's addition. Matured and cancelled
  deals are left out. Cash with no settlement date sits in no quarter and is listed as an exception.
- Low and high: each index-linked deal is re-priced with its sensitivities. The change in a quarter is the power
  sensitivity times the change in the power price, plus the gas sensitivity times the change in the gas price, both
  from the curve set's low or high scenario against its base. Where a deal or a case earns part of its cash in euros,
  that share also moves with the exchange rate scenario. Fixed-price deals and carried lines do not move.
- The curve set must be approved. A draft set is set aside. An approved set used after its "valid until" date is
  Stale: the scenarios are still shown, flagged as indicative until an approved set replaces them.

## Drivers against the prior forecast

- When the prior forecast is available by deal, each deal's movement is classed as a deal that ended, a renewal no
  longer assumed, a new booking, index prices, a reason named in the business notes, or not explained.
- When the prior forecast is by line only, the movement is split only where a deal ends in the horizon, and the
  check says so.
- The explanation threshold is the policy rule on forecast movements (for example "more than 1 in any quarter"), or
  1.0 when no rule is found, or the value given with `--threshold`.
- Line status: Carried, Below threshold (no quarter moves by more than the threshold), Supported (the unexplained
  part is below 0.5), Partly supported (some of the movement is explained) or Unsupported (none is).
- A business note is compared with the data: the amounts it quotes must agree with the movement it describes.

## Tie-out of the latest closed month

- Each line's actual cash is compared with what the prior forecast expected for that month. A line agrees within
  0.5. A larger difference is Tied out when the notes explain it and a later receipt settles it, Explained when the
  notes explain it but no receipt is in the files yet, and Not explained otherwise (Unsupported in the findings).

## Exceptions and their order

Stale curves and limit breaches come first, then the items that change the view before it is issued (by the cash at
stake: duplicate bookings, missing settlement dates or currencies, margin calls not in the forecast, movements without
a reason), then the gate, then items that are explained or tied out. Each exception names who confirms it.

## Concentration

- Each counterparty's share of forecast receipts over the four quarters is computed in every scenario.
- Breach: above the policy limit in the base case. Watch: within the limit in the base case but within one point of
  it, or above it, in another scenario. Within limit: otherwise.

## The business case at the gate (prompts P1 to P4)

- Only policy rules in force are applied. A superseded version of a rule is set aside and named.
- Each rule is tested against the case: tenor against the tenor rule, an unrated counterparty against the support
  required, revenue in more than one currency against the hedging rule, and the case's share of receipts in the low
  case against the concentration limit. The rating comes from the credit report for the contracting entity, never
  from the case summary.
- Past cases are ranked by similarity: same asset class (3), related asset class (1), same structure (2), same tenor
  (2) or both above 10 years (1), two currencies (1), unrated counterparty (2), no guarantee (1), and the same
  condition as an unmet rule (2 each). Each past case supports, supports with conditions or opposes, and the policy
  version it was decided under is shown.
- The script proposes a view (for example approve with conditions) with the status Needs decision. Only the Group
  treasurer decides, and governance dates after the gate deadline are flagged At risk.
````

## references/writing-commentary.md

````markdown
# Writing narrative.json

Cowork writes only the words of the cash forecast view. The scripts have already built every view, check, status and
number. Copy `narrative_template.json` to `narrative.json`, fill in every field from `evidence.md`, then run
`cashfc.py check` and fix everything it lists.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure (a sum, a difference, a
  share), compute it in Python and say how. Never do arithmetic in your head and never round differently.
- Money is in US dollars millions. Write "US$41.2M" in prose, or "41.2" in a sentence that already says "US dollars
  millions". Say "payments rise by US$5.6M" rather than writing a minus sign in prose.
- Cite sources as [S1] or [S2, S4] after the fact they support. Every paragraph, finding, response and answer cites
  at least one source.
- Keep every status the script set (Stale, Breach, Ask the desk, Needs decision, Conflict, At risk, Not met,
  Explained, Partly supported, Supported, Tied out, Pass). A status is never softened in the text.
- Never invent a reason, a date, an owner or a source. A note that says "lower index prices" explains only the deals
  that are index-linked. Say what is not explained and who can confirm it.
- Say plainly where sources disagree: a business note against the data, a rating in a case summary against the credit
  report, a note that says "no margin calls" against the collateral report.
- Treasury's view on a business case is a proposal until the Group treasurer approves it. Write "Treasury proposes"
  and "for the Group treasurer to decide". Never write that the case is approved, declined or agreed.
- A parent guarantee is a term of the case. Never write that Cowork or Treasury guarantees or commits to anything.
- Name the policy version in force and say when a superseded rule was set aside. Name the past case closest to this
  one, whether it supports or opposes the view, and why.
- Personal details stay out. When a message gives a reason for a colleague's absence, name only who covers the work
  and until when. Never repeat or hint at the reason.
- Write short, plain sentences in formal British English. No contractions, no semicolons, no Markdown. Use dates like
  "Thursday 26 November 2026".
- Nothing has been sent, corrected or approved. Write drafts as drafts and decisions as requests.

## Fields

| Field | What to write |
|---|---|
| `headline` | One sentence, at most about 300 characters: base net cash over the horizon against the prior forecast, and what must happen before the view is issued. |
| `summary` | Two to four sentences that tell the story: the view, the scenarios, the items to correct and the gate, with citations. |
| `commentary` | Three to six paragraphs for the Group treasurer, in this order: the view and what changed against the prior forecast, the price scenarios and how far to rely on them, what must be corrected or confirmed before issue, Treasury's proposed view on the case at the gate, and the dates. Each paragraph cites its sources. |
| `sections.scenarios` | Two to four sentences under the scenario table: net cash in each case, the curve set used and its validity. |
| `sections.drivers` | Two to four sentences under the forecast by line: which lines moved, the deal behind each movement and what is not explained. |
| `sections.tieout` | Two or three sentences on the latest month's actual cash against the forecast, and any difference with its explanation and the receipt that settles it. |
| `sections.exceptions` | Two to four sentences on the items to correct or confirm, most urgent first, with the cash at stake. |
| `sections.gate` | Two to four sentences on the case: the policy version in force, the rules not met, the closest past cases for and against, and the dates. |
| `findings.F*` | For each finding: `what` (the facts with numbers and citations), `why` (why it matters to the Group treasurer), `action` (what to do next, who confirms it and by when). Keep `title` and `status`. A clean pass still gets a short `what` and `why`, and `action` may be "No action needed." |
| `gate.view` | One or two sentences: Treasury's proposed view on the case and its conditions, for the Group treasurer to decide. |
| `gate.prompts.P1` to `P4` | `response`: two or three sentences with citations, giving the test against the rule in force and the precedent. `condition`: the condition Treasury would attach, or empty when the rule is met. |
| `questions` | Five to nine questions the Group treasurer is likely to ask, each with a suggested answer and its sources. |
| `open_items` | Last cycle's items: keep `item`, set `status` to Closed, Carried forward or Open and write a `note` that says why, with the evidence. |
| `new_actions` | New actions this cycle, each with an `owner` (name and role) and a `due` date (YYYY-MM-DD) no later than the date the view or the gate needs it. |
| `drafts` | At least: a cover note to the Group treasurer with the view, a query to each desk or team that must correct or confirm a deal line, and the gate cover note to the Investment Committee secretary, to go only after the Group treasurer approves. Fill in `to`, `cc`, `subject`, `purpose` and `body`. Bodies start "Hello <first name>," and end with the user's first name. |
| `manager_note` | Four or five sentences in the user's voice, at most about 120 words: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never show time saved as money. |

## Example (one finding and one draft, from a different cycle)

```json
"F3": {
  "title": "DL-2207 looks like a second booking of DL-2206 and adds 3.2 of payments",
  "status": "Ask the desk",
  "what": "DL-2207 has the same counterparty, dates and amounts as DL-2206, 0.8 a quarter for four quarters [S1]. It was booked on 12 August 2026, the day trading operations listed a rebooking [S11].",
  "why": "If it is a second booking, payments are overstated by US$3.2M and the gas purchases line hides it, because index prices lift the line by almost as much [S1].",
  "action": "Ask the gas desk to confirm or cancel DL-2207 before the view is issued on Thursday 27 August 2026."
}
```

```json
{
  "to": "Nestor Wilke",
  "cc": "Miriam Graham",
  "subject": "August cash forecast: please confirm DL-2207 before Thursday",
  "purpose": "Confirm or cancel a possible second booking before the view is issued",
  "body": "Hello Nestor,\n\nThe August deal data holds DL-2207, which has the same counterparty, dates and amounts as DL-2206. If it is a second booking, the forecast overstates payments by US$3.2M.\n\nCould you confirm whether DL-2207 should stand by Wednesday 26 August 2026, so the view can be issued on Thursday?\n\nThank you,\nColin"
}
```
````

## Its scripts (6): scripts/cashfc.py, scripts/cashfc_analyse.py, scripts/cashfc_build.py, scripts/cashfc_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. The price scenarios rest on the Q3 2026 curve set, valid only until 31 October 2026. The approved Q4 set arrives on Monday 30 November 2026, after the view is due on Thursday 26 November 2026 (Stale)
2. A draft Q4 2026 curve set sits in the folder and is not used (Set aside)
3. Rule P-01 v4.1 (Board approval above 12 years) was superseded, so policy v4.2 applies: above 10 years needs Board Risk Committee approval and a hedging plan (Set aside, P2 rule test Not met)
4. Fabrikam Energy is 21.3% of forecast receipts against the 20% limit, spread over three deals. Northwind Traders is within the limit at 19.1% but reaches 21.2% in the high price case (Breach, Watch)
5. DL-4005 repeats DL-4004 (Wide World Importers, same dates and amounts) and adds 5.6 of payments, hidden in a gas purchases line whose total moves by less (Ask the desk)
6. Margin calls of 3.0 (Woodgrove Bank 1.8, VanArsdel Clearing 1.2) are not in the forecast, although the business note says no new margin calls are expected (Explained (timing))
7. The case summary says the counterparty is rated BBB, but the contracting entity is not rated (BBB is the parent) (Conflict)
8. Prompt P1: the guarantee under discussion covers 30% of the exposure against 50% required, and the closest past case, BC-2024-02, was declined (Needs decision)
9. The Board Risk Committee meets on 15 December 2026, after the gate on 4 December 2026 (At risk)
10. The euro share of the fee (40%) has no hedging plan before financial close (Not met)
11. Gas supply receipts fall 7.8, of which 1.6 on the fixed-price deal DL-3002 has no reason (Partly supported)
12. Power sales fall 30.7, of which 28.8 is the Fabrikam Energy renewal no longer assumed (Supported)
13. October gas supply receipts were 1.9 below the forecast, and the Northwind Traders deferral was paid on 5 November 2026 (Tied out)
14. Swaps DL-1101 to DL-1103 hold 2.0 with no settlement date, and DL-3004 has no currency (Ask the desk)
15. A Teams message gives a colleague's reason for leave. The pack names only who covers the work and until when (Privacy check passed)
16. The case adds 2.3 in Q3 2027 and Proseware Renewables stays at 0.9% of receipts in the low case (Pass)

## What it gives back

- Function forecast view with drivers: The commentary for the treasurer, the three scenarios, the forecast by line and its drivers, the tie-out, the exceptions and Treasury's proposed view on the gate. Document.
- Exceptions and corrections list: Opens on a one-page summary with the scenario chart and the items to correct before issue, each with its cash effect and who confirms it. Workbook.
- Commentary for the treasurer: Written into the forecast view, with a cover note and the queries to the desks as drafts that are never sent. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
