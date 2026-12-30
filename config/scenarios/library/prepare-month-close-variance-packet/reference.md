# Packaged skill: prepare-month-close-variance-packet

Scenario page: "Help me build my month-close variance packet" (Healthcare and life sciences; Health plan FP&A and MLR analyst).

## SKILL.md

````markdown
---
name: prepare-month-close-variance-packet
description: |
  Builds the month-close variance packet for a health plan FP&A and MLR analyst. Ties out the close workbook against
  the enrollment extract and the signed actuarial reserve memo, ranks premium, medical cost and MLR variances by the
  approved materiality rules within each line of business, finds the driver behind each one (membership,
  utilisation, unit cost, one-time items, new drugs and reserve movements) with its source, and drafts the commentary
  and the questions for business owners. Delivers a material items workbook that opens on a visual summary, a Word
  variance packet with commentary and sources, and a one-page web summary. Use when asked to "help me build my
  month-close variance packet", "which variances are material this month", "build the variance packet from the close
  workbook", "check the variance commentary against the actuarial reserve memo" or "draft the questions for the
  business owners". Do NOT use for posting journals, setting reserves or IBNR, building a forecast, or a P&L
  commentary for a bank or a corporate.
metadata:
  category: finance
  icon: Calculator
  version: "1.0.0"
---

# Month-close variance packet

## Overview

This skill helps a health plan FP&A and MLR analyst build the month-close variance packet. Cowork ties out the
inputs, ranks the variances, finds the drivers and drafts the commentary. The analyst stays in charge: they choose
the information, the FP&A manager confirms the material items list and settles rule questions, and the CFO reviews
the packet at the close review. Scripts in `scripts/` do every calculation and build every file, so no figure,
status or date is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are
about to do and why in one sentence at each step, and keep messages short.

## When to use

- The books have closed, Finance has registered the variance workbook and the draft commentary is due to the FP&A
  manager (business day 6 in a typical close calendar).
- The signed actuarial memo or a late owner answer has arrived and the packet has to be produced again.
- The FP&A manager or the CFO asks which variances are material, which are not yet explained or which notes
  conflict with the memo.
- Someone wants to try the scenario with the Contoso Health Plan sample files.

## When NOT to use

- Posting, proposing or reversing journals, or changing Finance's workbook. The skill reports figures that do not add
  up and leaves them for FP&A.
- Setting reserves, IBNR or completion factors. The actuarial team owns them and the signed memo is the authority.
- Building or changing a forecast, or a P&L variance commentary for a bank or a corporate.

## Quick start

```
User: "Help me build my month-close variance packet"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/mcvp-inputs/
3. Ties out the inputs      mcvp.py load, then mcvp.py analyse
4. Ranks the variances      tell the user what is material and what is held
5. Finds the drivers        read evidence.md, tell the user what is explained and what is open
6. Drafts commentary        write narrative.json, mcvp.py check, mcvp.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-month-close-variance-packet; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-month-close-variance-packet 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-month-close-variance-packet 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/mcvp-skill/`. The references are in `$D/references/`.
2. Check that `mcvp.py`, `mcvp_load.py`, `mcvp_analyse.py`, `mcvp_build.py`, `cwkit.py` and `make_sample_files.py`
   are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the
   skill is not fully installed and stop. Never improvise the calculations.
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
   - "Use the sample files": made-up data for Contoso Health Plan, October 2026 close. Your own files are not
     touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the registered variance workbook, the close reference files, the signed
     actuarial memo, last month's packet and the owners' replies, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/mcvp-inputs/

- Sample files: run `python3 working/mcvp-skill/mcvp.py sample --out working/mcvp-inputs`. Tell the user these are
  11 made-up sources that stand in for what a health plan analyst uses at month end (the registered variance
  workbook, the close reference files, the signed actuarial memo and a draft of it, last month's packet, the medical
  economics, enrollment and pharmacy benefit manager reports, the variance commentary standard, Outlook and Teams),
  plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/mcvp-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Tie out the inputs (task "Ties out the inputs")

1. Run `python3 working/mcvp-skill/mcvp.py load --in working/mcvp-inputs --work working/mcvp-run`.
2. Tell the user in three to five short lines what you found: the company and the close month, the run date and why,
   which file plays which part, the materiality rules and when they were approved, and anything set aside and why
   (a draft memo, a guide file, an older copy).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Close month unclear: ask, then re-run load with `--period YYYY-MM`.
   - Run date: the load says how it chose it. If the user is rehearsing an earlier close or the date looks wrong,
     ask, then re-run load with `--as-of YYYY-MM-DD`.
   - No materiality rules: offer the typical rules (500 or more, 150 and 5 percent, 50 basis points on the MLR, 100
     on a reserve-sensitive line) or their own file. Use the typical rules only with their agreement, by adding
     `--typical-rules` to analyse.
   - The FP&A manager's name, only if no file names one. It goes in the approval block.
   If the load ends with exit code 2, the variance workbook is missing: say so and stop.
4. Run `python3 working/mcvp-skill/mcvp.py analyse --work working/mcvp-run`.
5. If it ends with exit code 2, the workbook does not add up (actual or plan lines against their subtotals). Stop.
   Show the lines and the differences, say what could explain them (a late journal, a line mapped twice, a wrong
   version) and wait for the user. Never force the totals to agree.
6. Tell the user in one or two lines what the tie-out found, for example: "Every tie-out passes except one: Medicaid
   other medical shows a variance of 203, but actual minus plan is 230."

## Step 4: Rank the variances (task "Ranks the variances")

Tell the user in one or two lines how many variances are material by line of business, what is held for a decision
and any rule question, for example: "15 variances are material (Commercial 5, Medicare Advantage 7, Medicaid 2,
administrative services 1). One more is held because its supplied figure does not add up, and rule 2 states no
comparison basis, so Medicaid pharmacy is material on plan only." The FP&A manager confirms the list. Never treat it
as final yourself.

## Step 5: Find the drivers (task "Finds the drivers")

1. Read `working/mcvp-run/evidence.md` in full. `references/variance-rules.md` explains every rule and status.
2. Tell the user in two or three lines what is explained and what is open, and who can answer, for example: "12 of
   15 are explained with a source. The Commercial inpatient note conflicts with the data and the memo, the memo gives
   no driver for the Commercial change in IBNR, and only 176 of the 520 administrative fee shortfall has a source."

## Step 6: Draft the commentary and save (task "Drafts commentary")

1. Write `working/mcvp-run/narrative.json` from `narrative_template.json`, following
   `references/writing-commentary.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every paragraph, finding and answer cites its sources (S1, S2 and so on).
   - Keep every id, title and status the analysis set. Say plainly where a note conflicts with the data or the memo.
   - Reserve-sensitive lines rest on the signed memo only. Never use a draft memo or last month's wording without
     current evidence.
   - Write one question for each owner and draft each message, to go only after the FP&A manager confirms the list.
     They are never sent.
   - Write five to seven questions the CFO is likely to ask, with suggested answers and sources.
   - Never repeat member identifiers or clinical detail. Use the aggregated figures.
2. Run `python3 working/mcvp-skill/mcvp.py check --work working/mcvp-run` and fix everything it lists.
3. Run:
   `python3 working/mcvp-skill/mcvp.py build --work working/mcvp-run --out working/mcvp-out --preparer "<user name and role>" --reviewer "<FP&A manager, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "FP&A and MLR analyst"). The
   reviewer is the FP&A manager named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/mcvp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/mcvp-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, what still needs an owner answer and
   the decisions for the FP&A manager, which file to open first (the workbook opens on its Summary sheet) and that the
   web page is the one to share with a manager. Offer one next step, such as putting the owner questions in the
   user's Outlook drafts (only when they work on their own data, and never sent) or running the packet again when the
   answers arrive.

## Output

- **Material items list (Excel).** Opens on a Summary sheet: key figures, the story, a bridge of medical cost against
  plan, the material items ranked within each line of business with their status, the checks, how to read the
  workbook and links to every sheet. Then Material items, Findings, All variances, MLR by line of business (with a
  chart), Drivers, No longer material, Owner questions, Rules applied, Checks, Questions and open items, Drafts (not
  sent) and Sources.
- **Variance packet with commentary and sources (Word).** Key figures, the result in brief, the chart, findings at a
  glance, the MLR by line of business, one section per line of business with sourced commentary, reserve lines
  against the signed memo, lines that no longer qualify, questions for business owners, decisions for the FP&A
  manager, findings in detail, questions to expect, open items, drafts (not sent), how the packet was prepared,
  sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the bridge, what
  Cowork did step by step, the items for review, how to read the files, the KPI this can move and a note the analyst
  can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never post, propose or reverse a journal, never change Finance's workbook or a reserve, never send a
  message and never approve the list.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Read Finance's figures as given. Report a figure that does not add up and hold the line for a decision rather than
  correcting it.
- Never use a memo that is not signed off, a superseded version or last month's wording without current evidence, and
  say what was set aside.
- Never force a tie-out. Stop and report the difference.
- Never invent a number, a reason, a rule or a source. Mark a variance without evidence Unsupported and name who can
  confirm it.
- Privacy: aggregated figures only. Never repeat member identifiers, names, dates of birth or clinical detail, and
  never repeat a reason for a colleague's absence.
- The packet is a draft until the FP&A manager confirms the list. The CFO reviews it at the close review. Say so.

## Example

**Request:** "Help me build my month-close variance packet" with the sample files.

**Result** (check values for the sample, never copy them into a packet): run date Monday 9 November 2026. The MLR is
87.04% against 85.29% plan (+175 basis points). Medical cost is 2,800 over plan and premium 2,280 under (US dollars
thousands). 15 variances are material: Commercial 5, Medicare Advantage 7, Medicaid 2, administrative services 1.
12 are explained. Commercial inpatient claims (+520) is Conflict: the owner's note repeats September's "higher
admissions, with membership stable", but admissions are 61.4 against 61.5 per 1,000, member months are 2.9% below
plan and the signed memo puts it on cost per admission. The Commercial change in IBNR (+160) is Unsupported. Fee
revenue (-520) is Partly supported (membership explains 176) and its owner, Lee Gu, is away until 16 November, after
the 11 November deadline, so the question goes to Diego Siciliani. Medicaid other medical is held: supplied 203,
actual minus plan 230. Rule 2 has no basis, so Medicaid pharmacy is material on plan only. Medicare outpatient
(-420) hides a one-time recovery of 610. Two September lines no longer qualify, the draft memo v0.9 is set aside and
a member's details in an owner reply are kept out. On the app's four files alone, 9 of the 15 are explained.
````

## references/finding-sources.md

````markdown
# Finding the information for the month-close variance packet

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a health plan uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Variance workbook: actual, plan, forecast and prior month by line of business and account line, with the MLR, claims and membership, and premium and reserves | "close workbook", "variance workbook", "variance summary", "flash", "MLR workbook" | Restricted close library in SharePoint, registered by FP&A, built from the ERP general ledger and the planning system | Required |
| 2 | Close reference files: materiality rules, reserve-sensitive lines, owner directory, close calendar, close input register | "materiality rules", "close reference", "owner directory", "close calendar", "input register" | Controllership site or the close library | Required for the rules (else the typical rules, only with the user's agreement) |
| 3 | Actuarial reserve memo, signed off | "reserve memo", "IBNR memo", "actuarial memo", "medical cost memo" | Actuarial team site or the document management system | Strongly advised. Reserve-sensitive lines stay Unsupported without it |
| 4 | Last month's variance packet | "variance packet <previous month>", "close packet", "CFO close review" | Close library | Advised (lines that no longer qualify, last month's wording and open items) |
| 5 | Medical economics report: utilisation per 1,000, unit cost, high-cost claimants, one-time items | "medical economics", "MedEcon", "utilisation report", "trend report", "large claims" | Medical economics or actuarial site, from the claims data warehouse | Optional, used as evidence |
| 6 | Enrollment extract: member months by line of business and month, group changes | "membership", "member months", "enrollment extract", "eligibility" | Enrollment reporting, from the enrollment and eligibility system | Optional, used for the tie-out and membership drivers |
| 7 | Pharmacy benefit manager specialty drug summary | "PBM report", "specialty drug summary", "pharmacy trend" | Pharmacy finance folder, often a CSV in US dollars | Optional, used as evidence |
| 8 | Owner replies to the month's request for explanations | Replies to "variance explanations" | Outlook | Advised |
| 9 | FP&A close channel | Versions, sign-offs, rule questions, who covers whom | Teams | Advised |
| 10 | Variance commentary standard | "variance commentary standard", "close policy", "materiality policy" | Policy library | Optional (thresholds and clause references) |

## How to search

1. Fix the window first: the close month, from its first day to today.
2. Files: use the Microsoft 365 search tool with the month in the query, for example "variance workbook October
   2026", "close reference files October 2026", "actuarial reserve memo October 2026", "variance packet September
   2026", "medical economics October 2026", "member months October 2026", "specialty drug summary October 2026",
   "variance commentary standard". Prefer the version listed in the close input register. Ignore personal copies and
   drafts unless nothing else exists, and then say so. A memo that is not signed off is set aside.
3. Mail: find the request for explanations and its replies (search words: variance, explanation, commentary, the
   month, the line names) sent after the books closed. Read each reply in full, and automatic replies too, because
   they show who is away.
4. Teams: read the FP&A or close channel for the same window. Keep only messages about the close.
5. Download each file into working/mcvp-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Write one text file for mail and one for Teams messages in working/mcvp-inputs/. Saved mail can also stay as .eml
files.

owner-replies.txt, one block per message:

```
From: Nestor Wilke <nestor.wilke@contoso.com>
Sent: Thursday, 5 November 2026 14:12
To: Annie Lindqvist <annie.lindqvist@contoso.com>
Subject: RE: October variance explanations: Commercial medical cost
<the message body, as written>
```

close-channel-messages.txt, one line per message:

```
[Fri 6 Nov 2026 16:20] Saanvi Sarkar (Actuarial reserving lead): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it. If a message names a member or gives clinical detail,
still copy it as written: the scripts find it, keep it out of the packet and flag it.

## If something is missing

| Missing | What to do |
|---|---|
| Variance workbook | Stop. There is nothing to rank. Ask for Finance's registered workbook. |
| Materiality rules | Ask whether to use the typical rules (500 or more, 150 and 5 percent, 50 basis points on the MLR, 100 on a reserve-sensitive line) or the user's own. Never apply rules from memory. |
| Signed actuarial memo | Carry on. Reserve-sensitive lines are Unsupported, and the actuarial reserving lead is named to confirm them. A draft memo is never used. |
| Last month's packet | Carry on and say that lines which no longer qualify and last month's open items were not checked. |
| Owner directory | Carry on. Questions name no owner, so ask the FP&A manager who should answer. |
| Close calendar | Carry on. Questions carry no due date. Ask for the date owners must answer. |
| Owner replies | Carry on. Drivers rest on the data and the memo, and owners are asked for the rest. |
````

## references/variance-rules.md

````markdown
# How the scripts tie out, rank and explain the variances

The scripts apply these rules. Read this to answer a user's "why" and to understand each status in evidence.md.

## Tie-out (task "Ties out the inputs")

| Check | What is compared | If it fails |
|---|---|---|
| Registered version | The workbook and the memo against the close input register | Warning, and the register's version is asked for |
| Supplied variance | Actual minus plan against Finance's variance on every line, within US$1K | Fail. The line is held as Needs decision when the rule outcome depends on it. Finance's figure is never changed |
| Subtotals | Actual and plan lines against each medical cost subtotal | Hard stop (exit 2): the workbook does not add up. Ask FP&A for a corrected workbook |
| Across sheets | Medical cost, premium, change in IBNR and prior period development between the variance summary and the other sheets | Fail, shown on the first page |
| Membership | Member months against the enrollment extract | Fail, shown on the first page |
| Reserves | Opening IBNR plus change plus prior period development equals closing, and the signed memo's table equals the workbook | Fail, shown on the first page |
| MLR | Medical cost divided by premium against the MLR sheet | Fail, shown on the first page |

## Ranking (task "Ranks the variances")

- The rules come from the Materiality rules table, applied in their stated order to Finance's supplied figures. The
  first rule a line meets is recorded. Subtotal and total rows are not ranked.
- Ratio rules (basis points) apply to the MLR by line of business. The total MLR is shown but not ranked.
- Reserve-sensitive rules apply only to lines on the reserve-sensitive list, for every line of business or the one
  named.
- A percentage test cannot apply when the plan is zero. The line can still meet an amount rule or the reserve rule.
- A rule with no comparison basis is run on plan, the stated comparator, and again on forecast. Lines whose outcome
  changes become a rule question for the FP&A manager. They stay on the list, ranked on plan.
- A line whose supplied variance does not equal actual minus plan, and whose outcome would change if corrected, is
  held as Needs decision and listed after the ranked lines of its line of business.
- Within each line of business the MLR comes first, then material lines by the size of the variance, ties broken by
  the percentage.
- Typical rules, used only with the user's agreement when no rules are found: 500 or more, 150 or more and 5 percent
  or more, 50 basis points on the MLR, 100 or more on a reserve-sensitive line.

## Drivers (task "Finds the drivers")

All amounts are actual minus plan, in the workbook's units, and the parts add up to the variance.

| Part | How it is worked out | Source |
|---|---|---|
| Membership | (member months minus plan member months) times the plan amount per member | Claims and membership sheet, enrollment extract |
| Utilisation | (actual per 1,000 divided by plan per 1,000, minus one) times actual member months times the plan amount per member | Admissions per 1,000, or the medical economics report |
| Named items | One-time items, high-cost claimants above their allowance, specialty drugs added after the plan, in-plan drugs 50 or more above plan | Medical economics report, PBM summary |
| Per unit | What is left: cost per admission, per visit, per script, premium per member or fee per member | Counts as explained only when a file gives a reason, or when it is small |
| Reserve lines | The signed memo's statement for the line, with any one-time item behind it | Signed actuarial memo |
| MLR lines | Medical cost per member and premium per member, each in basis points | Workbook |

## Status

| Status | When |
|---|---|
| Explained | The sourced parts leave no more than 10 percent of the variance, or no more than 50, without a source |
| Partly supported | The sourced parts cover at least a quarter of the variance, but more than that is left without a source |
| Unsupported | Less is covered, or a reserve-sensitive line has no statement in the signed memo |
| Conflict | An owner note or last month's wording for the line contradicts the data or the memo: higher admissions when admissions per 1,000 are at or below plan, stable membership when member months moved more than 1 percent, or a memo amount that differs from the workbook |
| Needs decision | A supplied variance that does not add up, or a rule question, which the FP&A manager settles |

## Other things the scripts look for

- Lines below every threshold that hold a one-time item of 500 or more (or the amount in the variance commentary
  standard): reported as Watch, with the underlying variance.
- Lines commented on last month that no longer meet a rule: Dropped out, and their wording is never reused.
- Last month's open items: Closed when an owner reply or a report answers them, To confirm when the line no longer
  qualifies, otherwise Carried forward.
- Owners with an automatic reply that runs past the owner answer date in the close calendar: the question goes to
  the backup in the owner directory, and the item is At risk.
- Member identifiers and clinical detail in mail or Teams: the sentence is left out of every quotation, the words are
  listed in evidence.md, and check stops the narrative from repeating them.
- The run date: the date given with --as-of, else the run date in the guide to the sample files, else the day the
  draft commentary is due when today is outside the close calendar, else today.
````

## references/writing-commentary.md

````markdown
# Writing narrative.json

Start from working/mcvp-run/narrative_template.json and save the result as working/mcvp-run/narrative.json. Read
evidence.md in full first. It gives, for every material item, the figures, the rule met, the drivers with the file
and row behind each, the signed memo's statement, the owner notes, last month's wording, the owner and the status the
analysis set. The quickest way to write the file is a short Python script that reads analysis.json for the numbers,
holds your wording and writes narrative.json.

## Rules

- Take every number from evidence.md or analysis.json. Never do arithmetic in your head. When you need a new figure,
  compute it with Python and check that it appears in the evidence. Amounts are in US dollars thousands ("520",
  "2,300"), loss ratios in percent with two decimals ("87.45%") and movements in basis points.
- Keep every id, title and status that the template gives. The analysis sets the status by fixed rules (see
  references/variance-rules.md). If you think a status is wrong, keep it and say why in the commentary.
- Put [S#] after each fact, using the source ids in evidence.md. Cite the file that proves the point: S1 for the
  workbook figures, the memo for reserve lines, the owner reply for a reason an owner gave.
- Variance is actual minus plan. Write "520 above plan (+1.7%)" or "2,300 below plan (-2.0%)". For a line with a zero
  plan write "180 adverse against a zero plan" or "110 favourable against a zero plan".
- Explain each item with its drivers in this order: membership, utilisation, named items (one-time items, high-cost
  claimants, new drugs), then the cost or rate per unit. Say what each part adds or takes off.
- A reserve-sensitive line (IBNR, prior period development, risk adjustment, MLR rebate accrual, provider
  settlements) is explained only by the signed memo. Quote or paraphrase the memo and cite it. Never use a draft memo.
- Say plainly where a note conflicts with the data or the memo, with both figures. Never repeat last month's wording
  unless this month's evidence supports it, and never reuse the wording of a line that no longer qualifies.
- For Partly supported and Unsupported items, say what has no source yet and who can confirm it, with the due date.
  When the owner is away past the due date, name the backup from the owner directory.
- Privacy: never write a member identifier, a name of a member, a date of birth or clinical detail. Use the
  aggregated figures (for example "two high-cost claimants above US$500K cost 1,180"). evidence.md lists the words
  that must not appear.
- Write short, plain sentences in formal British English (favourable, utilisation), full stops rather than
  semicolons, no contractions, no Markdown, and no adjectives such as "significant" without a number.
- Nothing is sent, posted or approved by Cowork. Drafts are drafts.

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most about 300 characters: medical cost and premium against plan, the MLR movement and how many material variances are explained. |
| summary | Two to four sentences: which lines of business drove the MLR, what added to medical cost, what still needs an owner answer and by when, and any decision for the FP&A manager. |
| mlr_paragraph | The total MLR against plan, then each line of business that meets the ratio rule, split into medical cost per member and premium per member, and any line just below the threshold. |
| items[].driver | One line, under 110 characters, naming the main driver with its amount, for the Summary sheet. |
| items[].commentary | The packet paragraph for the item: the variance and the rule met, the drivers with their amounts and sources, any conflict, and who confirms what is open. |
| findings[].what | What Cowork found, with figures and citations. |
| findings[].why | Why it matters for the packet or the close review. |
| findings[].action | What should happen next, and who does it. |
| owner_questions[].question | One specific question to the owner, with the figures, ending with a question mark. |
| open_items[].note | For each of last month's open items: the evidence that closes it, or why it stays open. Keep the status. |
| questions[] | Five to seven questions the CFO is likely to ask at the close review, each with a suggested answer and its sources: why the MLR moved, the largest overrun, what continues, which reserve movements are one-offs, what is still unexplained and anything a favourable line hides. |
| drafts[] | For each recipient in the template: a subject, a one-line purpose and the body. The body states the variance and the figures, asks the question, gives the due date (for example "Wednesday 11 November 2026") and asks for aggregated figures only. The draft to the FP&A manager lists the decisions. Sign with the user's first name. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for Cowork capacity. Never put a money value on time saved. |
| next_steps | Two or three steps to run the packet every month. The last one usually asks the Copilot administrator for capacity. |

## Example (one item, from a different health plan)

```json
{
  "id": "V07",
  "item": "Medicare Advantage: Pharmacy claims net of rebates",
  "status": "Explained",
  "driver": "New specialty drugs (+495), membership (+86)",
  "commentary": "Medicare Advantage pharmacy claims were 570 above plan (+3.8%), which meets rule 1 [S1, S2]. More members add 86: member months were 70,400 against 70,000 planned [S1, S6]. Two specialty drugs added after the plan was set, SPX-2207 from 1 September 2026 and SPX-3115 from 15 September 2026, cost 495 net of rebates [S7]. They stay on the formulary, so the cost continues until the plan is reset."
}
```

Then run `python3 working/mcvp-skill/mcvp.py check --work working/mcvp-run` and fix everything it lists.
````

## Its scripts (6): scripts/cwkit.py, scripts/make_sample_files.py, scripts/mcvp.py, scripts/mcvp_analyse.py, scripts/mcvp_build.py, scripts/mcvp_load.py

## What a good run on its sample files finds

1. Commercial inpatient claims are 520 above plan. The owner's note repeats September's "higher admissions, with membership stable", but admissions are 61.4 per 1,000 against 61.5 planned, member months are 2.9% below plan and the signed memo puts the overrun on cost per admission (Conflict)
2. Medicaid other medical shows a supplied variance of 203 (4.6%), but actual minus plan is 230 (5.2%) and only 230 agrees with the subtotal. At 230 it meets rule 2 (Needs decision)
3. The Commercial change in IBNR is 160 above plan (8.4%) and reserve-sensitive, but the signed memo and the owner replies give no driver (Unsupported)
4. Administrative services fee revenue is 520 below plan. The owner's note says "fewer members", which explains 176. The other 344 is a lower fee per member with no reason (Partly supported)
5. Lee Gu, who owns fee revenue, is away until Monday 16 November, after the Wednesday 11 November deadline for owner answers, so the question goes to the backup, Diego Siciliani (At risk)
6. Rule 2 states no comparison basis: Medicaid pharmacy claims are material on plan (+400, 5.3%) but not on forecast (+100, 1.3%). The controller asks the same in Teams (Needs decision)
7. Medicare Advantage outpatient claims look favourable (-420) but hide a one-time recovery of 610. Without it the line is 190 above plan (Watch)
8. Two lines commented on in September no longer qualify (Commercial outpatient +310 to -140, Medicaid professional +210 to -60). Their wording is not reused and the behavioural health open item closes (Dropped out)
9. The draft reserve memo, version 0.9 (Medicare prior period development 240), is set aside for the signed version 1.0 (310) (Set aside)
10. An owner reply names a member and gives clinical detail. The packet uses only the aggregated high-cost claimant figure (Kept out)
11. Medicare Advantage pharmacy (+570) is explained by two new specialty drugs (495), and September's open item on their dates closes (Explained)
12. Every tie-out passes: subtotals, medical cost, premium and reserves across the sheets, member months against the enrollment extract, the IBNR roll-forward and the memo's reserve table (Pass)

## What it gives back

- Material items list: Opens on a one-page summary with medical cost against plan and the variances ranked within each line of business. Workbook.
- Variance packet with commentary and sources: Every driver cites its source, with reserve lines checked against the signed memo and an approval block. Document.
- Questions for business owners: One question for each variance that is not yet explained, with drafts that are never sent. In the packet and the workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
