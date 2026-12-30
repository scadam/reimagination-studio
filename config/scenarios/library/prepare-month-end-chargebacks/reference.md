# Packaged skill: prepare-month-end-chargebacks

Scenario page: "Help me with my month-end chargebacks and close" (Engineering, construction and real estate; Property and project accountant).

## SKILL.md

````markdown
---
name: prepare-month-end-chargebacks
description: |
  Prepares the month-end chargebacks and close for a property and project accountant. Ties out the ledger, project
  and journal extracts, recalculates every chargeback (marketing levy, utilities recharge, office service charge,
  insurance recharge and project management fee) from the rule in force, ranks the errors and the variances against
  the materiality rule, checks each owner's explanation against the evidence, routes one question to the right owner
  and drafts the correcting journals and the close commentary. Delivers an Excel workbook that opens on a visual
  summary with the errors and exceptions list and the journals draft, a Word close commentary and a one-page web
  summary. Use when asked to "help me with my month-end chargebacks and close", "check this month's chargebacks
  before they are billed", "recalculate the levies and recharges from the lease rules", "draft the correcting
  journals and the close commentary" or "draft the questions to the owners". Do NOT use for posting journals,
  billing tenants, abstracting leases or reconciling the balance sheet.
metadata:
  category: finance
  icon: Calculator
  version: "1.0.0"
---

# Month-end chargebacks and close

## Overview

This skill helps a property and project accountant with the month-end chargebacks and close. Cowork ties out the
inputs, ranks the variances, finds the drivers and drafts the commentary. Along the way it recalculates every
chargeback from the rule in force, so an error that hides under the materiality threshold is caught before the
tenants are billed. The accountant stays in charge: they choose the information, owners answer the questions and
the financial controller approves the journals and the pack. Scripts in `scripts/` do every calculation and build
every file, so no number is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what
you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The month's chargeback journals are posted and the close review is coming up.
- A rate, a lease or a meter reading changed and the recharges must be checked before the tenant billing run.
- The financial controller asks which variances have no owner or no supported explanation.
- Open items need specific questions to the right owners, with the answers due before the review.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Posting, reversing or approving journals, or billing tenants. This skill drafts journals for approval.
- Abstracting leases or building the chargeback rules. It applies the rules the user supplies.
- Balance sheet reconciliations or a quarterly flux review.
- Several legal entities in one run. Run it once for each entity.

## Quick start

```
User: "Help me with my month-end chargebacks and close"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/mec-inputs/
3. Ties out the inputs      chargebacks.py load, then chargebacks.py analyse
4. Ranks the variances      read the ranked errors and exceptions
5. Finds the drivers        read evidence.md, write narrative.json, chargebacks.py check
6. Drafts commentary        chargebacks.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-month-end-chargebacks; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-month-end-chargebacks 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-month-end-chargebacks 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/mec-skill/`. The references are in `$D/references/`.
2. Check that `chargebacks.py`, `mec_common.py`, `mec_load.py`, `mec_analyse.py`, `mec_check.py`, `mec_build.py`,
   `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Ties out the
   inputs", "Ranks the variances", "Finds the drivers", "Drafts commentary". Move each to in progress and completed
   as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Properties, the October 2026 month-end close. Your own files
     are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this month's close working file, the chargeback rules, last month's
     journals, the owners' notes and the close channel, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/mec-inputs/

- Sample files: run `python3 working/mec-skill/chargebacks.py sample --out working/mec-inputs`. Tell the user these
  are 12 made-up sources that stand in for what a property accountant uses at month end (the ERP ledger, project and
  journal extracts, the policy library, the chargeback spreadsheet, the lease administration and metering exports,
  accounts payable, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use the answers
  in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/mec-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Tie out the inputs (task "Ties out the inputs")

1. Run `python3 working/mec-skill/chargebacks.py load --in working/mec-inputs --work working/mec-run`.
2. Tell the user in three to five short lines what you found: the company and the close period, which file plays
   which part, the materiality rule, the sources not supplied (their checks will say Not checked) and anything set
   aside and why (a superseded rules file, a guide, a duplicate). Say that any personal detail about a resident was
   removed on reading.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Period unclear: ask, then re-run load with `--period YYYY-MM`.
   - No materiality rule in the close policy: offer the fallback (more than 50 and more than 5 percent of budget,
     both) or their own rule, and pass it to analyse with `--amount` and `--pct`.
   - No close calendar: ask when answers are due, the tenant billing run and the close review, then re-run load with
     `--answers-due`, `--billing` and `--review` (YYYY-MM-DD).
   - The financial controller's name, only if no file names one. Pass it with `--controller "<name>"`.
   If the load ends with exit code 2, the ledger extract is missing: say what is needed and stop.
4. Run `python3 working/mec-skill/chargebacks.py analyse --work working/mec-run`.
5. If it ends with exit code 2 the ledger does not tie to its control total. Stop. Show the difference, say what
   could explain it (a journal posted after the extract, a line left out, a wrong period) and wait for the user.
   Never force the totals to agree.

## Step 4: Rank the variances (task "Ranks the variances")

The analysis ranks the errors and exceptions: chargeback errors by money, material variances without an accepted
explanation, owners away or missing, set-aside documents, covered variances, items below materiality and clean
passes (`references/chargeback-checks.md` has the rules). Tell the user in one or two lines, for example: "3
chargeback errors need 186.3 of corrections before the billing run. 7 of 24 lines are material, 4 have approved
commentary and 3 need an owner's answer."

## Step 5: Find the drivers (task "Finds the drivers")

1. Read `working/mec-run/evidence.md` in full.
2. Write `working/mec-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-commentary.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every fact cites its source (S1, S2 and so on) and names the account, journal, invoice, lease or message.
   - Keep each status unless the evidence says otherwise, and then choose only from its allowed list. A vague
     owner's note is not support. Say where a note disagrees with the ledger.
   - Draft a commentary line for each material variance without approved commentary, marked for the owner to
     confirm. Quote nothing as approved that is not.
   - Write one question per owner item, asking for a fact or a document, and one draft message per recipient with
     the date the answers are needed. Draft the summary for the financial controller with every correcting journal
     to approve. They are drafts and are never sent.
   - Write five to nine questions the financial controller is likely to ask, with suggested answers and sources.
   - Never repeat a resident's personal circumstances. Residents appear only as unit numbers.
3. Run `python3 working/mec-skill/chargebacks.py check --work working/mec-run` and fix everything it lists.

## Step 6: Draft the commentary and save (task "Drafts commentary")

1. Run:
   `python3 working/mec-skill/chargebacks.py build --work working/mec-run --out working/mec-out --preparer "<user name and role>" --reviewer "<financial controller, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Property and project
   accountant"). The reviewer is the financial controller named in the files or the user's answer, else leave it
   empty.
2. Publish the three files in working/mec-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/mec-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the journals the financial controller
   must approve and by when, who must answer which question, which file to open first (the workbook opens on its
   Summary sheet) and that the web page is the one to share with a manager. Offer one next step, such as putting the
   draft messages in the user's Outlook drafts folder (only when they work on their own data, and never sent) or
   re-running when the answers arrive.

## Output

- **Chargeback journals draft (Excel).** Opens on a Summary sheet: key figures, the story, a chart of tenant
  recoveries before and after the corrections, the errors and exceptions with their status, the checks, how to read
  the workbook and links to every sheet. Then Errors and exceptions, Findings, Journals draft (the correcting
  journals for approval), Chargeback check (every rule recalculated, with the levy by month), Variances (every line
  against budget and materiality, with its owner), Owner questions, Close commentary, Checks, Questions and open
  items, Drafts (not sent) and Sources. Calculated cells keep their formulas.
- **Close commentary (Word).** Key figures, the result in brief, the errors at a glance, the correcting journals to
  approve, the chargebacks recalculated, the commentary for every material variance (approved lines quoted, drafts
  marked), the questions to owners, findings in detail, questions to expect, open items, drafts, how the pack was
  prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the recoveries
  chart, what Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a
  note the accountant can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never post, reverse or approve a journal, never bill a tenant, never send a message and never change a
  source file, a rule or the owner directory.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Use only the rules in force. Set aside a superseded or draft rules file and say which one.
- Never force a tie-out. Stop and report the difference.
- Never invent a number, a reason, an owner or a source. Mark an explanation without evidence Unsupported and name
  who can confirm it. Address only people in the owner directory, and the financial controller.
- Keep residents' and tenants' personal circumstances out of every output. Residents appear only as unit numbers.
  Never show an individual's pay.
- The journals and the pack are drafts until the financial controller approves them. Say so.
- Numbers come from the scripts. Do not copy figures from last month's pack.

## Example

**Request:** "Help me with my month-end chargebacks and close" with the sample files.

**Result** (check values for the sample, never copy them into a pack): of 13 files, 11 sources are used and 2 set
aside (the 2025 rules, superseded on 1 July 2026, and the guide). All 7 tie-outs pass, including the control total of 34,584.
Three chargeback errors need 186.3 of corrections before the tenant billing run on Friday 6 November 2026: the
marketing levy is charged at 1.2 percent rather than 1.5 percent (29.0 for October and 89.3 for July to September,
DJ-01 and DJ-02), Litware's renewed lease L-2026-0412 dropped out of the service charge (40.0, DJ-03) and unit R-118
is counted twice in the utilities recharge (28.0, DJ-04). Tenant recoveries rise from 2,210 to 2,340.3. Office
repairs are 112 above budget and 96.0 of it is a lift modernisation invoice that the policy treats as capital
(DJ-05, needs a decision). Insurance recharges are 52 above budget and recalculate from the renewal, but account 7410
has no owner. The retail note says about 18 against a variance of 46. The office portfolio manager is away on
Thursday 5 November 2026, so the backup is asked. Four material variances have approved commentary that the evidence
agrees with, and two sentences about a resident's circumstances are kept out.
````

## references/chargeback-checks.md

````markdown
# Chargeback checks, statuses and ranking

The scripts apply these rules. Read them to explain a result, never to recalculate one by hand.

## Tie-outs (task "Ties out the inputs")

- The ledger lines add to the extract's control total. A difference stops the run (exit code 2). Never force it.
- The project cost codes add to the project accounts in the ledger.
- Last month's journals agree with the ledger's prior-month column, and this month's journals as posted agree with
  the ledger.
- The rent roll agrees with the rent lines, the meter export with the utilities cost and the invoices with the
  material repairs line.

## Recalculation from the rule in force

| Rule | Recalculation | Source data |
|---|---|---|
| Marketing levy | Rate in force for the month times retail base rent. Earlier months use the base in each journal's basis. A rate change applies from its in-force date. | Rules, ledger, prior journals |
| Project management fee | Rate times the project spend of the month. | Rules, ledger |
| Utilities recharge | Metered tenant cost plus the fee. A unit with an estimate and an actual reading is counted once. | Meter export, chargeback workbook |
| Insurance recharge | Annual premium times the share, divided by 12. | Renewal notice or the workbook |
| Office service charge | Service charge of every active office lease in the rent roll. A lease missing from the schedule is an error. | Rent roll, chargeback workbook |

A difference of more than 0.5 (thousand) is an error. Each error gets a correcting journal. Errors from earlier
months get a separate journal that names the months, as the close policy says. Capital spend found in a repairs
account gets a journal marked Needs decision: the financial controller decides.

## Materiality and coverage

A variance is material when it is more than the amount and more than the percentage of budget in the close policy
(both). A variance exactly at the amount is not material. Without a policy the fallback is more than 50 and more
than 5 percent, and the pack says so. Every material variance needs approved commentary or a question to a named
owner.

## Statuses

| Status | Meaning |
|---|---|
| Error | A chargeback does not recalculate. A correcting journal is drafted. |
| Conflict | An owner's note states a figure that differs from the ledger. |
| Needs decision | The evidence points to a decision only the financial controller can take (for example capital or repairs). |
| Owner not matched | No range in the owner directory covers the account. The financial controller names an owner. |
| Unsupported | Material, no approved commentary and no evidence. A question goes to the owner. |
| Partly supported | Evidence explains part of the variance. |
| At risk | A date is at risk, for example the owner is away when answers are due. The backup is asked. |
| Set aside | A superseded or draft document that must not be used. |
| Supported | Approved commentary, or evidence that adds up to the variance. |
| Open | Below materiality with an open item and no reason on file. |
| Not checked | The source data for a check was not supplied. |
| Pass | The check found nothing wrong. |

Cowork may change a status only to another status the template allows, with the reason in the finding text.

## Ranking

1. Chargeback errors, largest correction first.
2. Material variances without an accepted explanation, largest first.
3. Routing and dates at risk.
4. Set-aside documents.
5. Material variances with approved commentary.
6. Variances below materiality that carry an open item.
7. Checks that could not run, then clean passes and the privacy check.

## Routing

Each account goes to the owner whose directory range covers it. When the owner is away on the day answers are due,
the question goes to the backup with the owner in copy. When no range covers the account, the question goes to the
financial controller, who names an owner. Nobody outside the owner directory is addressed except the controller.
````

## references/finding-sources.md

````markdown
# Finding the information for the month-end chargebacks and close

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a property company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | General ledger extract by account with actual, budget and prior month, plus the project cost extract | "close working file", "GL extract", "trial balance", "ledger extract", "project cost report" | Close folder in SharePoint or Teams Files, exported from the ERP and the project controls system | Required |
| 2 | Chargeback rules, the agreements behind them and the close policy (materiality, corrections, capital, approvals) | "chargeback rules", "recovery rules", "lease schedule", "service charge policy", "close policy" | Finance policy library | Strongly advised (without it only the fallback materiality rule is used and no chargeback is recalculated) |
| 3 | Chargeback journals posted in earlier months, with their basis | "prior journals", "journal listing", "recharge journals" | Close folder, ERP journal listing | Advised (catch-up of earlier months) |
| 4 | Owners' notes on what moved | Replies to the month's variance request | Outlook | Advised |
| 5 | The chargeback workbook behind this month's journals | "chargeback workbook", "recharges", "levy calculation", "service charge schedule" | Close folder | Advised |
| 6 | Rent roll | "rent roll", "tenancy schedule", "lease report" | Lease administration system export | Optional (service charge and levy base) |
| 7 | Meter readings and utility costs | "meter readings", "metering export", "utility bill" | Metering system or supplier portal export | Optional (utilities recharge) |
| 8 | Insurance renewal notice | "renewal", "premium", "insurance programme" | Outlook, from group risk | Optional (insurance recharge) |
| 9 | Accounts payable invoices for the material cost lines | "AP listing", "invoice register" | ERP accounts payable export | Optional (repairs and capital) |
| 10 | Close channel messages | Late readings, owners away, account changes | Teams | Optional |
| 11 | Last month's close commentary and its open items | "close commentary <previous month>" | Close folder | Optional |

## How to search

1. Fix the window first: the close period, from its first day to today.
2. Files: use the Microsoft 365 search tool with the period in the query, for example "close working file October
   2026", "ledger extract October 2026", "chargeback rules", "chargeback workbook October 2026", "rent roll October
   2026", "meter readings October 2026", "prior journals", "close commentary September 2026". Prefer the newest file of
   each kind in the close folder. Ignore personal copies and drafts unless nothing else exists, and then say so.
3. Mail: find the owners' replies to the variance request and any renewal or tariff notices (search words: variance,
   explanation, chargeback, recharge, levy, service charge, renewal, the period). Read each reply in full.
4. Teams: read the finance close channel for the same window. Keep only messages about the close.
5. Download each file into working/mec-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save an Outlook message as an .eml file when you can. Otherwise write text files in working/mec-inputs/.

owner-notes.md, one heading per note, written as the owner's role (or name) and the date:

```
## Retail portfolio manager, 2026-11-02
<the note, as written>
```

close-channel-messages.md, one line per message:

```
[2026-11-02 09:05] Henrietta Mueller (Financial controller): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the commentary quotes it. The scripts remove any
sentence about a person's health, job or family on reading, so do not copy such detail into anything else.

## If something is missing

- No ledger extract with account, actual and budget: stop and ask for it. Nothing can be checked without it.
- No chargeback rules: say so. The variances are still ranked with the fallback materiality rule (more than 50 and
  more than 5 percent of budget), and every chargeback is marked Not checked.
- No meter readings, rent roll or renewal notice: say which chargebacks stay Not checked, and carry on.
- No owner directory: questions go to the financial controller to route, and the pack says so.
````

## references/writing-the-commentary.md

````markdown
# Writing narrative.json for the chargebacks and close pack

Cowork writes only the words. The scripts have already done every calculation, ranking and routing. Copy every
number from `evidence.md` (or `analysis.json`), never from mental arithmetic, and cite the source of every fact as
`[S1]` or `[S2, S5]`. Then run `chargebacks.py check` and fix everything it lists.

## Style

- Formal British English, full sentences, no contractions, no semicolons, no Markdown or HTML.
- Plain titles that state the point: "Marketing levy charged at 1.2 percent rather than 1.5 percent since July".
- Amounts are US dollars, thousands, as the ledger shows them: "118.3 under-recovered", "612 posted". In the headline
  and summary you may write "US$118K". Dates in prose: "Thursday 5 November 2026".
- Use "rather than" over "not X, Y". No slogans, no bold-lead bullets, no "it is not X, it is Y".
- Never say anything was sent, posted or approved by Cowork. Journals are drafts. Messages are drafts.
- Never use "guarantee", "promise" or "will definitely".
- Never repeat a resident's or tenant's personal circumstances (health, job, family). Residents appear only as unit
  numbers, such as P-1207. Never show an individual's pay.

## The fields

`headline`: one sentence, under 300 characters, the result that matters most: how many chargeback errors, the money
to correct and the date by which the financial controller must approve the journals.

`summary`: two to four short sentences that tell the story with citations: the errors and their journals, the
material variances that still need an answer and who answers, and anything set aside.

`findings`: one entry per id in the template. Keep `id`, `key` and `allowed`. Keep `status` unless the evidence says
otherwise, and then choose only from `allowed` and say why in `what`.
- `title`: keep the proposed title or sharpen it (under 140 characters).
- `what`: what was found, with the numbers and a citation for each fact. Two to four sentences.
- `why`: why it matters: money unrecovered or over-charged, the tenant billing run, the close review, the owner who
  cannot answer, or the policy rule at stake.
- `action`: the next step, naming the correcting journal (DJ-01 and so on), who approves or answers, and by when. For
  a pass, say that nothing is needed.

`commentary`: one draft line for each material variance without approved commentary, in the house style of the
approved lines: the cause first, then the effect ("The group insurance programme renewed on 1 October 2026 at a
higher premium, so insurance recharges are 52 above budget [S8]."). Where the cause is not yet known, say what is
known and what the owner must confirm. Leave `status` as Draft.

`owner_questions`: one question per id, asking for a fact or a document, as the close policy says. Name the account,
the figure and the source ("Please confirm that the estimate for unit R-118 entered on 28 October can be reversed,
as the actual reading of 141,200 kWh is in the meter export [S7]."). Keep `to` as given.

`drafts`: one message per id, never sent. Keep `to` and `cc` as given.
- Owners: greet by first name (or by role when the directory has no names), one sentence on why you are writing,
  then the questions numbered with their facts and sources, then the date the answers are needed
  ("by Thursday 5 November 2026"), then thanks and the user's first name.
- Financial controller: the errors and the correcting journals to approve before the tenant billing run (name every
  journal), the decision needed, the account with no owner and the question about it, and the questions out to
  owners with their due date.

`controller_questions`: five to nine questions the financial controller is likely to ask at the close review, each
with a suggested answer and its sources. For example: why the levy error was not caught by the variance review, how
the catch-up will be billed, whether the lift invoice is capital, who owns 7410.

`manager_note`: four or five sentences in the user's voice: what Cowork did, the result (errors caught and the money
to correct), that everything stayed in the Microsoft 365 tenant and nothing was sent or posted, and a plain request
for more Cowork capacity. Never present time saved as money.

## A finding, written well

```json
{"id": "F3", "key": "utilities", "status": "Error", "allowed": ["Error"],
 "title": "Unit R-118 counted twice in the utilities recharge",
 "what": "The utilities tab charges R-118 twice: the actual reading and an estimate of 137,992 kWh entered on 28 October, recharged at 28.0 [S5]. The meter export has one actual reading of 141,200 kWh [S7], so the recharge should be 584.0 rather than the 612 posted [S1].",
 "why": "Northwind Traders would be billed 28.0 too much in the billing run on Friday 6 November 2026, and the retail utilities variance looks larger than it is.",
 "action": "Approve DJ-04 to reverse the estimate before the billing run. The retail portfolio manager confirms by Thursday 5 November 2026."}
```
````

## Its scripts (8): scripts/chargebacks.py, scripts/cwkit.py, scripts/make_sample_files.py, scripts/mec_analyse.py, scripts/mec_build.py, scripts/mec_check.py, scripts/mec_common.py, scripts/mec_load.py

## What a good run on its sample files finds

1. The marketing levy is charged at 1.2 percent rather than 1.5 percent since 1 July 2026: October 118 against 147.0 due, July to September 351 against 440.3 due. 118.3 is under-recovered, hidden because the October variance (-29) is under the threshold of 40. The levy tab takes its rate from the 2025 rules and September's action to apply the new rate is still open. Journals DJ-01 (29.0) and DJ-02 (89.3) (Error)
2. Litware's renewed lease L-2026-0412 (from 1 October 2026) dropped out of the office service charge schedule: 40.0 not charged. Journal DJ-03 (Error)
3. Unit R-118 is counted twice in the utilities recharge (the estimate of 28 October and the actual of 2 November): 612 posted against 584.0 from the meter export, 28.0 over-charged. Journal DJ-04 (Error)
4. Office repairs are 112 above budget, the owner's note is vague, and 96.0 is a lift modernisation invoice that the close policy treats as capital. Journal DJ-05 waits for the financial controller (Needs decision)
5. Insurance recharges are 52 above budget. The renewal notice explains it and the recharge recalculates to 202.0, but account 7410 (renumbered from 7310) has no owner in the directory (Owner not matched)
6. Retail utilities recharges are 46 above budget while the owner's note says about 18. The difference of 28 is the R-118 error (Conflict)
7. The office portfolio manager is on leave from 4 to 6 November 2026, so the office questions go to the backup, Pradeep Gupta, before answers are due on Thursday 5 November 2026 (At risk)
8. The 2025 chargeback rules (levy at 1.2 percent, insurance on 7310) are superseded and set aside, although the levy tab still points at them (Set aside)
9. Four material variances have approved commentary that the evidence agrees with: Eastbridge Offices +220, turnover rent -180, retail utilities +61 and the cleaning contract +45 (Supported)
10. Below materiality and explained: Lakeshore Residences -80 (fit-out and external works) and the office service charge -60 (Litware 40 and the vacant suite 3.01) (Supported)
11. Clean passes: the project management fee (3.0 percent of 6,875) and the insurance recharge recalculate, office rent at exactly 40 above budget is not material, and all 7 tie-outs pass, including the control total of 34,584 (Pass)
12. Two sentences about a resident's personal circumstances (one note, one channel message) are removed on reading. The resident appears only as unit P-1207 (Pass)

## What it gives back

- Chargeback journals draft: Opens on a one-page summary with the recoveries before and after the corrections, then the correcting journals for approval and every chargeback recalculated. Workbook.
- Errors and exceptions list: Every error and exception ranked, with its amount, journal, owner and status. In the workbook and the document.
- Close commentary: The journals to approve, commentary for every material line with sources, questions to owners and an approval block. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
