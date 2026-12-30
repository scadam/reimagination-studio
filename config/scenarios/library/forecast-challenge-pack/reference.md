# Packaged skill: forecast-challenge-pack

Scenario page: "Help me prepare my monthly business review briefing" (Retail, consumer and hospitality; Regional CFO and finance chief of staff).

## SKILL.md

````markdown
---
name: forecast-challenge-pack
description: |
  Prepares the monthly business review (MBR) briefing for a regional CFO's finance chief of staff. Reads the approved
  forecast package, the ledger, forecast history, trade and promotion data, sales notes and last month's briefing,
  ties closed months to the ledger, tests every forecast line against the agreed materiality rules, ranks the
  exceptions by full-year value at stake and drafts the challenge questions and decision points with a source for
  every figure. Delivers a one-page MBR briefing in Word, an exception and challenge workbook that opens on a visual
  summary, and a one-page web summary. Use when asked to "help me prepare my monthly business review briefing",
  "build the forecast challenge pack for this business unit", "which forecast lines should I challenge this cycle",
  "rank the forecast exceptions by materiality" or "draft the challenge questions and decision points for the MBR".
  Do NOT use for building or changing the forecast, a customer negotiation fact base, deciding which plan version
  applies to a close, or posting journals.
metadata:
  category: finance
  icon: DataTrending
  version: "1.0.0"
---

# MBR briefing and forecast challenge pack

## Overview

This skill helps a finance chief of staff prepare the briefing for a monthly business review. Cowork reads every
source, reconciles and checks the forecast, drafts the briefing with sources and lists the open questions: the
challenge questions to ask, the decisions for the BU CFO and who answers each one. The user stays in charge: they
choose the information and review the short list, and the BU CFO decides what to challenge. Scripts in `scripts/` do
every calculation and build every file, so no figure, status or date is typed by hand. This may be the user's first
time with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep
messages short.

## When to use

- The forecast package for the cycle is approved and the business review is a few days away.
- The BU CFO wants a short list of forecast lines to challenge rather than the whole package.
- A customer, a promotion or a closed month has changed since the package was approved and the briefing has to be
  produced again.
- Someone wants to try the scenario with the Contoso Consumer Brands sample files.

## When NOT to use

- Building, changing or re-phasing the forecast. That stays with the business unit in the planning system.
- A customer negotiation fact base or negotiation briefing.
- Deciding which approved plan version applies to a close, posting journals or changing the trade system.

## Quick start

```
User: "Help me prepare my monthly business review briefing"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/fcp-inputs/
3. Reads every source        fcp.py load, then ask only what the files do not settle
4. Reconciles and checks     fcp.py analyse, then tell the user the short list and the failed checks
5. Drafts with sources       read evidence.md, write the briefing part of narrative.json
6. Lists open questions      write the questions, decisions and drafts, fcp.py check, fcp.py build, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/forecast-challenge-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/forecast-challenge-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name forecast-challenge-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/fcp-skill/`. The references are in `$D/references/`.
2. Check that `fcp.py`, `fcp_common.py`, `fcp_load.py`, `fcp_analyse.py`, `fcp_build.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   source", "Reconciles and checks", "Drafts with sources", "Lists open questions". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Consumer Brands, Beverages, October 2026 close. Your own files
     are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the approved forecast package, the ledger extract, the trade data, the
     sales notes and last month's briefing, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/fcp-inputs/

- Sample files: run `python3 working/fcp-skill/fcp.py sample --out working/fcp-inputs`. Tell the user these are 11
  made-up sources that stand in for what a finance chief of staff uses before a business review (the planning
  system's forecast package with the ledger extract, the ERP journal listing, the trade promotion system, CRM call
  notes, last month's briefing, the review agenda, Outlook and Teams, and a draft package revision that should be set
  aside), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks"
  table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/fcp-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every source (task "Reads every source")

1. Run `python3 working/fcp-skill/fcp.py load --in working/fcp-inputs --work working/fcp-run`.
2. Tell the user in three to five short lines what you found: the business unit, the cycle and the review date, the
   run date and why, which file plays which part, the rules and who confirmed them, and anything set aside and why (a
   draft package, a guide file, a duplicate) or kept out for privacy.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Review date not found: ask, then re-run load with `--review-date YYYY-MM-DD`. If the user is rehearsing an
     earlier cycle or the run date looks wrong, re-run with `--as-of YYYY-MM-DD`.
   - Which source governs closed months, when the load says it assumed the ledger: ask, then re-run with
     `--governs ledger` or `--governs package`.
   - No materiality rules: offer the common starting rule (a full-year movement of at least 5% and at least 250
     thousand, or 1,000 thousand whatever the percentage) or their own rule. Use the common rule only with their
     agreement, by adding `--common-rule` to analyse.
   If the load ends with exit code 2, the forecast package is missing: say so and stop. A draft or an emailed copy is
   not the approved package.

## Step 4: Reconcile and check (task "Reconciles and checks")

1. Run `python3 working/fcp-skill/fcp.py analyse --work working/fcp-run`. Exit code 2 means there are no rules and
   the user has not agreed to the common rule: ask, then run it again.
2. Tell the user in two or three lines how many lines were tested, how many are on the short list with the value at
   stake, and which checks failed, for example: "5 of 10 lines need a challenge or a decision, with 2,881 of
   full-year value at stake. August freight in the package differs from the ledger, which governs." The user reviews
   the short list and the BU CFO decides what to challenge. Never treat the list as final yourself.

## Step 5: Draft the briefing with sources (task "Drafts with sources")

1. Read `working/fcp-run/evidence.md` in full. `references/challenge-rules.md` explains every test, status and the
   value at stake.
2. Start `working/fcp-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-briefing.md`, and write the briefing part: the headline, the summary, the paragraph on the
   line with the largest value at stake, the drivers paragraph, one evidence line per exception and the what, why and
   action of every finding. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every paragraph, finding and evidence line cites its sources (S1, S2 and so on).
   - Keep every id, title, status and owner the analysis set. Say plainly where sources disagree, with both dates.
   - Never use figures from a draft package, and never mention anyone's pay, health or conduct. Report accuracy by
     line, never by person.

## Step 6: List the open questions and build (task "Lists open questions")

1. Add the rest of narrative.json: one challenge question per id in evidence.md (one person, the figure and the
   source, ending with a question mark), the decisions with their options and no recommendation, a note on each of
   last month's actions, three to six questions the BU CFO may ask with suggested answers, the drafts listed in
   evidence.md (never sent), the manager note and the next steps.
2. Run `python3 working/fcp-skill/fcp.py check --work working/fcp-run` and fix everything it lists.
3. Run:
   `python3 working/fcp-skill/fcp.py build --work working/fcp-run --out working/fcp-out --preparer "<user name and role>" --reviewer "<BU CFO, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Finance chief of staff"). The
   reviewer is the BU CFO named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/fcp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/fcp-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the question to ask first and who
   answers it, the decisions for the BU CFO, which file to open first (the briefing's first page is the one-page
   briefing, and the workbook opens on its Summary sheet) and that the web page is the one to share with a manager.
   Offer one next step, such as putting the drafts in the user's Outlook drafts (only when they work on their own
   data, and never sent) or running the briefing again when an answer arrives.

## Output

- **MBR briefing (Word).** Page one is the briefing: key figures, the result in brief and the value at stake by line.
  Then the findings at a glance, the challenge questions with who answers each one, the decisions for the BU CFO with
  their options, the line with the largest value at stake and its forecast history, the drivers of contribution
  against the prior cycle and the plan, last month's actions, decisions and answers, questions to expect, open items,
  drafts (not sent), how the briefing was prepared, sources and an approval block.
- **Exception and challenge workbook (Excel).** Opens on a Summary sheet: key figures, the story, the value at stake
  chart, the lines to challenge with their status, the checks, how to read the workbook and links to every sheet.
  Then Forecast exceptions, Findings, Challenge questions, Decision points, Drivers, Customers, All forecast lines,
  Accuracy history, Ledger tie-out, Promotions, Last month followed up, Rules applied, Checks, Questions and open
  items, Drafts (not sent) and Sources.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the value at stake,
  what Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  user can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change the forecast, the planning system, the trade system or the ledger, never send a message or
  post the briefing, and never approve anything.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Use only the approved package. Set aside drafts and superseded versions and say so. Where the package and the
  ledger disagree on a closed month, the ledger governs unless the user says otherwise, and the difference is flagged.
- Never invent a number, a rule, a reason or a source. Where the commentary is silent, say there is no commentary,
  mark the line as the rules require and name who can answer.
- Decisions belong to the BU CFO. Set out the options with their figures and never recommend one.
- Privacy: report accuracy by line, never by person. Never repeat a remark about anyone's pay, bonus, health or
  conduct, and keep customer contacts as roles.
- The briefing is a draft until the user reviews it and the BU CFO approves it. Say so.
- Numbers come from the scripts. Do not copy figures from last month's briefing.

## Example

**Request:** "Help me prepare my monthly business review briefing" with the sample files.

**Result** (check values for the sample, never copy them into a briefing): run date Monday 16 November 2026, the
pre-read day, because the review on Wednesday 18 November 2026 has passed. Ten forecast lines are tested and five are
on the short list, with 2,881 of full-year value at stake (US dollars thousands). Northwind net revenue is
Challenge (1,837): November and December are 12,550, 17.1% above the run rate, after six cycles forecast above
actual, with no orders until Friday 20 November and no commentary. Wide World trade spend is Challenge (380): the
holiday club event moved to January 2027 after the trade extract. Northwind trade spend is Needs decision (320 of
December funding nobody has approved). Wide World net revenue is Question (December lifts 17.0% against 8.5% last
year). Freight is Conflict: August is 793 in the package and 861.1 in the ledger, so contribution is 106,342 rather
than 106,410. 14 checks: 4 failed and 6 need a look. Seven challenge questions and three decisions. The draft v4
package and the guide are set aside and one Teams message about a person's pay is kept out. On the app's four files
alone, four lines are on the short list with 2,605 at stake.
````

## references/challenge-rules.md

````markdown
# The challenge rules, the statuses and the value at stake

The scripts apply these rules. Cowork never changes a status, but may say in the text why it thinks a status is wrong.

## Rules and where they come from

The rules come from the files (in the sample files, the package's "Rules and sources" sheet, confirmed by the BU CFO).
Where the files set only the materiality rule, the skill uses these defaults and marks them as defaults on the Rules
applied sheet.

| Rule | Default | Meaning |
|---|---|---|
| Material movement | None: ask, or the common rule with consent (5% and 250, or 1,000) | A full-year movement against the prior cycle that needs commentary |
| Explained movement | 80% | The commentary explains at least this share of a material movement |
| Closed month against the ledger | Any difference beyond rounding (0.5 thousand) | Closed months in the package must equal the ledger. The ledger governs unless the user says otherwise |
| Recurring miss | 4 of the last 6 cycles | The forecast for the next month missed in the same direction |
| Weak accuracy | Average absolute error above 10% | Over the same cycles |
| Break in trend | 15% | The remaining months against the average of the last three closed months, after one-offs the commentary documents. A one-off for an event that the evidence shows has moved out of the year no longer counts |
| Short list | 12 lines | The rest stays on the full list |

## Evidence tests

- Promotion timing: a promotion booked in the forecast months that a later sales note, mail or Teams message moves
  out of the year, or cancels, is a conflict with the forecast and with the trade extract.
- Commitments: trade spend in the forecast above the committed spend in the trade system, and a customer request for
  funding that the notes say is not agreed.
- Seasonal claims: a commentary that says a month lifts "as in earlier years" is checked against the same months last
  year. It is not supported when the forecast lift leaves more than the materiality amount above last year's lift.
- Orders: a revenue line whose notes say the customer has not ordered yet, and whose confirmation falls after the
  review date.
- Trade policy: trade spend at most the guardrail share of net revenue for each customer, and a promotion return
  below the minimum needs a reason in the promotion plan.
- Last month: each action is closed when the files show it done, overdue when its due date has passed without
  evidence, and an answer is out of date when a later note contradicts it.

## Value at stake

The part of a line's full-year forecast that the most specific evidence does not support, in the package's unit,
taken in this order: the funding of an event that moved out of the year or was cancelled, an unagreed request or the
unexplained part of a material movement, the December forecast above last year's seasonal lift, the remaining months
above the run rate, then the difference with the ledger. The effect on contribution is negative for overstated revenue
and understated cost, and positive for overstated cost.

## Ranking and statuses

Lines are ranked by value at stake, then by the number of failed tests, then unexplained before explained.

| Status | When |
|---|---|
| Challenge | A material value at stake that the evidence contradicts (a moved event) or does not support (a break in trend with no orders or commentary, or an unexplained movement) |
| Needs decision | The forecast includes something only the BU CFO can settle, such as a customer request that is not agreed |
| Conflict | The package differs from the ledger on a closed month |
| Question | A test failed below materiality, or a claim is only partly supported |
| Supported | No test failed |

Finding statuses follow the same evidence: Unsupported, Conflict, Needs decision, Partly supported, At risk (an
answer arrives after the review), Supported and Resolved.
````

## references/finding-sources.md

````markdown
# Finding the information for the MBR briefing

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move or send anything.

## What a business review briefing uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Approved forecast package: lines by customer and channel and by month, full-year forecast, prior cycle and plan, with the headline | "forecast package", "outlook", "LE", "latest estimate", "10+2", "October cycle" | Finance planning library in SharePoint, exported from the planning system | Required. A draft or an emailed copy is not the approved package |
| 2 | Ledger extract for the closed months, mapped to the forecast lines | "GL extract", "actuals", "ledger", "flash" | ERP export saved to the finance close folder, or a sheet in the package | Strongly advised. Closed months are not checked without it |
| 3 | Forecast history by cycle (each cycle's forecast for the next month and the actual) | "forecast accuracy", "forecast history", "bias report" | Finance planning library | Advised. Accuracy and recurring misses are not measured without it |
| 4 | Business unit commentary on the movements | "commentary", "bridge commentary", "movement explanations" | The package, or the finance planning library | Advised. Movements without commentary are unexplained |
| 5 | Materiality and challenge rules, with who confirmed them | "rules", "materiality", "MBR rules" | The package, or the finance policy library | Required (else the common rule, only with the user's agreement) |
| 6 | Trade and promotion data: promotions with dates, status and return, committed spend, the trade policy | "TPM extract", "promotion calendar", "trade spend", "trade policy" | Trade marketing site, exported from the trade promotion management system | Advised. Promotion timing and commitments are not checked without it |
| 7 | Sales notes from the key account leads, with open commitments | "call notes", "account notes", "sales notes" | CRM, exported to the sales site, or the key account leads' mail | Advised. Customer evidence after the extracts is missing without it |
| 8 | Last month's MBR briefing with its actions, decisions and answers | "MBR briefing", "business review pre-read", "CFO briefing" | MBR folder | Advised. Last month's actions are not followed up without it |
| 9 | Journal listing for the closed months | "journal listing", "JE report", "manual journals" | Finance close folder | Optional (explains differences with the ledger) |
| 10 | The review agenda and invitation | "MBR agenda", the calendar invitation | Outlook calendar and the MBR folder | Optional (review date, attendees, pre-read deadline) |
| 11 | Mail and Teams about the review | Funding requests, replies on open actions, controller notes | Outlook and the finance team's MBR channel | Optional |

## How to search

1. Fix the window first: from the close of the month before the review to today.
2. Files: use the Microsoft 365 search tool with the business unit and the cycle in the query, for example
   "Beverages forecast package October 2026", "Beverages ledger extract October 2026", "trade promotion extract
   November 2026", "sales notes November 2026", "MBR briefing September 2026", "MBR agenda November 2026". Prefer the
   package the BU CFO approved. Ignore personal copies and drafts unless nothing else exists, and then say so.
3. Mail: find the messages about the forecast, the customers and last month's actions sent since the close (search
   words: forecast, funding, promotion, the customer names, the action ids such as A-1). Read each one in full.
4. Teams: read the MBR or finance channel for the same window. Keep only messages about the review.
5. Download each file into working/fcp-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Saved mail can stay as .eml files. Otherwise write one text file for mail and one for Teams messages in
working/fcp-inputs/.

mail.txt, one block per message:

```
From: Alex Wilber <alex.wilber@contoso.com>
Sent: Wednesday 11 November 2026 09:32
To: Henrietta Mueller <henrietta.mueller@contoso.com>
Subject: RE: Northwind holiday funding request
<the message body, as written>
```

teams-channel.txt, one line per message:

```
[Wed 11 Nov 2026 09:40] Alex Wilber (Key account lead, grocery): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it. If a message discusses a person's pay, health or
conduct, still copy it as written: the scripts find it, keep it out of the briefing and say so.

## If something is missing

| Missing | What to do |
|---|---|
| Forecast package | Stop. There is nothing to challenge. Ask for the package the BU CFO approved for the cycle. |
| Materiality rules | Ask whether to use the common starting rule or the user's own. Never apply rules from memory. |
| Ledger extract | Carry on. Say that closed months were not checked against the ledger. |
| Forecast history | Carry on. Say that accuracy and recurring misses were not measured. |
| Trade data | Carry on. Say that promotion timing, commitments and the trade policy were not checked. |
| Sales notes | Carry on. Lines rest on the package and the ledger, and the key account leads are asked for the rest. |
| Last month's briefing | Carry on and say that last month's actions and answers were not followed up. |
| Review date | Ask for it. The run date and the due dates depend on it. |
````

## references/writing-the-briefing.md

````markdown
# Writing narrative.json

Start from working/fcp-run/narrative_template.json and save the result as working/fcp-run/narrative.json. Read
evidence.md in full first. It gives, for every line on the short list, the figures, the tests that failed, the value at
stake and how it was measured, the quotes from the sales notes, mail and Teams, the owner and the status the analysis
set. The quickest way to write the file is a short Python script that reads analysis.json for the numbers, holds your
wording and writes narrative.json.

## Rules

- Take every number from evidence.md or analysis.json. Never do arithmetic in your head. When you need a new figure,
  compute it with Python and check that it appears in the evidence. Amounts are US dollars thousands ("1,837",
  "12,550"), ledger figures keep one decimal where the evidence does ("861.1") and percentages one decimal ("17.1%").
- Keep every id, title, status, owner and source that the template gives. The analysis sets them by fixed rules (see
  references/challenge-rules.md). If you think a status is wrong, keep it and say why in the text.
- Put [S#] after each fact, using the source ids in evidence.md. Cite the file that proves the point: S1 for the
  package figures, the trade data for promotions and commitments, the sales notes, mail or Teams for what a customer
  said, last month's briefing for its actions and answers.
- Write dates in prose as "Wednesday 18 November 2026" (the weekday may be left out when the date repeats).
- A challenge question is one specific, answerable question to one person. Quote the figure and the source, say what
  the files already show, and end with a question mark (put the citation before it: "... yet [S1, S3]?"). Never
  presume the answer and never suggest a person caused a miss.
- Decisions belong to the BU CFO. Set out the decision and the options the evidence supports, with the effect of each
  in figures. Never recommend an option.
- Say plainly where sources disagree, with both figures and both dates, and which one is more recent. A trade extract
  or a briefing written before a later note is out of date on that point.
- Privacy: evidence.md lists what was kept out. Never mention anyone's pay, bonus, health or conduct, never repeat a
  personal remark from Teams or mail, and report accuracy by line, never by person.
- Never use figures from a draft or superseded package. They are not in the evidence, and `check` rejects them.
- Write short, plain sentences in formal British English, full stops rather than semicolons, no contractions, no
  Markdown, and no adjectives such as "significant" without a number.
- Nothing is sent, posted or approved by Cowork. Drafts are drafts.

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most about 300 characters: the value at stake and how many lines carry it, and the line that matters most with the reason. |
| summary | Two to four sentences: the month's result against the forecast made a month ahead, the top exception, the decisions for the BU CFO, and what is clean or arrives after the review. |
| top_paragraph | Three to five sentences on the line with the largest value at stake: the figures, the history, what the notes say, what is missing and when it arrives. |
| drivers_paragraph | Contribution against the prior cycle and the plan, which customers move it, and the effect of taking closed months at the ledger. |
| exceptions[].evidence | One line of at most 130 characters before the citation: what the evidence shows for the line. It appears on the Summary sheet. |
| findings[].what | What Cowork found, with the figures and the sources. |
| findings[].why | Why it matters for the review, in one or two sentences. |
| findings[].action | What to do before or at the review, and who does it. |
| challenge_questions[].question | The question to ask the person in "to", as above. |
| decisions[].decision | One sentence: what the BU CFO must decide and why now. |
| decisions[].options | The options from evidence.md as sentences, each with its effect in figures. |
| actions[].note | What this month's files show about each of last month's actions. |
| questions | Three to six questions the BU CFO is likely to ask you about the briefing, with a suggested answer that cites its sources. |
| drafts | For each draft in evidence.md: subject, purpose and body. Short, polite and specific, with the figures, an answer date before the review and the user's first name. Add a cc only where evidence.md names who else must act. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |
| next_steps | Two or three steps to run the briefing every month. The last one usually asks the Copilot administrator for capacity. |

## Examples

Good evidence line: "17.1% above the run rate, six over-forecasts in a row, no orders placed and no commentary [S1, S3]"

Good challenge question: "The package has Northwind at 12,550 for November and December, 17.1% above the last three
months, after six months of forecasts above actual. Which orders or events support it, given that the buyer has not
ordered yet [S1, S3]?"

Not acceptable: "Why is Northwind so high?" (no figure, no source), "Alex has padded the forecast again" (attributes a
miss to a person), "We recommend approving the funding" (recommends a decision).
````

## Its scripts (7): scripts/cwkit.py, scripts/fcp.py, scripts/fcp_analyse.py, scripts/fcp_build.py, scripts/fcp_common.py, scripts/fcp_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Northwind net revenue: November and December are 12,550, 17.1% above the trailing run rate (1,837 at stake). The line was forecast above actual in each of the last six cycles (average error 10.3%), the buyer has not ordered and the package has no commentary (Unsupported, Challenge)
2. Wide World trade spend carries 380 for the holiday club event (WW-P04), which moved to January 2027 on 10 November. The commentary, the 6 November trade extract and September's "confirmed for November" answer are out of date (Conflict, Challenge)
3. Northwind trade spend moved 720 (6.2%) against the prior cycle and the commentary explains 400. The other 320 is December funding Northwind asked for, which nobody has approved and the trade system has not committed (Needs decision)
4. Answers arrive after the review: last month's action A-1 was due on 13 November and is now expected on 25 November, and Northwind confirms its orders on Friday 20 November, after the review on Wednesday 18 November (At risk)
5. Wide World net revenue: the commentary says December lifts "as in earlier years", but the forecast lifts it 17.0% on October against 8.5% last year (276 at stake) (Partly supported, Question)
6. August freight is 793 in the package and 861.1 in the ledger, because journal JE-2026-08-0917 was posted after the August flash. The ledger governs, so full-year freight is 9,771 and contribution 106,342 (Conflict)
7. The back-to-school display NW-P03 returned 0.92 per 1.00 of funding, below the policy minimum, with no reason in the promotion plan (Partly supported)
8. Fabrikam, Fourth Coffee and marketing are in line with the run rate and the trade plan (Supported (clean pass))
9. Last month's decision D-1 was carried out (WW-P03 settled with a return of 1.05), and actions A-2 and A-3 are closed (Resolved (clean pass))
10. The draft v4 package is set aside because the BU CFO has not approved it (Check: Pass)
11. Trade spend in total moved only 3.0%, below the rule, which hides Northwind's material 6.2% (Check: Warning)
12. A Teams message about a person's bonus is kept out, and accuracy is reported by line, never by person (Check: Pass)
13. The package adds up to its approved headline, and every customer is inside the 20% trade guardrail (Northwind is highest at 18.8%) (Check: Pass)

## What it gives back

- One-page MBR briefing: Page one carries the key figures, the result in brief and the value at stake. Then the findings, the questions to ask and the decisions, each with its source. Document.
- Material driver and exception summary: Opens on a summary with the forecast lines to challenge, ranked by value at stake, then the drivers and every test. Workbook.
- Challenge questions and decision points: Written questions with figures, sources and who answers, and the decisions for the BU CFO with their options. In the briefing and the workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
