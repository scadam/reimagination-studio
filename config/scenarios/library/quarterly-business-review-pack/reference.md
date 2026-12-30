# Packaged skill: quarterly-business-review-pack

Scenario page: "Help me prepare my quarterly business review pack" (Manufacturing; Key account manager).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for a quarterly business review pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Sell-in by week and SKU with net values (ERP billing or sales analysis export) | "sell-in", "sales by week", "billing export", "shipments" | Account folder in SharePoint, sales operations site | Required |
| 2 | Retailer sell-out, receipts and stock on hand by fiscal week and SKU | "POS", "sell-out", "sell-through", "inventory", "supplier portal export" | Account folder, downloaded from the retailer's supplier portal | Required |
| 3 | Retailer fiscal calendar | "fiscal calendar", "4-4-5", "retail calendar" | Supplier portal or the retailer's vendor guide | Required (calendar weeks are never used in its place) |
| 4 | Last review notes: actions, tracker status and trading terms in force | "QBR notes", "business review", "action log", "trading terms" | Account folder | Required |
| 5 | Quarter plan, last year and next quarter's plan, year-to-date totals | "joint business plan", "JBP", "plan", "YTD" | Planning team site or the account folder | Strongly advised |
| 6 | Retailer forecast (sell-out, and orders where shared) | "forecast", "CPFR", "order forecast", "publication" | Collaborative planning portal, mail attachments | Strongly advised (use the newest on or before the cutoff) |
| 7 | OTIF and fill rate, and the retailer's vendor scorecard | "OTIF", "service level", "scorecard" | Supply chain team site, supplier portal | Strongly advised |
| 8 | Promotion results and trade funding claims | "promotion results", "TPM", "claims", "funding" | Trade marketing site, supplier portal | Advised |
| 9 | Returns by SKU and quality notices | "returns", "quality notice", "QN", "defect rate" | Quality team site | Advised |
| 10 | CRM history, opportunities, quotes and contacts | "CRM export", "activities", "opportunities" | CRM export saved to the account folder | Advised |
| 11 | Receivables, payments and deductions | "AR", "receivables", "deductions", "remittance" | Credit control site | Optional |
| 12 | Deliveries with ship, must-arrive-by and receipt dates | "deliveries", "ASN", "TMS export" | Logistics site | Optional (itemises goods in transit) |
| 13 | Last review deck | "QBR deck", "business review" | Account folder | Optional (previous quarter's figures) |
| 14 | Account review standard | "key account review standard", "QBR standard", "sales policy" | Sales policy library | Advised (else the rules in qbr-rules.md) |
| 15 | Mail with the retailer and the account team | Messages about terms, claims, forecasts, markdowns, the review date | Outlook | Advised |
| 16 | Account team channel | Supply, quality, trade marketing and finance updates | Teams | Advised |

## How to search

1. Fix the window first: the retailer's fiscal quarter, from its first day to the knowledge cutoff.
2. Files: use the Microsoft 365 search tool with the retailer's name and the quarter, for example "Northwind sell-out
   Q3", "Northwind fiscal calendar", "Northwind business review Q2", "Northwind forecast", "OTIF Northwind",
   "trading terms Northwind". Prefer the newest file of each kind in the account folder. A draft or a proposal for
   next year is listed and set aside, never used as the terms in force.
3. Mail: find messages with the retailer's buyer, finance and planners and with the account team since the last
   review (search words: the retailer's name, forecast, claim, markdown, terms, promotion, review). Read each in full.
4. Teams: read the account team's channel for the same window. Keep only messages about this account.
5. Download each file into `working/qbr-inputs/` with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove, and anything that belongs to another account.

## Saving mail and messages so the scripts can read them

Write one text file for mail and one for channel messages in `working/qbr-inputs/`.

account-mail.txt, one block per message:

```
From: Kat Larsson <kat.larsson@northwindtraders.com>
Sent: Wednesday, 14 October 2026 17:10
To: Emily Braun
Subject: AR-100 markdown plan
<the message body, as written>
```

account-channel.txt, one line per message:

```
[Wed 9 Sep 2026 11:05] Pradeep Gupta (Quality engineer): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the pack quotes it. Leave out consumer details.

## If something is missing

| Missing | What to do |
|---|---|
| Sell-in or sell-out with stock | Stop. The reconciliation needs both. Ask for the missing export. |
| Fiscal calendar | Carry on only if the sell-out export has week start dates. Otherwise ask for the calendar. |
| Last review notes | Stop and ask. The commitments cannot be checked without the action list and the terms. |
| Plan | Carry on, show sell-in without a plan comparison and say so. |
| Forecast | Carry on without forecast checks and say so. |
| Scorecard, deliveries, receivables | Carry on. The analysis uses what it has and says what it could not check. |
| Standard | Use the rules in qbr-rules.md and say so. Ask for the trade investment authority if a request needs it. |
````

## references/qbr-rules.md

````markdown
# Review rules used when the account has no standard

The scripts read these values from the account review standard when one is found and say which clause they used.
When there is none, they use the defaults below and say so in the checks.

| Rule | Default | Where it shows |
|---|---|---|
| Pack due | Five business days before the review | Scope and the result card |
| Knowledge cutoff | The latest extract date in the files, unless the user gives one | Checks: later mail and messages are listed, not used |
| Calendar | Every figure on the retailer's fiscal weeks, mapped from our ISO weeks by date | Calendar check and the Weekly trend sheet |
| Stock bridge | Opening stock plus receipts minus sell-out within 1% of the units available, per SKU | Stock bridge sheet |
| Goods in transit | Sell-in minus receipts explained by goods on the road at the start and the end of the quarter | Sell-in to receipts sheet |
| Weeks of cover | Closing stock over the average weekly sell-out of the last four weeks. Band 3 to 10 weeks, under 8 for a model being replaced | Weeks of cover sheet |
| Service | 95% OTIF and 98% fill rate, by week and by fiscal period. The retailer's scorecard is shown beside ours | Supply and quality sheet |
| Returns | The return-rate target in the quality export, else 1.0% | Quality and returns sheet |
| Funding claims | Paid only for a promotion that ran and a claim received within 30 days of its end | Promotions and funding sheet |
| Prior actions | A status from evidence: Done, Partly done, In progress, Open, At risk, Not met, Contradicted, Overdue. The tracker alone is not evidence | Growth actions and commitments sheet |
| Trade investment authority | Not assumed. Ask the user when a request needs it | Findings and the approver's decisions |
| Growth actions | A value, an owner, a date and what each side commits. Proposed until both sides confirm in writing | Growth actions and commitments sheet, deck |
| Data protection | No other account's data and no consumer personal data in any output | Privacy check |
| Approval | The head of sales approves before anything goes to the retailer | Status line on every output |
````

## references/writing-the-narrative.md

````markdown
# Writing narrative.json

Start from `working/qbr-run/narrative_template.json` and save the result as `working/qbr-run/narrative.json`. Read
`evidence.md` in full first. It holds the headline figures, every finding with its facts and source locators, the
growth actions, the actions from the last review, the trading terms, stock and cover, supply and quality, and the
drafts to write. The scripts own every number and every status. You write the words around them.

Write it in two passes, one for each task. "Drafts the brief" fills `headline`, `story`, `findings`, `sections` and
`questions`. "Drafts follow-ups" fills `growth_actions`, `asks_of_retailer`, `decisions_for_approver`, `drafts`,
`manager_note` and `next_steps`. The quickest way is a short Python script that reads `analysis.json` for the numbers,
holds your wording and writes `narrative.json`.

## Rules

- Take every number from `evidence.md`, written the same way (US$7.12M, US$573K, 15.2 weeks, 95.7%). When you need a
  new figure, compute it with Python from `analysis.json`. Never do arithmetic in your head. The check rejects a
  number that is not in the evidence.
- Cite sources as [S3] or [S3, S9] after each fact in explanations, talking points, answers and the story. Use only
  the ids in `evidence.md`.
- Keep each finding's id, title and status exactly as in the template. Write `explanation` (why it matters for the
  review and what it means for the customer conversation), keep or sharpen `action`, and name `confirm_with` (a role
  or a name and role) for every finding that is not Pass or Resolved.
- A growth action is proposed until both sides confirm it in writing. Never call it agreed, and never present a note
  that says "they agreed" as an agreement.
- Name only the customer in this pack. Another account's figures and consumer details (names, phone numbers, order
  numbers) never appear, even if a source holds them.
- Address drafts to current contacts (the evidence names the current buyer). A draft to the retailer is sent only
  after the approver has approved the pack, so say so in its purpose.
- Formal British English, short full sentences, no contractions, no semicolons, no Markdown. Headings state the point
  ("Aria stock at Northwind more than doubled"), rather than a label ("Stock").
- No adjectives such as "significant" without a number. Say what is known and mark what is not.

## Fields

| Field | Content |
|---|---|
| headline | One sentence: the result that matters most for the review, with two or three figures. |
| story | Two to four sentences: performance, what the totals hide, what is at stake and what the review should agree. |
| findings[].explanation | Two or three sentences with citations: why it matters and what to say or ask at the review. |
| findings[].action | One sentence: the next step and who takes it. |
| findings[].confirm_with | Who can confirm or decide it, from the evidence (for example "Christie Cline, Credit controller"). |
| sections[] | Six slides in this order: performance, growth, stock, supply, commitments, asks. The growth actions come straight after performance, so that the review spends its time on what to agree. For each, a heading that states the point (under 90 characters) and one to three talking points with citations. The scripts add the table or chart. |
| growth_actions[].talking_point | One or two sentences to propose the action to the buyer: the value, what each side commits and the date. |
| asks_of_retailer | Up to three short asks of the customer (for example: countersign the terms letter, withdraw a claim). |
| decisions_for_approver | Up to three decisions only the approver can take (for example: support above your authority). |
| questions[] | Four to seven questions the approver or the buyer is likely to ask, each with a suggested answer and sources. Cover the stock build, the rebate, the markdown, the service scorecard and anything unsupported. |
| drafts[] | Keep id, to, subject and purpose. Write the body: greeting, two to four short paragraphs with the facts and the ask, and a sign-off with the preparer's first name. Never paste consumer data. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |
| next_steps | Two or three steps to run the review every quarter (the last one usually asks the Copilot administrator for capacity). |

## Example (a different account)

```json
{
  "id": "F3",
  "title": "Tier 1 rebate at risk: US$210K short on our plan",
  "status": "At risk",
  "explanation": "The buyer will ask where the rebate stands, because tier 1 is worth US$300K to the retailer [S4]. On our plan the year ends US$210K short and the retailer's own order forecast is lower still [S2, S7]. Agreeing a fourth-quarter order plan is the strongest growth action we can offer.",
  "action": "Agree a fourth-quarter order plan at the review and confirm the projection with commercial finance.",
  "confirm_with": "Lynne Robbins, Commercial finance manager"
}
```

Then run `python3 working/qbr-skill/qbr.py check --work working/qbr-run` and fix everything it lists.
````

## Its scripts (6): scripts/cwkit.py, scripts/make_sample_files.py, scripts/qbr.py, scripts/qbr_analyse.py, scripts/qbr_build.py, scripts/qbr_load.py

## What a good run on its sample files finds

1. Sell-in is re-cut from ISO weeks to Northwind's fiscal weeks 27 to 39 (ISO week 32 is fiscal week 27). The stock bridge closes within 0.13% for every SKU, and sell-in agrees with receipts after goods in transit: 7,287 units at the start and 9,600 units (US$437K) at the end of the quarter, itemised from the deliveries export (Pass)
2. The action tracker was last updated on 4 September: A-01 (AR-200 in 140 of 140 stores), A-02 (forecast first shared on 6 October) and A-06 (PU-320 supply plan sent on 25 September) are done although it shows them open (Resolved)
3. A-05 (payment terms from 60 to 45 days) is Done on the tracker, but Northwind has not countersigned the terms letter and the receivables ledger still shows 60 days: about US$1.08M of cash at this quarter's sell-in (Conflict)
4. Funding claim C-03 (US$24,000) is for the Volt charger multibuy P-03, which Northwind cancelled on 17 September and never ran, and Northwind deducted it on 4 November. Claims C-01 and C-02 are supported (Unsupported)
5. Total cover of 8.5 weeks hides AR-100 at 15.2 weeks (A-03 asked for under 8 by 31 October) and AR-200 at 11.4 weeks. Aria sell-in ran 59% ahead of sell-out and Northwind's Aria stock rose from 21,200 to 46,265 units (Not met)
6. Tier 2 of the volume rebate (2.5% if net sell-in reaches US$22M by 30 January 2027): US$15.63M year to date plus the US$5.80M fourth-quarter plan ends US$573K short, and Northwind's own order forecast leaves it US$1.04M short (At risk)
7. Northwind asks for US$6 a unit of markdown support on 13,340 AR-100 units (US$80,040), above the account manager's US$25,000 authority. Quality notice QN-0914 (hinge cracks, batch 26-31) must be checked first, and A-07 is due on 15 November (Needs decision)
8. The quarter's OTIF of 95.7% meets the 95% target but hides fiscal weeks 30, 31 and 36 below it, and Northwind's scorecard puts P9 at 94.7% while our measure shows 95.5% (Conflict)
9. A CRM note and a channel post say Northwind agreed to feature PU-320 in the Black Friday flyer, but the buyer wrote the same day that the flyer is not yet agreed (Unsupported)
10. Northwind's forecast of 4 November adds the new PU-330 from March 2027 at 300 units a week, and the CRM has no opportunity or quote: about US$1.23M a year (Gap)
11. The draft 2027 trading terms (a Northwind proposal) and the superseded forecast of 6 October are set aside: the pack uses the terms in force and the publication of 4 November (Pass)
12. A CRM note filed under another account and eight returns comments with consumer names, phone numbers and order numbers are kept out of every output (Pass)

## What it gives back

- QBR deck draft with sources: The result, the key figures, the growth actions straight after performance, then stock, supply, commitments and asks, with sources in the speaker notes. Presentation.
- Reconciliation workbook: Opens on a one-page summary with the stock build chart and the items for review, then every reconciliation: stock bridge, sell-in to receipts, weeks of cover, service, rebate and forecast. Workbook.
- Growth actions and commitments list: Each growth action with a value, an owner, a date and what each side commits, and every prior action and trading term with its status from the evidence. A sheet in the workbook, and Cowork shows it in the chat when asked.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
