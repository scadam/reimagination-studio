# Packaged skill: prepare-campaign-insight-pack

Scenario page: "Help me build my weekly campaign and loyalty insight pack" (Retail, consumer and hospitality; Loyalty and marketing insight analyst).

## SKILL.md

````markdown
---
name: prepare-campaign-insight-pack
description: |
  Prepares the weekly campaign and loyalty insight pack for a loyalty and marketing insight analyst. Compares every
  campaign's spend, spend to date and return with the approved plan and the overspend limit, finds the campaigns that
  need a decision before their budget runs out, tests agency explanations against the data, checks that the loyalty
  figures tie out, grades the week's competitor notes, follows up last week's decisions and questions, and prepares
  re-allocation options with estimates and the questions for the agencies (never sent). Delivers an Excel workbook
  that opens on a visual summary, a Word insight pack and a one-page web summary. Use when asked to "help me build
  my weekly campaign and loyalty insight pack", "prepare this week's campaign and loyalty insight pack", "compare
  each campaign with plan for this week", "draft re-allocation options for the chief marketing officer" or "which
  campaigns are over their spend limit this week". Do NOT use for building the annual media plan, changing budgets
  or bids in an ad platform, sending messages to agencies, or analysing individual loyalty members.
metadata:
  category: analysis
  icon: Megaphone
  version: "1.0.0"
---

# Weekly campaign and loyalty insight pack

## Overview

This skill helps a loyalty and marketing insight analyst build the weekly campaign and loyalty insight pack. Cowork
reads the campaign data, compares every campaign with its plan, drafts the insight pack and drafts the options. The
analyst stays in charge: they choose the information and send any message themselves, and the chief marketing
officer decides every re-allocation. Scripts in `scripts/` do every calculation and build every file, so no number
is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and
why in one sentence at each step, and keep messages short.

## When to use

- The week has closed and the pack is due for the trading meeting.
- A campaign is running above plan and the decider needs options before the agencies' booking cut-off.
- An agency has explained an overspend and the explanation has to be tested against the data.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Building or approving the annual or quarterly media plan.
- Changing budgets, bids or audiences in an ad platform. This skill only reads and drafts.
- Sending messages to agencies. Questions are drafted for the user to review and send.
- Analysing individual loyalty members. The pack works with totals and tiers only.

## Quick start

```
User: "Help me build my weekly campaign and loyalty insight pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/cip-inputs/
3. Reads campaign data        cip.py load
4. Compares with plan         cip.py analyse
5. Drafts the insight pack    read evidence.md, write narrative.json (pass 1), cip.py check --stage pack
6. Drafts options             narrative.json (pass 2), cip.py check, cip.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-campaign-insight-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-campaign-insight-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-campaign-insight-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/cip-skill/`. The references are in `$D/references/`.
2. Check that `cip.py`, `cip_load.py`, `cip_analyse.py`, `cip_build.py`, `cip_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the analysis.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads
   campaign data", "Compares with plan", "Drafts the insight pack", "Drafts options". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Retail, week 46 of 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this week's campaign and loyalty exports, the approved plan, last week's
     pack and the agency mail, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/cip-inputs/

- Sample files: run `python3 working/cip-skill/cip.py sample --out working/cip-inputs`. Tell the user these are 12
  made-up sources that stand in for what an insight analyst uses each Monday (the marketing data platform's campaign
  export, the loyalty platform, the approved plan and an agency's draft revision, the marketing investment policy,
  an agency report, a sales extract, the competitor notes, last week's pack, Outlook, Teams and an agency's method
  note), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks"
  table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/cip-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the campaign data (task "Reads campaign data")

1. Run `python3 working/cip-skill/cip.py load --in working/cip-inputs --work working/cip-run`.
2. Tell the user in three to five short lines what you found: the company and the week, which file plays which
   part, where the overspend limit and the other house rules come from, and anything set aside and why (a draft
   plan, a guide, a member-level sheet, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The week is unclear (for example two weeks are part-complete): ask, then re-run load with `--week N --year YYYY`.
   - No overspend limit on the Campaigns sheet and no policy: offer 5% above planned spend to date or their own
     value, then re-run load with `--limit-pct`.
   - Only a draft or an agency revision of the plan exists: say it cannot be used, and ask whether to use the plan
     in the campaign export instead.
   - The decider's name, only if no file names one. It goes in the approval block.
   If the load ends with exit code 2, the campaign results are missing: say what is needed and stop.

## Step 4: Compare with plan (task "Compares with plan")

1. Run `python3 working/cip-skill/cip.py analyse --work working/cip-run`.
2. Tell the user in one or two lines what the comparison found, for example: "Campaign sales are 8.7% above plan,
   but one of eight campaigns is over its limit and passes its approved budget on Monday. The checks found 1 failure
   and 3 warnings."

## Step 5: Draft the insight pack (task "Drafts the insight pack")

1. Read `working/cip-run/evidence.md` in full.
2. Write `working/cip-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-narrative.md`. In this pass fill the headline, summary, campaigns, findings, loyalty,
   competitors, follow_up and questions. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every comment and reason cites its sources (S1, S2 and so on) and names the campaign, offer, note or message
     behind it.
   - Keep the statuses the script proposes. Judge campaigns by the house measure. An agency's explanation is
     supported only when the data show the same thing.
   - Report single-source competitor notes as such, never as fact.
   - Write five to nine questions the chief marketing officer is likely to ask, with suggested answers and sources.
   - Members appear only as totals and tiers. Never copy a member ID, a name or an email address.
3. Run `python3 working/cip-skill/cip.py check --work working/cip-run --stage pack` and fix everything it lists.

## Step 6: Draft the options and save (task "Drafts options")

1. Add the options, drafts and manager note to `narrative.json`: a rationale and the main risk for each option,
   one message per agency in evidence.md's "Drafts this pack needs" (all its points in one message, with a reply
   date), a check with the loyalty programme manager when member figures conflict, a cover note to the decider, and
   the manager note. They are drafts and are never sent.
2. Run `python3 working/cip-skill/cip.py check --work working/cip-run` and fix everything it lists.
3. Run:
   `python3 working/cip-skill/cip.py build --work working/cip-run --out working/cip-out --preparer "<user name and role>" --reviewer "<decider's name, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Loyalty and marketing insight
   analyst"). The reviewer is the decider named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/cip-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/cip-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, what the decider must decide and by
   when, which file to open first (the workbook opens on its Summary sheet), and that the web page is the one to
   share with a manager. Offer one next step, such as putting the agency questions in the user's Outlook drafts
   folder (only when they work on their own data, and never sent) or re-running when an agency replies.

## Output

- **Insight pack workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of spend above plan
  to date by campaign, the campaigns for review with their status, the checks, how to read the workbook and links to
  every sheet. Then Campaigns against plan (live formulas), Findings, Re-allocation options, the trend of the
  campaign over its limit, Loyalty by week, Offers, Tiers, Competitor register, Checks, Questions and open items,
  Drafts (not sent) and Sources.
- **Weekly insight pack (Word).** Key figures, the result in brief, the findings at a glance, the campaigns against
  plan, the options for the decider with what happens without a decision, the loyalty club, the competitor notes,
  the findings in detail, questions to expect, open items, drafts (not sent), how the pack was prepared, sources and
  an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work can move and a note the
  analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change a budget, a bid, a plan, a campaign or a source file, and never send a message.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Use the approved plan only. Set aside drafts and agency revisions and say which.
- Judge campaigns on attributed sales per dollar. Platform-reported figures are for information only.
- Never invent a number, a reason or a source. Mark what the data do not support and name who can confirm it.
- Aggregates only: no member IDs, names or contact details in any output. Decline member-level requests in the
  draft reply and refer them to the Data protection officer.
- Options are choices for the decider, and every effect is a labelled estimate. The pack is a draft until the chief
  marketing officer approves it. Say so.
- Numbers come from the scripts. Do not copy figures from last week's pack.

## Example

**Request:** "Help me build my weekly campaign and loyalty insight pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): week 46 campaign sales are 357,700 against a
plan of 329,000 (8.7% above plan), from 88,300 of spend against 78,000. Autumn Rewards paid social (C2) is 31.7%
above planned spend to date (118,500 against 90,000), explains 28,500 of the 30,000 spent above plan, returns 2.44
against a target of 3.2 and passes its approved budget of 120,000 on Monday 16 November 2026. Litware's explanation
(prices up 18%, platform return 3.31, "land at plan") is not supported: the cost per thousand impressions rose 6.6%
and impressions 48.7%. Litware's revised plan v3 (165,000) is a draft and is set aside. R-45-1 (6,000 a week from
display to search) is three days overdue and search has room for about 7,000 more a week. Last week's pack gave
1,298,400 active members for week 45, the extract shows 1,271,900. Out of home (C8) rests on a model that expired on
30 September 2026. Litware's request for member IDs is not shared. F-45-04 is withdrawn, two notes share F-46-07,
Q-45-2 closes and the loyalty figures tie out. Four options go to the chief marketing officer for Tuesday 17
November 2026.
````

## references/finding-sources.md

````markdown
# Finding the information for the weekly campaign and loyalty insight pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large retailer uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Campaign results by week and campaign: spend, plan, impressions, clicks, orders, attributed sales | "campaign performance", "weekly results", "media performance", "marketing data platform export" | Insight team folder in SharePoint or OneDrive, refreshed every Monday | Required. Stop without it |
| 2 | Campaign master: flight dates, flight budget, planned spend per week, target return, overspend limit, agency | "campaign master", "Campaigns" sheet, "flight plan" | The same export, or the marketing planning tool | Advised (else the plan comes from the results) |
| 3 | Loyalty programme extract: members, enrolments, closures, active members, points, liability, tiers, offers | "loyalty programme data", "club data", "loyalty extract" | Loyalty platform export in the insight folder | Advised |
| 4 | Approved marketing plan with status, budget tracker, reserve and key dates (trading meeting, booking cut-off) | "marketing plan", "media plan", "Q4 plan", "budget tracker" | Marketing planning tool export, marketing finance site | Advised. Take the approved version only |
| 5 | Marketing investment policy: limits, measurement, re-allocation authority, competitor and data protection rules | "marketing investment policy", "media policy", "spend policy" | Policy library | Advised (else the defaults in reallocation-rules.md) |
| 6 | Agency weekly reports: platform results, cost per thousand, search impression share | "weekly media report", the agency's name and the week | Agency mail attachments, shared agency folder | Optional (search headroom, claim tests) |
| 7 | Sales by week and channel with member sales | "weekly sales", "sales extract", "sales by channel" | Sales data warehouse export (CSV) | Optional (member share check) |
| 8 | Competitor watch list, source hierarchy and dated notes from public sources | "market and competitor notes", "competitor watch", "watch list" | The analyst's notes workbook | Advised |
| 9 | Last week's approved pack with its decisions and open questions | "insight pack week 45", "weekly campaign and loyalty pack" | Insight team folder | Advised (follow-up and comparisons) |
| 10 | Agency replies, the decider's request, finance reminders | Replies to last week's questions (Q-45-1), "options for Tuesday", "flight budget" | Outlook | Optional |
| 11 | Marketing performance channel | "weekly performance", "campaign performance" channel | Teams | Optional |
| 12 | Agency measurement method for media without clicks | "out-of-home measurement", "matched-market test", "attribution method" | Agency documents | Optional |

## How to search

1. Fix the week first: the latest full week (Monday to Sunday) that has closed. Ask the user if it is not clear.
2. Files: use the Microsoft 365 search tool with words such as "campaign performance week 46", "loyalty program data
   week 46", "marketing plan Q4 2026", "marketing investment policy", "competitor notes week 46", "insight pack week
   45" and the agencies' names with "weekly report". Prefer the newest export in the insight team folder. Take the
   approved plan, and say so if only a draft or an agency revision exists.
3. Mail: find the replies to last week's questions (their IDs, such as Q-45-1, are in last week's pack), messages
   from the agencies and the decider since last week's pack was approved. Read each message in full.
4. Teams: read the marketing performance channel for the same days. Keep only messages about the campaigns, the
   loyalty programme and the plan.
5. Download each file into working/cip-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file, or write one Word or text file for mail and one for Teams messages in
working/cip-inputs/.

mail-week-46.txt, one block per message:

```
From: Kat Larsson <kat.larsson@litware.com>
Sent: Thursday, 12 November 2026 17:40
To: Erik Nason <erik.nason@contoso.com>
Subject: RE: Q-45-1: Autumn Rewards paid social (C2) above plan
<the message body, as written, with the sender's name and role on the last lines>
```

marketing-channel-week-46.txt, one line per message:

```
[Tue 10 Nov 2026 11:20] Alex Wilber (Head of performance marketing): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the pack quotes it. Never save member-level data
(member IDs, names, email addresses) into the inputs.

## If something is missing

| Missing | What to do |
|---|---|
| Campaign results | Stop. Ask for the export. |
| Campaign master | Carry on with the plan in the results. Flight budgets and run-out dates cannot be checked without it, and the pack says so. |
| Approved plan | Use the plan on the Campaigns sheet and say so. Never use an agency revision or a draft. |
| Policy | Use the defaults in reallocation-rules.md and say so in the pack. |
| Loyalty extract | Carry on with the campaigns. The pack says the loyalty section could not be written. |
| Competitor notes | Carry on. The pack says no competitor notes were read. |
| Last week's pack | Carry on. Every item is new, and the pack says no follow-up was possible. |
| Agency report, sales extract, mail, Teams, method notes | Carry on. Say which checks were not possible. |
````

## references/reallocation-rules.md

````markdown
# House rules the scripts apply

The scripts take each rule from the user's files when they hold it (the Campaigns sheet, the marketing investment
policy, the plan's key dates) and otherwise use the default below. The pack names the source of every rule, and
evidence.md lists them under "House rules used". Pass a different value to `cip.py load` when the user gives one.

## Measuring a campaign

| Rule | Default | Load option |
|---|---|---|
| The house measure is attributed sales per dollar of spend (last click within 7 days, matched to the loyalty ID). Platform-reported returns are for information only. | As stated | |
| A campaign is not judged on its return before it has completed two full weeks in flight. Its status is Learning. | 2 weeks | `--learning-weeks` |
| Media without clicks (out of home, in-store) needs a documented method, such as a matched-market test. A calibration is valid for six months. Without a current method the campaign's status is Not verified. | 6 months | |

## Limits and statuses

| Status | Rule |
|---|---|
| Over limit | Spend to date is more than the overspend limit above the plan to date (default 5%, `--limit-pct`), or spend to date is above the approved flight budget. Only the decider can approve spend beyond either. |
| Below target | The return per dollar has been more than 15% below target (`--review-pct`) for two consecutive full weeks. The policy reviews it for re-allocation. |
| Not verified | No clicks, and no current measurement method. |
| Learning | Fewer than two full weeks in flight. |
| Watch | This week's spend is above the limit, but spend to date is within it. |
| On plan | None of the above. |

The budget run-out date is the day the remaining flight budget is used at this week's daily rate (weekly spend
divided by seven). It is shown only when it falls before the flight ends.

## Options for the decider

Every option is a choice for the decider, never a decision. The scripts build them by rule and Cowork writes the
evidence for and against each one.

| Situation | Options |
|---|---|
| A campaign over its limit with weeks left | Stop at the approved budget. Run at plan to the end of the flight (needs approval above the budget, funded from the reserve when one is named). Approve the agency's revised plan, when a draft revision exists. These are alternatives. |
| A re-allocation from last week's pack that was not made | Carry it forward with this week's evidence: the two-week returns of both campaigns and, for search, the headroom that the lost impression share shows. |
| Campaigns on plan, in their learning weeks or awaiting a method | One "No change" row per group, with the reason. |

Effects are estimates and are labelled as such:
- Moving an amount from one campaign to another: the amount times the receiving campaign's return over the last two
  full weeks, less the amount times the giving campaign's return over the same weeks.
- Cutting spend above plan: the cut times the extra sales per extra dollar since the campaign's first full week.
- Stopping a campaign: all its attributed sales for the remaining weeks are at risk, valued at its two-week return.
- Search headroom: this week's spend times the impression share lost to budget, divided by the impression share, at
  the same cost per click.
Every estimate is compared with this week's pace of spend and rounded to the nearest hundred.

## Competitor notes

- Grade each note by the source hierarchy in the notes workbook: Confirmed (a filing or the company's own release),
  Reported (trade press) or Single source (one outlet, no confirmation). Social media posts are never used.
- A single-source note is reported as such and never as fact.
- Last week's finding is withdrawn when a confirmed source this week contradicts it.
- Each note needs a unique number, a date published and a date read. A duplicate number is listed under the next
  free number until the analyst corrects the notes.

## Data protection

- The pack, the drafts and the result card carry aggregate figures only: totals and tiers, never member IDs, names,
  email addresses or postcodes, even when a source file holds them. Member-level sheets are recognised by their
  headers, set aside and never used.
- A request from an agency for member-level data is declined in the draft reply and referred to the Data protection
  officer, who alone can approve sharing under a data processing agreement.
````

## references/writing-the-narrative.md

````markdown
# Writing narrative.json

Start from working/cip-run/narrative_template.json and save the result as working/cip-run/narrative.json. Read
evidence.md in full first. It lists the week, the house rules and where each came from, the portfolio, every
campaign in rank order with its figures and row locators, the options with their estimates, the findings with the
facts the script found, the loyalty weeks, tiers and offers, the competitor notes with their grades and flags, last
week's decisions and questions, the mail and Teams messages word for word, the people named in the files and the
drafts the pack needs.

The narrative is written in two passes. In task "Drafts the insight pack" fill headline, summary, campaigns,
findings, loyalty, competitors, follow_up and questions, then run `cip.py check --stage pack`. In task "Drafts
options" fill options, drafts and manager_note, then run `cip.py check`. The quickest way is a short Python script
that reads analysis.json, holds your wording and writes narrative.json.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure (a difference, a share,
  a count), compute it with Python. Never do arithmetic in your head. Round only as evidence.md rounds.
- Cite sources as [S1] or [S1, S4] after the fact they support. Every comment, why, answer and rationale cites at
  least one source.
- Keep each status the script proposes. Change one only when the evidence shows the script missed something, and
  then say why in the text. Never mark an agency's explanation as supported because it sounds plausible: it is
  supported when the house data show the same thing.
- Judge campaigns by the house measure (attributed sales per dollar). Platform-reported returns are for information
  only. A campaign in its learning weeks is not judged on its return yet.
- Never invent a reason, a date, an owner or a source. "The agency says it is fine" is not evidence. Say what the
  data show and name who can confirm the rest.
- Present a single-source competitor note as "a blog reports", never as fact. Name the grade.
- Members appear only as totals and tiers. Never copy a member ID, a name, an email address or a postcode from any
  file, even when a file or a message contains them.
- The decider decides. Write options as choices with their evidence and risks, and decisions as requests. Nothing
  has been moved, sent, approved or agreed. Do not say that it has.
- Write short, plain sentences in formal British English. No contractions, no semicolons, no Markdown. Use dates
  like "Tuesday 17 November 2026". No adjective such as "significant" without a number.
- Money is in US dollars, written as plain numbers with separators in tables ("118,500") and as "US$118,500" in the
  headline and drafts when the context needs the sign.

## Fields

| Field | Pass | Content |
|---|---|---|
| headline | 1 | One sentence: how campaign sales did against plan and the campaign that needs a decision, with its key figures. About 200 characters, so the first page of the pack keeps its chart. |
| summary | 1 | Three short sentences with citations: the total against plan, the campaign over its limit with what it returns and the options for the decider, then the loyalty headline and the competitor change that matters most. |
| campaigns[] | 1 | One sentence per campaign (`comment`) on why it has its status, with its figures and a citation. For a campaign in its learning weeks, say when it will be judged. |
| findings[] | 1 | Keep `title`, `status` and the facts. `why`: why it matters to the decider in one or two sentences. `action`: what to do next, who does it and by when (leave it empty for Supported, Resolved, Set aside, Withdrawn and Not shared). `owner`: name and role from the files, or a role. |
| loyalty.paragraphs | 1 | One or two paragraphs: members, enrolments and active members against last week, points and liability, the offers that stand out, and what the checks found. |
| competitors.paragraphs | 1 | One paragraph on what changed at the watch-list competitors this week, by grade, and what bears on our campaigns. |
| competitors.questions_for_decider | 1 | Two or three questions for the decider that the competitor notes raise, for example on the dates of a rival's member promotion. Questions, never conclusions. |
| follow_up[] | 1 | One sentence per item from last week's pack: where it stands now and what happens next. |
| questions[] | 1 | Five to nine questions the decider is likely to ask, each with a suggested answer from the evidence and its `sources`. Cover the campaign over its limit, what happens without a decision, the agency's explanation, the options, the loyalty figures and the competitors. |
| options[] | 2 | For each option "For decision": `rationale` (the evidence for and against it, with citations, one to three sentences) and `risk` (the main risk in one sentence). For "No change" rows one short rationale is enough. |
| drafts[] | 2 | Messages for the user to review and send, never sent. One per agency in evidence.md's "Drafts this pack needs", covering all its items in one message. Add a check with the loyalty programme manager when the active member figures conflict, and a short cover note to the decider with the options. `to`, `cc`, `subject`, `body` (with line breaks, signed with the user's first name), `purpose`. Ask for a reply by the date at the top of evidence.md. |
| manager_note | 2 | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never show time saved as money. |

## A message to an agency

Ask one question per point, number the points, give the figure you hold for each and ask for the figure or the
method behind theirs. When an agency asks for member-level data, say that it cannot be shared under the policy,
offer tier-level totals, and say that the request goes to the Data protection officer. Never promise a date for a
decision that belongs to the decider.

## Example (one campaign, one finding, one option and one draft, from a different week)

```json
{
  "campaigns": [{"id": "C4", "comment": "Display spent 9,400 against 9,000 and returned 2.38 against a target of 2.5, the first week below target, so it stays on watch rather than under review [S1]."}],
  "findings": [{"id": "F2", "title": "C4's approved budget runs out on Thursday 3 December 2026", "status": "At risk",
    "why": "At this pace display stops before its last week, which carries the gift card offer [S1, S3].",
    "action": "Ask Litware by Tuesday 1 December 2026 to pace C4 to its remaining budget, and put the choice to the decider at the trading meeting.",
    "owner": "Alex Wilber, Head of performance marketing"}],
  "options": [{"id": "R-49-2", "rationale": "Search returned 4.31 over the last two weeks and lost 24% of its possible impressions to budget, so it has room for about 5,200 more a week [S1, S5].", "risk": "The two-week return may overstate what the extra spend brings once the cheapest searches are bought."}],
  "drafts": [{"to": "Kat Larsson, Account director, Litware", "cc": "Alex Wilber",
    "subject": "Display (C4) pacing: two questions before Tuesday",
    "body": "Hello Kat,\n\nDisplay (C4) has 4,100 of its 72,000 budget left with two weeks to run.\n\n1. Could you pace C4 to the remaining budget until our trading meeting on Tuesday 1 December?\n2. Could you send the frequency data behind the rise in cost per thousand?\n\nCould you reply by Monday 30 November 2026?\n\nThank you,\nErik",
    "purpose": "Hold display to its budget and ask for the data behind the price rise"}]
}
```

Then run `python3 working/cip-skill/cip.py check --work working/cip-run` and fix everything it lists.
````

## Its scripts (7): scripts/cip.py, scripts/cip_analyse.py, scripts/cip_build.py, scripts/cip_common.py, scripts/cip_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Campaign sales are 357,700 against a plan of 329,000 (8.7% above), but Autumn Rewards paid social (C2) is 31.7% above planned spend to date (118,500 against 90,000, limit 5%) and explains 28,500 of the 30,000 spent above plan. It returns 2.44 against a target of 3.2, and its extra spend since week 41 returned about 0.78 a dollar (Needs decision)
2. C2 has 1,500 of its 120,000 approved budget left and, at about 3,443 a day, passes it on Monday 16 November 2026, before the trading meeting on Tuesday 17 November and the booking cut-off on Wednesday 18 November (At risk)
3. Litware's reply to Q-45-1 is not supported: it claims prices rose about 18% and a platform return of 3.31, but the cost per thousand impressions rose 6.6% while impressions rose 48.7%, the house return is 2.44, and C2 cannot "land at plan" (Unsupported)
4. Litware's revised plan v3 (C2 at 165,000) is an unapproved draft. It is set aside and C2 is held to the approved 120,000 (Set aside)
5. R-45-1 (move 6,000 a week from display C4 to paid search C1) is three days past its due date and spend did not move. Search lost 29% of its possible impressions to budget, room for about 7,000 more a week (Needs decision)
6. Last week's approved pack gives 1,298,400 active members for week 45, up 1.5%. The loyalty platform, the source of record, shows 1,271,900, down 0.6% (Conflict)
7. Out of home (C8) has no clicks, and its orders and sales come from Proseware's model, whose calibration expired on 30 September 2026 (Partly supported)
8. Litware asks for member IDs and email addresses for a lookalike audience. No member data is used or drafted, the reply offers tier totals, and the member-level sheet in the loyalty extract is left out (Not shared)
9. F-45-04 (a blog said Northwind would cut its earn rate) is withdrawn because Northwind's own release (F-46-01) says the rate stays the same in 2027. Two single-source notes are reported as such (Withdrawn)
10. Two competitor notes carry F-46-07 and F-46-08 is missing from the sequence (Gap)
11. Proseware's tier figures for O-05 (7.0% to 22.0%) add up to the offer totals (93,500 of 900,000), so Q-45-2 closes (Resolved)
12. Early access brought 6,400 new members, 58.5% above the four-week average. Members, points and the liability roll forward, the tiers add up and member share matches the sales extract (Supported)

## What it gives back

- Insight pack workbook: Opens on a one-page summary with spend above plan by campaign, every campaign's status, the options and the checks. Workbook.
- Weekly insight pack: The result in brief, the findings with sources, the re-allocation options for the chief marketing officer and the questions for the agencies (unsent). Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
