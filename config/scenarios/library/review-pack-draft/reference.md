# Packaged skill: review-pack-draft

Scenario page: "Help me with my monthly group finance and planning review pack" (Manufacturing; FP&A manager).

## SKILL.md

````markdown
---
name: review-pack-draft
description: |
  Prepares the monthly group finance and planning review pack for an FP&A manager. Ties plant and division results
  to the consolidation control totals, confirms the approved plan version for the month, separates exchange rates
  and posted one-offs, checks every figure and claim in the controllers' commentary, ranks the issues for review by
  exception, and drafts challenge questions for division heads and queries to controllers that are never sent.
  Delivers a reconciliation workbook that opens on a visual summary, a Word review pack with the commentary as
  submitted and a source for every figure, and a one-page web summary. Use when asked to "help me with my monthly
  group finance and planning review pack", "draft our monthly review pack", "put the division pages into our house
  template", "check the division commentary against the approved plan", "list the issues for the review" or
  "reconcile the plant results to the control totals". Do NOT use for board or investor reporting, building or
  approving a forecast, changing a plan version or posting journals.
metadata:
  category: finance
  icon: DocumentEdit
  version: "1.0.0"
---

# Monthly group finance and planning review pack

## Overview

This skill helps an FP&A manager turn the month's plant and division files into the group review pack. Cowork reads
every source, reconciles and checks the figures, drafts the pack with a source for every figure, and lists the open
questions. The FP&A manager stays in charge: they choose the information, the head of management planning reviews
the pack by exception, and the chief financial officer decides. Scripts in `scripts/` do every calculation and build
every file, so no number is retyped by hand. This may be the user's first time with Cowork, so be welcoming, say
what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The ledger is locked, the commentary is in (or late) and the pack is due for the review with the head of
  management planning.
- A late commentary or a corrected extract arrived and the pack has to be drafted again.
- The reviewer wants the ranked issues list before reading the pack.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Board or investor reporting, which follows its own template and sign-off.
- Building, reviewing or approving a forecast. The pack shows the latest forecast as submitted.
- Changing a plan version, the ledger or a mapping, or posting, parking or reversing a journal.

## Quick start

```
User: "Help me with my monthly group finance and planning review pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/rpd-inputs/
3. Reads every source          rpd.py load
4. Reconciles and checks       rpd.py analyse
5. Drafts with sources         read evidence.md, write narrative.json
6. Lists open questions        finish narrative.json, rpd.py check, rpd.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/review-pack-draft; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/review-pack-draft 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name review-pack-draft 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/rpd-skill/`. The references are in `$D/references/`.
2. Check that `rpd.py`, `rpd_load.py`, `rpd_analyse.py`, `rpd_findings.py`, `rpd_build.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page:
   "Reads every source", "Reconciles and checks", "Drafts with sources", "Lists open questions".
   Move each to in progress and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Manufacturing, October 2026 close. Your own files are not
     touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this month's plant results, the plan versions, the division
     commentary, last month's pack and the close messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/rpd-inputs/

- Sample files: run `python3 working/rpd-skill/rpd.py sample --out working/rpd-inputs`. Tell the user these are 14
  made-up sources that stand in for what an FP&A manager uses after the close (the ledger extract with its maps,
  control totals, rates, calendar, tracker and one-off register, the planning export, last month's pack, the
  division commentary, the journal listing, the plan approval minutes, the reporting manual, an HR support schedule,
  Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If
  Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/rpd-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose. The four files on the scenario page (plant results, plan and KPIs, last month's pack and the
  division commentary) are enough on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every source (task "Reads every source")

1. Run `python3 working/rpd-skill/rpd.py load --in working/rpd-inputs --work working/rpd-run`.
2. Tell the user in three to five short lines what you found: the company and the month, which file plays which
   part, the plan versions in the register, the materiality rule and where it comes from, and anything set aside and
   why (a draft outlook, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No approved plan version for the month, or more than one: ask which, then re-run load with
     `--plan-version "<version>"`.
   - Month unclear: ask, then re-run load with `--period YYYY-MM`.
   - No house rules: offer the fallback (above 250 and above 5% of plan, both) or their own rule, and pass it to
     analyse with `--amount` and `--pct`.
   - The names of the head of management planning and the chief financial officer, only if no file names them. The
     roles are fine if the user prefers. They go in the approval block.
   If load ends with exit code 2, a required source is missing (the ledger extract, the plan, the profit centre map
   or the account map): say which one and stop.

## Step 4: Reconcile and check (task "Reconciles and checks")

1. Run `python3 working/rpd-skill/rpd.py analyse --work working/rpd-run`.
2. If it ends with exit code 2, stop. Either the division results do not agree with the consolidation control
   totals and no identified item explains why, or no approved plan applies to the month. Show the differences, say
   what could explain them (a journal after the extract, a profit centre missing from the map, a wrong month) and
   wait for the user. Never force the totals to agree.
3. Tell the user in one or two lines what the checks found, for example: "All divisions tie to the control totals
   after 2 identified items. V2 is the approved plan, but one commentary and the variance template still use V1, and
   one one-off has no posted journal."

## Step 5: Draft with sources (task "Drafts with sources")

1. Read `working/rpd-run/evidence.md` in full.
2. Write `working/rpd-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-narrative.md`. In this step write the headline, the summary, the group, bridge, division,
   KPI and forecast paragraphs and every finding. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on) and names the sheet, journal, paragraph or message behind it.
   - Keep the proposed status of each issue unless the evidence says otherwise, and choose only from its allowed
     list. `references/review-pack-rules.md` has the rules.
   - Never rewrite a controller's commentary. The pack shows it word for word. Say how it checks out beside it.
   - Say where sources disagree and which figure the pack uses.

## Step 6: List the open questions and save (task "Lists open questions")

1. Add to narrative.json the challenge questions for the division heads, four to eight questions the chief financial
   officer or the head of management planning is likely to ask (with suggested answers and sources), the controller
   queries as drafts (one per controller with an issue, each asking for a reply before the pack review), and the
   manager note. Drafts are never sent.
2. Run `python3 working/rpd-skill/rpd.py check --work working/rpd-run` and fix everything it lists.
3. Run:
   `python3 working/rpd-skill/rpd.py build --work working/rpd-run --out working/rpd-out --preparer "<user name and role>" --reviewer "<head of management planning, if known>" --decider "<chief financial officer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "FP&A manager"). Leave reviewer
   and decider empty when no file or answer names them.
4. Publish the three files in working/rpd-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/rpd-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the issues that need a reply before the
   pack review and who owns them, which file to open first (the workbook opens on its Summary sheet), and that the
   head of management planning reviews the pack by exception before it goes to the chief financial officer. Offer one
   next step, such as putting the controller queries in the user's Outlook drafts (only when they work on their own
   data, and never sent) or drafting the pack again when the late commentary arrives.

## Output

- **Reconciliation workbook (Excel).** Opens on a Summary sheet: key figures, the story of the month, the bridge
  from plan to actual EBIT, the issues for the review with their status, the checks, how to read the workbook and
  links to every sheet. Then Issues for the review, Findings, Reconciliation (every division and measure against the
  control totals), Variance by division, Plan versions, Template check (the variance template against the approved plan), Commentary check, Challenge
  questions, Forecast, Plant KPIs, Ledger detail, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Review pack (Word).** Key figures and the result in brief, the bridge, the issues at a glance, the group and
  segment summary, the bridge with exchange rates and one-offs on their own lines, a page for each division with its
  commentary word for word and what the check found, plant KPIs, the forecast as submitted, challenge questions for
  division heads, missing items and version stamps, the house rules applied, the findings in detail, questions to
  expect, open items, drafts (not sent), how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the EBIT bridge,
  what Cowork did step by step, the issues for the review, how to read the files, the KPI this work moves and a note
  the FP&A manager can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or submit anything, never change the ledger, a plan version, a mapping or a source
  file, and never post, park or reverse a journal.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Compare only with the approved plan version for the month. Set aside drafts, outlooks and full-year-only versions,
  and say which.
- Never force a tie-out. Stop and report the difference.
- Never rewrite, shorten or correct a controller's commentary. Show it as submitted and raise a query.
- Never invent a number, a reason or a source. Mark what is not supported and name who can confirm it. A one-off
  without a posted journal stays Unsupported.
- Keep restructuring and pay at site level. Never show an employee ID, an individual amount or a personal reason for
  a delay.
- The pack is a draft. The head of management planning reviews it by exception and the chief financial officer
  decides. Cowork makes no business decision. Say so.
- Numbers come from the scripts. Do not copy figures from last month's pack. State what is missing rather than
  leaving a blank that could be read as zero.

## Example

**Request:** "Help me with my monthly group finance and planning review pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): October group EBIT is 8,844 against 9,050
in the revised plan V2, 206 below plan (2.3%). Revenue is 59,522, 322 above plan, but exchange rates add 389, so at
plan rates revenue is 67 below. All 24 control totals agree after two identified items: DOC-2610-021 (1,150) was in
the extract twice, and new profit centre PC-3301 (revenue 212) is not in the map and needs a mapping decision.
Industrial Drives EBIT is 430 below plan (15.6%), the only material division variance, and it is partly
supported: Cedar on-time delivery of 90.8% agrees with the KPI report, but the 300 warranty provision release is
parked (PK-2610-0014) rather than posted, so it is unsupported. The Flow Systems commentary and the variance
template use the superseded annual budget V1: against V2 Flow Systems revenue is 380 above plan rather than 970
below. The Aftermarket Services commentary was due on 6 November and is expected on 11 November, the day of the
pack review. The Industrial Drives forecast 10+2 cuts full-year EBIT to 28,600, 2,400 below plan, and both of
September's issues are overdue. The Elm restructuring provision of 180 is posted and agrees with the HR support
total, and the draft 9+3 outlook is set aside. On the four files of the scenario page alone the same 11 issues are
found, with 16 control totals tied.
````

## references/finding-sources.md

````markdown
# Finding the information for the monthly group review pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large group uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | General ledger extract for the month, by company code, profit centre and account, with local and group amounts | "ledger extract", "GL export", "plant results", "trial balance by profit centre" | Close folder in SharePoint or Teams Files, exported from the ERP | Required |
| 2 | Profit centre map (plant, division, segment) and account map (management line) | "profit center map", "PC master data", "reporting hierarchy", "account mapping" | The same workbook as the extract, or the controllership site | Required |
| 3 | Plan by division and line for the month, with the plan version register and its approvals | "plan export", "revised plan", "budget FY", "plan versions", "AOP" | Planning library, exported from the planning system | Required |
| 4 | Consolidation control totals by division, segment and group | "control totals", "consolidation report", "management P&L" | Close folder, from the consolidation system | Strongly advised, needed for the tie-out |
| 5 | Last month's approved review pack, with its house rules, issues list and version stamps | "review pack <previous month>", "group pack", "monthly review" | Close folder or document management | Strongly advised (house rules and open issues) |
| 6 | Division commentary submitted by the controllers for the month | "division commentary", "controller commentary", "flash commentary" | Close folder | Strongly advised (else every division page says "Commentary not received") |
| 7 | Treasury rates: average, closing and plan rates | "FX rates", "treasury rates" | Treasury site or the extract workbook | Advised (needed to separate the exchange-rate effect) |
| 8 | One-off register and the journal listing, posted and parked | "one-off register", "non-recurring items", "journal listing", "parked documents" | Close folder | Advised (a one-off is shown only with a posted journal) |
| 9 | Close calendar and commentary tracker | "close calendar", "commentary tracker", "close checklist" | Close folder | Advised (due dates and what is late) |
| 10 | Forecast submissions and the plant KPI report | "forecast 10+2", "outlook", "plant KPIs", "operations scorecard" | Planning library and plant reporting | Advised |
| 11 | Approval minutes for the plan version, and the management reporting manual | "Executive Committee minutes", "reporting manual", "plan version policy" | Board and committee site, policy library | Optional, used as evidence |
| 12 | Mail from controllers and management planning about the close | Replies about the commentary, the plan basis, delays and one-offs | Outlook | Optional, used as evidence |
| 13 | The FP&A close channel | Extract problems, mapping changes, rates, forecast status, what the CFO wants to see | Teams | Optional, used as evidence |
| 14 | Support schedules behind provisions (for example an HR extract for a restructuring) | "provision support", "restructuring schedule" | Close folder or HR operations | Optional. Personal data: only the total is used |

## How to search

1. Fix the window first: the month being reported, from its first day to today.
2. Files: use the Microsoft 365 search tool with the month in the query, for example "ledger extract October 2026",
   "plant results October 2026", "control totals October 2026", "plan versions FY2026", "revised plan", "division
   commentary October 2026", "review pack September 2026", "journal listing October 2026", "close calendar",
   "reporting manual". Prefer the newest file of each kind in the close folder. Ignore personal copies, drafts and
   outlooks unless nothing else exists, and then say so.
3. Mail: find messages about the month's commentary, the plan basis, delays and one-offs sent after the month end
   (search words: commentary, plan basis, revised plan, one-off, provision, the division names). Read each in full.
4. Teams: read the FP&A or close channel for the same window. Keep only messages about the close.
5. Download each file into working/rpd-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each mail message as an .eml file when the tool allows it. Otherwise write one text file for mail and one for
Teams messages in working/rpd-inputs/.

controller-mail.txt, one block per message:

```
From: Nestor Wilke <nestor.wilke@contoso.com>
Sent: Friday, 6 November 2026 16:20
To: Lynne Robbins
Subject: Flow Systems October commentary
<the message body, as written>
```

close-channel-messages.txt, one line per message:

```
[Thu 5 Nov 2026 15:10] Christie Cline (General ledger lead): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it, because the pack quotes it. The scripts withhold any
personal reason given for a delay, so never paraphrase one into the pack yourself.

## If something is missing

| Missing | What to do |
|---|---|
| Ledger extract, plan, profit centre map or account map | Stop. The load step names what is missing. Ask for it. |
| Plan version register | Carry on with the only plan in the files, say so, and ask the user to confirm it is the approved version for the month. |
| Control totals | Carry on, say the tie-out was not possible, and show it on the first page. |
| Commentary | Build the division pages with "Commentary not received" and draft a query to each controller. |
| Last month's pack | Use the fallback materiality rule (above 250 and above 5% of plan, both) and say so. |
| Rates | Show the variances without the exchange-rate split and say so. |
| Journal listing | One-offs are checked against the ledger only. A one-off with no journal in the ledger stays Unsupported. |
````

## references/review-pack-rules.md

````markdown
# Rules the scripts apply to the review pack

The scripts apply these rules. Read them to explain a result to the user, to choose a status in narrative.json, or
to answer a question about the method. The house rules in last month's pack and the reporting manual come first.
Where the files hold no rule, the fallback below is used and the pack says so.

## 1. Plan version

1. The plan for the month is the latest version in the plan version register that is approved, phased by month,
   and whose effective first close is on or before the month.
2. A version replaced by a later approved version is superseded from the later version's effective close.
3. Drafts, outlooks and versions phased for the full year only are never used as the monthly plan. They are set
   aside with a note.
4. Approval evidence is quoted from the register, the approval minutes, the reporting manual and mail from
   management planning.
5. Every line of the variance template and every plan figure in the commentary is compared with the approved plan.
   A figure that matches another version is labelled "Wrong plan" and names that version.
6. If the files hold no register, the only plan in the files is used, marked "approval to confirm", and the user is
   asked to confirm it. `--plan-version` overrides the choice when the user names the version.

## 2. Tie-out to the consolidation control totals

1. Every ledger line is mapped to a plant, division and segment (profit centre map) and to a management line
   (account map).
2. A line repeated with the same document, account, profit centre and amounts is left out once and reported.
3. A profit centre missing from the map is placed in the division whose control total needs it, and reported for a
   mapping decision. It is never placed silently.
4. Revenue, gross margin, operating expenses and EBIT by division, segment and group must agree with the control
   totals within 1 after these identified items. An unexplained difference stops the run (exit code 2). Never force
   the totals to agree.

## 3. Variances, exchange rates and one-offs

1. Variance is actual minus plan for revenue, gross margin and EBIT, and plan minus actual for cost lines, so
   favourable is positive.
2. A division variance is material when it is above 250 and above 5% of plan, both tests, unless the house rules say
   otherwise. `--amount` and `--pct` change the rule when the user gives another.
3. The exchange-rate effect of a line is its group amount at the average rate less its local amount at the plan
   rate. Lines of posted one-offs are left out of it.
4. A one-off is shown on its own line only when its journal is posted in the month. A one-off with a parked or
   missing journal is not in the month's figures, so a commentary that relies on it is Unsupported.
5. The operating variance is what remains: the EBIT variance less the exchange-rate effect and posted one-offs.
6. Bridge amounts are rounded to whole thousands so that the parts add up to the total (largest remainder). The
   workbook keeps full precision.

## 4. Commentary check

Every number in each controller's commentary is traced to the evidence. Figures stated against a plan are checked
against the ledger and the approved plan. KPI figures are checked against the plant KPI report. One-offs are checked
against the register, the ledger and the journal listing.

| Claim status | Meaning |
|---|---|
| Agrees | The stated actual and plan agree with the ledger and the approved plan, or the KPI with the report. |
| Wrong plan | The actual agrees, but the plan figure belongs to another version or to the stale template. |
| Actual differs, Plan differs | The stated figure agrees with no source. |
| Unsupported | A one-off or a derived figure with no posted journal or ledger evidence behind it. |
| Not received | The commentary has not arrived. The page says "Commentary not received" and gives the expected date. |

The commentary is shown word for word as submitted. Finance never edits it. Disagreements go into a query to the
controller.

## 5. Issue statuses

| Status | Use it when |
|---|---|
| Conflict | Two sources disagree and the pack must not repeat the wrong one (a comparison on a superseded plan). |
| Supported | Ledger, journal, register or report evidence supports it, and nothing contradicts it. |
| Partly supported | Part of the explanation rests on evidence and part does not. |
| Unsupported | No evidence supports the claim, for example a one-off with no posted journal. |
| At risk | An input is late and its owner has given a date that is still to come. |
| Missing | An input is late and has no date, or its date has passed. |
| Needs decision | Someone named must decide: a mapping, a forecast, a correction. |
| Overdue | An action from last month's pack is past its due date with no evidence of closure. |
| Resolved | The scripts dealt with it and the reason is documented (for example a repeated extract line). |

## 6. Ranking

Issues are ranked by what changes the pack most: comparisons on the wrong plan, material variances and their
support, unsupported one-offs, missing inputs, forecast and mapping decisions, overdue actions, then resolved and
supported items. Within a kind, the larger amount comes first.

## 7. Privacy

1. Pay and restructuring costs are reported at site level. Only the total of a support schedule is used. Employee
   IDs and individual amounts never leave the scripts.
2. A personal reason given for a delay is withheld when the messages are read and is never repeated. The pack gives
   the expected date only.

## 8. Calendar and versions

Business days are counted from the month end, Monday to Friday. The pack is stamped with its draft version, the
snapshot of the actuals, the plan version and the forecast status. Missing items are listed by name, never left
blank, so that a blank is never read as zero.
````

## references/writing-the-narrative.md

````markdown
# Writing narrative.json

Start from working/rpd-run/narrative_template.json and save the result as working/rpd-run/narrative.json. Read
evidence.md in full first. It holds the group and division results against the approved plan, the bridge, the plan
version evidence, the tie-out, every commentary claim with its check, the one-offs, the forecast, the calendar, last
month's issues, the messages and, under "Findings to write up", the facts for every issue.

## Rules

- Take every number from evidence.md or analysis.json. When you need a new figure (a share, a difference, a sum),
  compute it with Python and check that it appears in analysis.json. Never do arithmetic in your head. The quickest
  way is a short Python script that reads analysis.json for the numbers, holds your wording and writes
  narrative.json.
- Amounts are US dollars, thousands, written without a currency sign ("430 below plan", "EBIT of 8,844"). Write
  "above plan" or "below plan" rather than signs in prose. Favourable is positive.
- Put [S#] after each fact, using the ids in evidence.md. A sentence that rests on two files cites both: [S1, S2].
- Never rewrite, shorten or correct a controller's commentary. The pack shows it word for word. Your paragraphs say
  what the figures show and how the commentary checks out, as finance's view beside it.
- Never invent a reason. "Costs were higher" is not a reason. Say what the files show and mark the rest
  Unsupported, with the person who can confirm it.
- Say plainly where sources disagree (a commentary against the approved plan, a one-off with no posted journal) and
  which version of a figure the pack uses.
- Never repeat personal data: no employee IDs, no individual pay or severance, no personal reason for a delay. Give
  site totals and expected dates only. The check refuses them.
- Never say anything was sent, approved or agreed by Cowork. Queries are drafts. Decisions belong to the head of
  management planning and the chief financial officer.
- Write short, plain sentences in formal British English, with full stops rather than semicolons and no
  contractions. Use the division, plant and line names exactly as the files do. No adjectives such as
  "significant" without a number.

## Statuses

Keep the proposed status unless the evidence says otherwise, and choose only from the `allowed` list of each
finding. `references/review-pack-rules.md` explains each status and the ranking.

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most 300 characters: group EBIT against the approved plan, the one material division, and what the pack must not repeat (for example a comparison on an old plan). |
| summary | Two to four short sentences: the group result and how much of revenue is exchange rates, the material division and its support, what the checks found, and what is missing before the review. |
| group_paragraph | Group and segment revenue and EBIT against the approved plan, the exchange-rate share of the revenue variance, and the plan version used, with its approval [S#]. |
| bridge_paragraph | The bridge from plan EBIT to actual EBIT: exchange rates, posted one-offs and the operating variance by division, as rounded in evidence.md. Say that a one-off without a posted journal is not in the month's figures and is not shown as a one-off. |
| divisions[].paragraph | For each division: revenue and EBIT against the approved plan, whether it is material, what the commentary says and how it checks out, the plant KPIs behind it, and what is missing. Three to five sentences. |
| kpi_paragraph | The plant KPIs that missed target and the ones the commentary quotes, linked to the division results. |
| forecast_paragraph | The latest forecast against the full-year plan, shown as submitted, with who reviews it and when. Never present it as reviewed. |
| findings[] | Keep each id. The title may be tightened but must keep its facts. what: what was found, with numbers and [S#]. why: why it matters for the pack or the review. action: what should happen next and by whom, by the due date in evidence.md. owner: name and role. |
| challenge_questions[] | At least one question for each division head with an issue, for the CFO review: to (name and role), division, question (ending with a question mark), why (one sentence with [S#]), sources. They challenge the explanation, never the person. |
| questions[] | Four to eight questions the chief financial officer or the head of management planning is likely to ask, each with a suggested answer from the evidence and its sources. Cover the material variance, the exchange-rate effect, the plan version, the forecast, the missing input and anything unsupported. |
| drafts[] | One query per controller with an issue, and one to whoever must approve a mapping or a correction: to, cc, subject, purpose, body. Ask for the specific figure, journal or decision, and for a reply before the pack review. Sign them with the user's first name. They are never sent. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never present time saved as money. |

## Example (a division paragraph and a finding, from a different company)

```json
{
  "division": "Coatings",
  "paragraph": "Coatings EBIT was 1,210 against a plan of 1,540, 330 below plan (21.4%), which is material under the house rule [S1, S2]. Revenue was 40 above plan, so the gap sits in material cost, where the Riverside plant shows scrap of 5.2% against a target of 3.5% [S2]. The controller's commentary agrees with the ledger and the approved plan, but its claim that a resin rebate of 150 is due in November has no agreement or journal behind it [S4]. The pack shows the rebate as unsupported until the controller confirms it."
}
```

```json
{
  "id": "F2",
  "title": "Coatings EBIT is 330 below plan, the only material division variance",
  "status": "Partly supported",
  "owner": "Megan Bowen, controller, Coatings",
  "what": "EBIT was 1,210 against 1,540 in the approved plan, 330 below plan (21.4%) [S1, S2]. Riverside scrap of 5.2% against a target of 3.5% explains the material overspend [S2]. The 150 resin rebate in the commentary has no agreement or journal [S4].",
  "why": "It is the only division variance above the materiality rule, so the CFO will ask about it first.",
  "action": "Megan Bowen to send the rebate agreement or take the rebate out of the explanation before the pack review on Wednesday 11 November 2026."
}
```

Then run `python3 working/rpd-skill/rpd.py check --work working/rpd-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/rpd.py, scripts/rpd_analyse.py, scripts/rpd_build.py, scripts/rpd_findings.py, scripts/rpd_load.py

## What a good run on its sample files finds

1. The Flow Systems commentary and the variance template compare with the superseded annual budget V1 under the label "Revised plan". Against the approved plan V2 Flow Systems is 380 above plan on revenue and 140 above on EBIT, rather than 970 and 440 below (Conflict)
2. Industrial Drives EBIT is 430 below plan (15.6%), the only material division variance. Cedar on-time delivery (90.8% against 94.0%) and Dogwood scrap (4.1% against 3.0%) agree with the KPI report, but the warranty release does not (Partly supported)
3. The 300 warranty provision release in the Industrial Drives commentary is parked (PK-2610-0014, claim review pending) rather than posted, so "material would have been 390 above plan" has no support. The ledger shows material 90 above plan (Unsupported)
4. The Aftermarket Services commentary was due on Friday 6 November 2026 and is expected on Wednesday 11 November 2026, the day of the pack review (At risk)
5. The Industrial Drives 10+2 forecast cuts full-year EBIT to 28,600, 2,400 below plan and 1,500 below the draft 9+3 outlook, before management planning has reviewed it (Needs decision)
6. New profit center PC-3301 (revenue 212, costs 88) is not in the profit center map. The control totals hold it in Aftermarket Services and mapping change request MCR-0412 waits for approval (Needs decision)
7. Both of September's issues are past due with no evidence of closure: the Cedar recovery plan (due 30 October 2026) and the cost of Dogwood scrap (due 6 November 2026) (Overdue)
8. DOC-2610-021 (Dogwood late supplier invoices, 1,150) is in the ledger extract twice. It is left out once, after which Industrial Drives agrees with the control totals (Resolved)
9. Group revenue is 322 above plan, but exchange rates add 389, so at plan rates revenue is 67 below plan (Supported)
10. The Elm restructuring provision of 180 is posted (DOC-2610-031) and agrees with the HR support total. Employee IDs and individual amounts stay out of the pack (Supported)
11. The three plant KPIs quoted in the commentary agree with the KPI report (Supported)

## What it gives back

- Review pack with commentary and sources: Group, segment and division pages with each commentary word for word, the issues list and an approval block. Document.
- Reconciliation workbook: Opens on a one-page summary with the EBIT bridge, the issues for the review and every check. Workbook.
- Challenge questions for division heads: In the review pack and the workbook, with the reason and the files behind each one.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
