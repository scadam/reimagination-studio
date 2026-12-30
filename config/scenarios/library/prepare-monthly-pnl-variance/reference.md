# Packaged skill: prepare-monthly-pnl-variance

Scenario page: "Help me write my monthly P&L variance commentary" (Financial services; FP&A analyst).

## SKILL.md

````markdown
---
name: prepare-monthly-pnl-variance
description: |
  Prepares the monthly P&L variance pack for an FP&A analyst. Ties the close extract out to the reported P&L, ranks
  variances against the approved budget and the materiality rule, finds the drivers in ledger detail, journals, driver
  reports and budget owner notes, and drafts commentary in which every explanation cites its source. Delivers an Excel
  workbook that opens on a visual summary, a Word commentary and a one-page web summary. Use when asked to "help me
  write my monthly P&L variance commentary", "prepare the monthly P&L variance pack", "explain this month's P&L
  against budget", "which variances are material this month" or "flag unsupported variances". Do NOT use for balance
  sheet flux analysis, building a forecast or posting journals.
metadata:
  category: analysis
  icon: DataPie
  version: "1.0.0"
---

# Monthly P&L variance pack

## Overview

This skill helps an FP&A analyst write the monthly P&L variance commentary. Cowork ties out the inputs, ranks the
variances, finds the drivers and drafts the commentary. The analyst stays in charge: they choose the information,
and the P&L reviewer approves the pack. Scripts in `scripts/` do every calculation and build every file, so no number
is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and
why in one sentence at each step, and keep messages short.

## When to use

- The ledger has closed and the commentary is due for the CFO review.
- A late journal changed the result and the pack has to be produced again.
- The reviewer asks which variances have no supported explanation.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Balance sheet or quarterly flux analysis.
- Building or changing a forecast. This skill explains actual results.
- Posting, proposing or reversing journals.

## Quick start

```
User: "Help me write my monthly P&L variance commentary"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/pnl-inputs/
3. Ties out the inputs      pnl.py load, then pnl.py analyse
4. Ranks the variances      read the items for the review
5. Finds the drivers        read evidence.md, write explanations.json, pnl.py check
6. Drafts commentary        pnl.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-monthly-pnl-variance; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-monthly-pnl-variance 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-monthly-pnl-variance 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/pnl-skill/`. The references are in `$D/references/`.
2. Check that `pnl.py`, `pnl_load.py`, `pnl_analyse.py`, `pnl_excel.py`, `pnl_word.py`, `pnl_page.py`, `pnl_common.py`,
   `cwkit.py` and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx"` works.
   If not, tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Ties out the
   inputs", "Ranks the variances", "Finds the drivers", "Drafts commentary". Move each to in progress and completed
   as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock to "I will use the files you
   attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information"):
   - "Use the sample files": made-up data for Contoso Financial Services, October 2026. Your own files are not
     touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this month's close files, budget owner emails and Teams messages.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/pnl-inputs/

- Sample files: run `python3 working/pnl-skill/pnl.py sample --out working/pnl-inputs`. Tell the user these are 13
  made-up sources that stand in for what an analyst uses at month end (ledger, planning and reporting systems, finance
  policy, treasury, risk, HR and operations reports, Outlook and Teams), plus a guide that answers anything you would
  otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/pnl-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Tie out the inputs (task "Ties out the inputs")

1. Run `python3 working/pnl-skill/pnl.py load --in working/pnl-inputs --work working/pnl-run`.
2. Tell the user in three to five short lines what you found: the period and company, which file plays which part,
   the comparator and the forecast shown alongside, the materiality rule, and anything set aside and why (a draft plan
   version, balance sheet rows, a guide file).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No approved comparator, or more than one: ask which, then re-run load with
     `--comparator "<name>" --comparator-status "Approved, confirmed by <user>"`.
   - Period unclear: ask, then re-run load with `--period YYYY-MM`.
   - No materiality rule: offer the fallback (above 50 and above 5% of budget, both) or their own rule, and pass it to
     analyse with `--amount` and `--pct`.
   - The P&L reviewer's name, only if no file names one. It goes in the approval block.
   If the ledger extract or the comparator is missing, stop and say what is needed.
4. Run `python3 working/pnl-skill/pnl.py analyse --work working/pnl-run`.
5. If it ends with exit code 2 the tie-out failed. Stop. Show the lines that do not tie and the differences, say
   what could explain them (a journal posted after the extract, an account missing from the mapping, a wrong period)
   and wait for the user. Never force the totals to agree.

## Step 4: Rank the variances (task "Ranks the variances")

The analysis lists the items for the review: lines material this month, lines material only year to date, offsetting
movements hidden inside a small net variance, journals posted after the extract, unmapped accounts and accounts with
no budget. Tell the user in one or two lines, for example: "6 of 11 lines are material this month, one more is
material year to date, and the checks found 3 further items."

## Step 5: Find the drivers (task "Finds the drivers")

1. Read `working/pnl-run/evidence.md` in full.
2. Write `working/pnl-run/explanations.json` from `explanations_template.json`, following
   `references/writing-explanations.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every driver cites its sources (S1, S2 and so on) and names the account, journal or message behind it.
   - Drivers add up to the variance. What evidence does not explain is an "unexplained" driver.
   - Status is Supported, Partly supported or Unsupported. A vague owner note is not support.
   - Say where sources disagree or an owner's note is incomplete.
   - Close or carry forward each of last month's open items.
   - Write five to nine questions the CFO is likely to ask, with suggested answers and sources.
   - Short sentences with full stops rather than semicolons and no contractions. Never write that anything was sent,
     approved or promised. The check flags all three.
3. Run `python3 working/pnl-skill/pnl.py check --work working/pnl-run` and fix everything it lists.

## Step 6: Draft the commentary and save (task "Drafts commentary")

1. Run:
   `python3 working/pnl-skill/pnl.py build --work working/pnl-run --out working/pnl-out --preparer "<user name and role>" --reviewer "<reviewer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "FP&A analyst"). The reviewer is
   the P&L reviewer named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/pnl-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/pnl-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the explanations to confirm and who
   can confirm them, which file to open first (the workbook opens on its Summary sheet), and that the web page is
   the one to share with a manager. Offer one next step, such as drafting messages to the people who need to confirm
   items (as drafts only, never sent) or re-running after a late journal.

## Output

- **Variance workbook (Excel).** Opens on a Summary sheet: key figures, the story of the month, the tie-out result,
  a bridge from budget to actual profit, the items for the review with their status, how to read the workbook and
  links to every sheet. Then Items for review, P&L vs budget (month, forecast, prior year and year to date, with a
  chart), Drivers, Questions and open items, Checks and tie-out, Account detail and Sources. Green helps profit, red
  hurts it. Calculated cells keep their formulas.
- **Commentary (Word).** Key figures, headline, material variances at a glance, what moved and why with sources,
  items found in the checks, explanations to confirm, questions to expect, open items, how the pack was prepared,
  sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, a profit bridge,
  what Cowork did step by step, the items for the review, how to read the results, the KPIs this can drive and a note
  the analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never post, propose or reverse a journal, never send a message and never change a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never use a plan or forecast version that is not approved, and say which version was set aside.
- Never force a tie-out. Stop and report the difference.
- Never invent a number, a reason or a source. Mark an explanation without evidence Unsupported and name who can
  confirm it.
- Keep pay at cost-centre level. Never show an individual's salary or bonus.
- The pack is a draft until the P&L reviewer approves it. Say so.
- Numbers come from the scripts. Do not copy figures from last month's pack.

## Example

**Request:** "Help me write my monthly P&L variance commentary" with the sample files.

**Result** (check values for the sample, never copy them into a pack): October profit before tax is 26,780, which is 4,220 below budget. Six of eleven lines are material.
The tie-out passes after two identified items: a 300 provision top-up posted after the extract and a new account
(6890) missing from the mapping. Fee income is 1,850 above budget (supported). Net interest income is 2,080 below
budget and partly supported, because Retail Banking says lending was on budget but the treasury report shows it 300
million below. Legal fees are 850 above budget and unsupported, so the General Counsel is named to confirm. A draft
Q4 forecast in the planning export was not used because it is not approved.
````

## references/finding-sources.md

````markdown
# Finding the information for the monthly P&L variance pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | General ledger close extract (trial balance by account and cost centre) | "GL extract", "trial balance", "TB", "close extract", "P&L by cost centre" | Close folder in SharePoint or Teams Files, exported from the ERP | Required |
| 2 | Approved budget and latest forecast, with version and status | "budget FY", "AOP", "forecast", "plan export", "outlook" | Close folder or the planning team's site, exported from the planning system | Required |
| 3 | Account mapping to P&L lines, with cost-centre owners | "P&L mapping", "chart of accounts mapping", "reporting hierarchy", "cost centre list" | Finance reference or controllership site | Strongly advised |
| 4 | Reported P&L (control totals) | "management accounts", "reported P&L", "flash", "management P&L" | Close folder, exported from the reporting or consolidation system | Strongly advised, needed for the tie-out |
| 5 | Journal listing and accruals schedule | "journal listing", "manual journals", "JE listing", "accruals" | Close folder | Advised |
| 6 | Finance policy: materiality, tie-out and approval rules | "materiality", "variance commentary standard", "reporting standard", "close policy" | Policy library | Advised (else the fallback rule is used and stated) |
| 7 | Last month's commentary | "variance commentary <previous month>", "CFO pack" | Close folder | Advised (open items and house style) |
| 8 | Budget owner explanations | Replies to the month's variance request | Outlook | Advised |
| 9 | Close channel or chat messages | Late journals, mapping changes, plan versions, the review date | Teams | Advised |
| 10 | Driver reports | Treasury balances and rates, credit provisions and watchlist, headcount, volumes and assets under management, project milestones, real estate events, campaign calendar | Team sites and shared folders | Optional, used as evidence |
| 11 | Close calendar and checklist | "close calendar", "close checklist" | Close folder | Optional |

## How to search

1. Fix the window first: the period being reported, from its first day to today.
2. Files: use the Microsoft 365 search tool with the period in the query, for example "trial balance October 2026",
   "GL extract October 2026", "budget FY2026", "forecast Q3 2026", "P&L mapping", "reported P&L October 2026",
   "journal listing October 2026", "materiality policy", "variance commentary September 2026". Prefer the newest file of
   each kind in the close folder. Ignore personal copies and drafts unless nothing else exists, and then say so.
3. Mail: find the request for explanations and its replies (search words: variance, explanation, commentary, the
   period, the P&L line names) sent after the month closed. Read each reply in full.
4. Teams: read the finance or close channel and chats for the same window. Keep only messages about the close.
5. Download each file into working/pnl-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Write one text file for mail and one for Teams messages in working/pnl-inputs/.

budget-owner-emails.txt, one block per message:

```
From: Nestor Wilke <nestor.wilke@contoso.com>
Sent: Wednesday, 4 November 2026 09:12
To: Elvia Atkins
Subject: RE: October variance explanations
<the message body, as written>
```

close-channel-messages.txt, one line per message:

```
[Wed 4 Nov 2026 10:15] Isaiah Langer (Treasurer): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the explanations quote it.

## If something is missing

| Missing | What to do |
|---|---|
| Ledger extract | Stop. There is nothing to analyse. Ask for it. |
| Approved comparator | Stop and ask which version is approved. Never use a draft. |
| Mapping | Carry on with accounts as lines, say so, and ask for the mapping before the pack is issued. |
| Reported P&L | Carry on, say the tie-out was not possible, and show it on the first page. |
| Materiality rule | Use the fallback (above 50 and above 5% of budget, both) and say so. |
| Explanations | Mark the line Unsupported and name the budget owner from the mapping as the person to confirm. |
````

## references/writing-explanations.md

````markdown
# Writing explanations.json

Start from working/pnl-run/explanations_template.json and save the result as working/pnl-run/explanations.json.
Read evidence.md in full first. It lists, for every line that needs an explanation, the account and cost-centre
movements, the largest journals, the matching emails and messages, the driver reports and last month's open items.

## Rules

- Take every number from evidence.md or analysis.json. When you need a new figure (a share, a difference, a sum),
  compute it with Python. Never do arithmetic in your head. The quickest way is a short Python script that reads
  analysis.json for the numbers, holds your wording, and writes explanations.json.
- Amounts are in the pack's units (for example USD thousands) without a currency sign. Signed driver amounts are
  parts of the variance (actual minus budget), so for a cost line a positive amount is an overspend.
- Each driver lists the source IDs it rests on (S1, S2 and so on) in its sources field and names, in its text, the
  account, journal ID, borrower, project or message that proves it. Put [S#] citations only in commentary and in
  answers to questions, because the files add each driver's sources for you.
- An amount that is booked but has no reason (an estimated accrual, invoices with no matter named) is a driver of
  kind "unexplained" that still cites the journal.
- Drivers add up to the variance (for a line material only year to date, to the year-to-date variance). Put what the
  evidence does not explain in a driver of kind "unexplained". The check adds one if you leave a gap.
- Never invent a reason. "Legal spend was higher" is not a reason. Say what is known and mark the rest.
- Say plainly where sources disagree (an owner says volumes were on budget, a driver report shows otherwise) or where
  a note is incomplete or out of date (it mentions 1,100 of a 1,400 provision).
- Use the line names exactly as they appear in the P&L.
- Write short, plain sentences in the user's language, with full stops rather than semicolons and no contractions.
  No adjectives such as "significant" without a number. Round driver amounts to whole units, as shown in evidence.md.
- Never write that you or Cowork sent, approved or changed anything, and avoid the words "promise" and "guarantee":
  write "said a breakdown will follow" rather than "promised a breakdown". The check flags both.

## Status

| Status | Use it when |
|---|---|
| Supported | Every driver rests on hard evidence (ledger, journal or driver report) and nothing contradicts it. |
| Partly supported | Some of the variance rests on evidence, but part is unexplained or two sources disagree. |
| Unsupported | No evidence explains the main movement. |

An unexplained remainder smaller than a tenth of the materiality amount (under 50 when the rule is 500) does not
lower the status. Mention it in the text.

For "Partly supported" and "Unsupported", fill in to_confirm (one sentence on what is not yet supported) and
confirm_with (the person, with their role, usually the budget owner from the cost-centre list).

## Driver kinds

volume, rate (price or margin), mix, timing (moves between months and reverses), one-off (will not recur),
run rate (will continue), unexplained.

## Fields

| Field | Content |
|---|---|
| headline | Three to five sentences: profit against budget and forecast, the two or three biggest drivers, what continues, and what needs confirming before the review. |
| lines[].line | The line name, as in the template. |
| lines[].summary | One or two sentences: what moved and why. |
| lines[].drivers[] | label, kind, amount, text, sources. |
| lines[].status | Supported, Partly supported or Unsupported. |
| lines[].to_confirm | One sentence, for Partly supported and Unsupported only. |
| lines[].confirm_with | Name and role, for Partly supported and Unsupported only. |
| lines[].outlook | Will it continue? Timing, one-off or run rate, and the effect on the forecast. |
| lines[].commentary | The paragraph for the commentary: what moved and by how much, why, and whether it continues, with [S#] after each fact. |
| found_items[] | Keep each title exactly as in the template. Add detail (what was found), action (what should happen next, and by whom) and sources. |
| open_items[] | Each of last month's open items: status "Closed" or "Still open", what happened, sources. |
| questions[] | Five to nine questions the CFO is likely to ask, each with a suggested answer from the evidence and its sources. Cover the trend year to date, the effect on the forecast, risks such as watchlist names, one-off against run rate, and everything unsupported. |

## Example (one line, from a different company)

```json
{
  "line": "Staff costs",
  "summary": "Overtime in the contact centre during the system cut-over, and a bonus accrual true-up. Part of the overtime is not yet explained.",
  "drivers": [
    {"label": "Contact centre overtime", "kind": "one-off", "amount": 310, "text": "Overtime claims of 310 in cost centre OP200 during the billing system cut-over week (timesheet report, owner email of 4 May).", "sources": ["S9", "S11"]},
    {"label": "Bonus accrual true-up", "kind": "one-off", "amount": 120, "text": "Journal JE-0517 raises the bonus pool estimate after the first-quarter results.", "sources": ["S6"]},
    {"label": "Overtime in other teams", "kind": "unexplained", "amount": 90, "text": "Overtime in OP300 and OP400 with no note from the budget owners.", "sources": ["S1"]}
  ],
  "status": "Partly supported",
  "to_confirm": "Why OP300 and OP400 paid 90 of overtime in April.",
  "confirm_with": "Kat Larsson, Head of Customer Operations",
  "outlook": "The cut-over overtime should not recur. The bonus true-up raises the run rate for the rest of the year.",
  "commentary": "Staff costs were 520 above budget. The billing system cut-over needed 310 of overtime in the contact centre [S9, S11], and the bonus accrual was raised by 120 after the first-quarter results [S6]. A further 90 of overtime in two other teams has no explanation yet [S1]."
}
```

Then run `python3 working/pnl-skill/pnl.py check --work working/pnl-run` and fix everything it lists.
````

## Its scripts (9): scripts/cwkit.py, scripts/make_sample_files.py, scripts/pnl.py, scripts/pnl_analyse.py, scripts/pnl_common.py, scripts/pnl_excel.py, scripts/pnl_load.py, scripts/pnl_page.py, scripts/pnl_word.py

## What a good run on its sample files finds

1. The tie-out passes only after two identified items: a 300 provision top-up posted after the 07:00 extract (JE-2026-10-0918) and a new account 6890 (120) missing from the mapping (Found in checks)
2. The draft Q4 forecast in the planning export is set aside because it is not approved (Check)
3. Net interest income is 2,080 below budget: margin about -1,708 and lending volume about -372. Retail Banking says lending was on budget, Treasury shows it 300 million below (Partly supported)
4. Fee income is 1,850 above budget: advisory fees +1,210 and a one-off 640 partnership fee with no budget (Supported)
5. Credit losses are 1,530 above budget: Wide World Importers 1,100 plus the 300 top-up, collective +130. The risk note mentions only 1,100 (Supported)
6. Technology is 1,220 above budget because cloud migration started early. It reverses in November, and last month's open item closes (Supported)
7. Legal fees are 850 above budget with a vague reply and an accrual marked only "est." Last month's legal open item stays open (Unsupported)
8. Marketing is 740 below budget because a campaign moved to November, but it is still 310 over budget year to date (Supported)
9. Trading income is material only year to date (1,600 below budget) and the Head of Markets is out of the office (Unsupported)
10. Premises looks flat (-45) but hides a 560 rent catch-up offset by a 350 tax refund and 210 of branch closures (Supported)

## What it gives back

- Variance workbook: Opens on a one-page summary with a profit bridge and the items for the review. Workbook.
- Commentary with sources: Every explanation cites its source, with questions to expect and an approval block. Document.
- What Cowork did: A one-page summary of the run and the KPIs it can move, to share with a manager. Web page.
