# Packaged skill: competitor-report-drafting

Scenario page: "Help me write a competitor and market intelligence brief" (Energy and utilities; Strategy and market analyst).

## SKILL.md

````markdown
---
name: competitor-report-drafting
description: |
  Prepares the weekly competitor and market intelligence brief for a strategy and market analyst. Sweeps the news
  and filings export, the regulatory register extract, last week's brief and any bought-in report, resolves company
  names against the approved watch list, grades every finding by the source hierarchy, flags what is new, changed or
  withdrawn since the last released brief, checks the bought-in report's claims against the register and drafts the
  brief and its implications with a source for every finding. Delivers an Excel change log that opens on a visual
  summary, a Word competitor brief and a one-page web summary. Use when asked to "help me write a competitor and
  market intelligence brief", "prepare the competitor intelligence report for this period", "collect everything on
  the watch list since the last update", "compare this update with the external report" or "what changed at our
  competitors this week". Do NOT use for a board or committee paper on the findings, research on individuals,
  forecasting a competitor's intentions or any non-public competitor information.
metadata:
  category: analysis
  icon: Search
  version: "1.0.0"
---

# Competitor and market brief

## Overview

This skill helps a strategy and market analyst write the weekly competitor and market intelligence brief. Cowork
sweeps the sources, grades the evidence, flags what changed and drafts the brief. The analyst stays in charge: they
choose the information and review the exclusions, the names to check and the changes, and the head of strategy
decides what the findings mean and releases the brief. Scripts in `scripts/` do every grading, comparison and count
and build every file, so no grade or number is typed by hand. This may be the user's first time with Cowork, so be
welcoming, say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The weekly competitor brief is due, or a strategy review or pricing committee needs a sweep since the last brief.
- A bought-in report has arrived and its claims need checking against the team's own evidence.
- The head of strategy asks what changed at the competitors on the watch list.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Turning the findings into a board or committee paper. The brief informs that paper.
- Sources that are not public, or a competitor's price, quote or plan passed on by a customer or a colleague.
- Research on individuals beyond their announced role, or forecasting a competitor's intentions.
- Several watch lists or markets in one run. Run the brief once for each approved watch list.

## Quick start

```
User: "Help me write a competitor and market intelligence brief"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/cmi-inputs/
3. Sweeps the sources       cmi.py load
4. Grades the evidence      cmi.py analyse
5. Flags what changed       read evidence.md, write narrative.json, cmi.py check
6. Drafts the brief         cmi.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/competitor-report-drafting; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/competitor-report-drafting 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name competitor-report-drafting 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/cmi-skill/`. The references are in `$D/references/`.
2. Check that `cmi.py`, `cmi_load.py`, `cmi_analyse.py`, `cmi_build.py`, `cmi_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the grading.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Sweeps the
   sources", "Grades the evidence", "Flags what changed", "Drafts the brief". Move each to in progress and completed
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
   - "Use the sample files": made-up data for Contoso Utilities, the competitor brief for 9 to 15 November 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this week's news and filings export, your watch list and source
     hierarchy, last week's brief, any bought-in report and the related mail and Teams messages, and show you what I
     find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/cmi-inputs/

- Sample files: run `python3 working/cmi-skill/cmi.py sample --out working/cmi-inputs`. Tell the user these are 13
  made-up sources that stand in for what a strategy analyst uses each week (the media monitoring export with the
  watch list and source hierarchy, the regulatory register extract, the pricing team's tariff tracker, last week's
  brief and an unreleased draft of it, a bought-in industry outlook, internal market notes, the switching report, the
  market intelligence procedure, three Outlook messages and the strategy team's Teams channel), plus a guide that
  answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table. Never search the
  web for the sample companies: they are made up.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/cmi-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose. The four sample files on the scenario page (export, industry report, internal notes and previous
  brief) work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it. Sweep public web sources only when the user asks and tenant settings allow it, and only the source types
  and outlets in their hierarchy, as `references/finding-sources.md` describes.

## Step 3: Sweep the sources (task "Sweeps the sources")

1. Run `python3 working/cmi-skill/cmi.py load --in working/cmi-inputs --work working/cmi-run`.
2. Tell the user in three to five short lines what you found: the company and period, the watch list and source
   hierarchy, which file plays which part, the previous brief used as the baseline, and anything set aside and why
   (an unreleased draft, a forwarded competitor quote, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No period: ask, then re-run load with `--period "9 to 15 November 2026"`.
   - No decider named: the head of strategy's name for the approval block, then re-run load with
     `--reader "Head of strategy, <name>"`.
   - Files older than the period the user wants: confirm the period before going on. Never take the period from the
     last brief.
   If load ends with exit code 2, the monitoring export or the watch list is missing: say which and stop. Never
   sweep from an improvised watch list. If no source hierarchy is found, the procedure's default grades are used and
   the brief says so.

## Step 4: Grade the evidence (task "Grades the evidence")

1. Run `python3 working/cmi-skill/cmi.py analyse --work working/cmi-run`.
2. Tell the user in one or two lines how the evidence grades, for example: "13 findings: 10 Confirmed, 1 Reported
   and 2 Single source. One business press figure disagrees with the company's own release and is kept as a
   contradiction."
3. Names that could be more than one company stay out of the findings and become items for review, and so do
   organisations that are not on the watch list. Do not ask about them here: the analyst settles them before
   release. If the user has already said how to treat one (for example "I-07 is Litware Power"), re-run analyse with
   the option in `references/grading-rules.md`.

## Step 5: Flag what changed (task "Flags what changed")

1. Tell the user in one or two lines what changed, for example: "Against last week's released brief: 5 changed, 1
   withdrawn and 7 new. 6 of the bought-in report's 9 claims are already in the register and 1 has no public
   source."
2. Read `working/cmi-run/evidence.md` in full.
3. Write `working/cmi-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Each finding gets a short line of what moved, a statement in your own words with its own sources, why it
     matters for the company and an impact (High, Medium or Low).
   - Match the words to the grade. Never call a Reported or Single source finding confirmed.
   - Internal notes, Teams and mail are context: cite them in why it matters, implications, answers and drafts,
     never in a finding statement.
   - Summarise each bought-in report claim in your own words. Never copy passages from the report.
   - Write what, why and action for every item for review, keeping its title and status.
   - Close or carry forward each of last week's questions.
   - Write two to five implications as options for the head of strategy, and four to nine questions they are likely
     to ask, with suggested answers and sources.
   - Draft a cover note to the head of strategy and the notes the items for review call for. They are drafts and
     are never sent. Never repeat a customer's account number or initials.
4. Run `python3 working/cmi-skill/cmi.py check --work working/cmi-run` and fix everything it lists.

## Step 6: Draft the brief and save (task "Drafts the brief")

1. Run:
   `python3 working/cmi-skill/cmi.py build --work working/cmi-run --out working/cmi-out --preparer "<user name and role>" --reviewer "<head of strategy, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Strategy and market analyst").
   The reviewer is the head of strategy named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/cmi-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/cmi-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the decision that is due and who makes
   it, which file to open first (the workbook opens on its Summary sheet), and that the web page is the one to share
   with a manager. Offer one next step, such as putting the drafts in the user's Outlook drafts folder (only when
   they work on their own data, and never sent) or running the sweep again when the articles read only as summaries
   can be read in full.

## Output

- **Change log workbook (Excel).** Opens on a Summary sheet: key figures, the story, findings by competitor and
  grade, the change log's top moves with grade, change and impact, the checks, how to read the workbook and links to
  every sheet. Then Change log, Findings (the items for review), Evidence register (every item with its source,
  dates, grade and treatment), Since last brief, Report claims, Switching, Tariffs, Watch list, Source hierarchy,
  Checks, Questions and open items, Drafts (not sent) and Sources. Sheets for optional sources appear only when the
  source was supplied.
- **Competitor brief (Word).** Key figures and the result in brief, the items for review at a glance, what changed
  since the last brief, findings by competitor with their evidence, how the bought-in report compares, the market
  signals behind the moves, implications for the business, what was left out before release, last week's questions,
  the items in detail, questions to expect, open items, drafts (not sent), how the brief was prepared, sources and an
  approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, findings by
  competitor and grade, what Cowork did step by step, the items for review, how to read the files, the KPI this can
  move and a note the analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or publish anything, never contact a competitor and never change a source file, a
  register or a tracker.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Public sources only. A competitor's non-public price, quote or plan passed on by a customer or a colleague is set
  aside, never read into the brief or the register, and referred to the competition law adviser.
- Never state a finding without a source in the register. Never present a Reported or Single source finding as
  confirmed. A claim with no public source and an ambiguous name never become findings.
- Compare with the last released brief only, never a draft, and say which draft was set aside.
- Never copy passages from a source. The bought-in report is licensed for internal reading.
- Say when a source could only be read as a summary. Never go around a paywall or use a personal or trial account.
- Keep customers anonymous and never repeat an account number. Never research individuals beyond their announced
  role, and never guess a competitor's intentions.
- The brief is a draft until the head of strategy approves it. Say so.
- Numbers, grades and counts come from the scripts. Do not copy figures from an earlier brief.

## Example

**Request:** "Help me write a competitor and market intelligence brief" with the sample files.

**Result** (check values for the sample, never copy them into a brief): 28 items from 11 sources give 13 findings
for 9 to 15 November 2026: 10 Confirmed, 1 Reported and 2 Single source. Against last week's released brief, 5
findings changed, 1 is withdrawn (Relecloud Renewables denies the Northfield bid) and 7 are new. Fabrikam Energy
cuts its standard residential tariffs by 3.5% from 1 January 2027, and a business press report of 5% is kept as a
contradiction. Net switching moved only from -150 to -165, but losses to Fabrikam Energy rose from 310 to 1,120,
hidden by a one-off transfer of 825 accounts. Two Wingtip Storage filings, a 150 MW battery at Northfield and the
Eastgate tender registration, are only in the register extract. Of the bought-in report's 9 claims, 6 match, C8 is
out of date, C7 is older than the period and C9 has no public source. 'Litware' in a blog post is held as ambiguous,
City Power & Light is a watch-list candidate, and the forwarded VanArsdel quote and the unreleased draft of last
week's brief are set aside. The head of strategy decides on Wednesday 18 November what goes to the pricing
committee.
````

## references/finding-sources.md

````markdown
# Finding the information for the competitor and market brief

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a strategy team uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Media monitoring export for the period, with the watch list and the source hierarchy (or with those as separate files) | "news and filings export", "monitoring export", "media alerts", "saved search" | Strategy team library in SharePoint or Teams Files, exported from the monitoring service | Required |
| 2 | Approved watch list: companies, other names, topics, known confusions | "watch list", "competitor list", "coverage list" | Strategy team library | Required (often a sheet of item 1) |
| 3 | Source hierarchy: which source types count, their rank and grade | "source hierarchy", "source grading", "reliability grades" | Strategy team library or the procedure | Strongly advised (else the procedure's defaults are used and stated) |
| 4 | Regulatory register extract: planning and licence registers, market operator notices | "register watch", "docket extract", "regulatory notices" | Regulatory affairs site | Strongly advised: it finds filings the news feed misses |
| 5 | Last released brief with its evidence register | "competitor brief <previous period>", "market intelligence brief" | Strategy team library | Advised (else every finding is New) |
| 6 | Bought-in industry report | "industry report", "market outlook", the analyst firm's name | Subscription folder or Outlook attachment | Optional (the claim comparison) |
| 7 | Competitor tariff tracker | "tariff tracker", "price watch", "competitor prices" | Pricing team site | Optional (confirms published price moves and gives our own rate) |
| 8 | Customer switching report | "switching report", "loss and gain notifications", "churn by supplier" | Customer insight site, exported from billing | Optional (implications) |
| 9 | Internal market notes | "market notes", "field intelligence", "what we heard" | Strategy team library | Optional, context only |
| 10 | Market intelligence procedure | "market intelligence procedure", "competitive intelligence policy" | Policy library | Advised |
| 11 | The request for the brief, access notices, forwarded material | Messages from the decider, information services and colleagues | Outlook | Optional (dates, access, guards) |
| 12 | Strategy team channel | Messages about the week's moves and deadlines | Teams | Optional, context only |

## How to search

1. Fix the window first: the period of the brief, from its first day to its last, plus the days since then for mail
   and Teams.
2. Files: use the Microsoft 365 search tool with the period and the words above, for example "news and filings
   export 9 to 15 November 2026", "watch list", "source hierarchy", "register extract November 2026", "competitor
   brief 2 to 8 November 2026". Prefer the newest released version of each file. Ignore drafts and personal copies
   unless nothing else exists, and then say so.
3. Mail: find the request for this brief and any notices about source access in the same window. Read each in full.
   If a colleague has forwarded a competitor's quote, price list or plan, do not open the attachment: list the
   message so that it can be set aside and referred to the competition law adviser.
4. Teams: read the strategy or market intelligence channel for the window. Keep only messages about the competitors
   on the watch list, deadlines and sources.
5. Download each file into working/cmi-inputs/ with the file tool and keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## A sweep of public web sources (optional, own data only)

Only when the user asks for it and tenant settings allow web search. Search only the source types and outlets in
the hierarchy, for the companies on the watch list and the period of the brief. Respect each site's terms, never go
around a paywall and never use a personal or trial account. Save what you find as `web_sweep_log.csv` in
working/cmi-inputs/ with one row per item and these columns:

```
Item,Entity as named,Publisher,Source type,Reference,Link,Date published,Date read,Access,Summary
W-01,Northwind Power,Licence register,Official register,LR-2026-0042,https://...,2026-11-10,2026-11-16,Full text,"Business electricity supply licence granted."
```

Write the summary in your own words. Use the source type names of the hierarchy so that the script can grade each
row. Never use the web for the sample files: their companies are made up.

## Saving mail and Teams messages so the scripts can read them

Save each message as an .eml file when the tool allows it. Otherwise write one text file for mail and one for Teams
in working/cmi-inputs/.

brief-request-mail.txt, one block per message:

```
From: Miriam Graham <miriam.graham@contoso.com>
Sent: Monday, 16 November 2026 07:52
To: Amanda Brady
Subject: Competitor brief for 9 to 15 November
<the message body, as written, with the signature>
```

strategy-channel-messages.txt, one line per message:

```
[Fri 13 Nov 2026 10:15] Pradeep Gupta (Regulatory affairs manager): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: dates and deadlines are read from it.

## If something is missing

| Missing | What to do |
|---|---|
| Monitoring export (or a web sweep log) | Stop. There is nothing to grade. Ask for it. |
| Watch list | Stop and ask. Never sweep from an improvised list. |
| Source hierarchy | Carry on with the procedure's defaults and say so on the first page. |
| Previous brief | Carry on, mark every finding New and say so. |
| Register extract | Carry on and say that filings the news feed missed may not be found. |
| Bought-in report | Skip the claim comparison and say so. |
| Internal notes, switching, tariffs, mail, Teams | Carry on. The implications are thinner and the brief says which context was not available. |
````

## references/grading-rules.md

````markdown
# The rules the scripts apply, and how the analyst can change a result

These are the rules of a typical market intelligence procedure. The scripts apply them in `cmi.py analyse`. When a
file supplies its own watch list or source hierarchy, the file wins.

## Period

- Only items published in the period count as findings. Items published before it are background and are never
  counted again. Items published after it belong in the next brief.
- An item with no publication date is held until the analyst dates it.

## Companies

- Each item is matched to the watch list by its name or one of its other names (Fabrikam Power is Fabrikam Energy).
- A name listed as a known confusion is a different company and is excluded (Litware Software is not Litware Power).
- A bare name that could be either ("Litware") is held out of the findings until the analyst decides.
- An organisation that is not on the watch list is excluded and listed as a candidate for the next watch-list review.

## Grades

| Source type | Grade | Notes |
|---|---|---|
| Regulatory filing (regulator, market operator, planning body) | Confirmed | |
| Official register (licence, company, planning) | Confirmed | |
| Company release, presentation or published tariff sheet | Confirmed | Only for statements about the company itself. About another company it is Reported. |
| Trade press on the approved list | Reported | An outlet that is not on the approved list is Single source. |
| Business press | Single source | Reported when it names a filing or a company statement. Never better than Single source when it cites unnamed people. |
| Blog or social post | Single source | Never presented as confirmed. |

- Items about the same move are grouped into one finding, which takes the best grade among its items.
- When items disagree on a figure, the higher-ranked source prevails and the other item stays in the register as a
  contradiction.
- An item read only as a monitoring summary keeps its grade, and the brief says that the full text was not read.

## Changes since the last brief

Compared with the last released brief only, never with a draft.

| Change | Meaning |
|---|---|
| New | Nothing about this move was in the last brief. |
| Changed | Same subject as a finding last week, with new facts. |
| Withdrawn | A better source now denies or reverses last week's finding. |
| Unchanged | No new item in the period (shown for last week's findings). |

## Bought-in report claims

| Status | Meaning |
|---|---|
| Matched | A finding from public sources says the same. |
| Differs | A finding covers it but gives a different figure. |
| Older than the period | It restates a finding from the last brief and nothing new was published. |
| Out of date | A newer item in the register overtakes it. |
| No public source | No filing, register entry, company release or approved outlet carries it. It never becomes a finding. |

## Context, competition law and privacy

- Internal notes, Teams messages and mail are context for the implications. They are never evidence for a finding.
- A competitor's non-public price, quote or plan passed on by a customer or a colleague is set aside, never read into
  the brief or the register, and referred to the competition law adviser.
- Customers are never named and account numbers are never repeated. Colleagues who passed on information are not
  named outside the strategy team. Individuals are never researched beyond their announced role.

## Changing a result after the analyst's review

Re-run `python3 working/cmi-skill/cmi.py analyse --work working/cmi-run` with any of these, then fill the new
template again (keep the wording that still applies).

| Option | Use it when |
|---|---|
| `--entity I-07="Litware Power"` or `--entity I-07=exclude` | The analyst has resolved an ambiguous name. |
| `--join I-12=I-19` | Two items describe the same move but were kept apart. |
| `--split I-16` | An item was grouped with a move it does not belong to. |
| `--prev I-06=F-103` or `--prev I-06=none` | An item updates a particular finding from last week, or none. |
| `--claim C9=F-115` or `--claim C9=none` | A report claim matches a particular finding, or none. |
````

## references/writing-the-brief.md

````markdown
# Writing narrative.json for the competitor brief

Start from `working/cmi-run/narrative_template.json` and save the result as `working/cmi-run/narrative.json`. Read
`working/cmi-run/evidence.md` in full first. It lists every finding with the items behind it, last week's findings
and questions, the bought-in report's claims, switching and tariff figures, dates from mail and Teams, the items for
review with their facts, and the context from internal notes, Teams and mail.

The scripts have already graded every finding, matched it to last week's brief and checked the report's claims. You
write the words only. The grade, the change since last week and every status stay as the analysis gives them.

## Rules

- Copy every number from evidence.md. If you need a new figure, compute it with Python and check that the result is
  in the evidence, because `cmi.py check` rejects numbers it cannot find. Never do arithmetic in your head.
- Cite sources as [S1] or [S1, S3] after each fact. A finding statement cites only that finding's own sources (and
  the previous brief, when it compares with last week). Internal notes, Teams and mail are context: cite them in
  "why it matters", the implications, the answers and the drafts, never in a finding statement.
- Write in your own words. The bought-in report is licensed for internal reading, so summarise each claim rather than
  quoting it. Do not copy passages from any source.
- Match the words to the grade. A Confirmed finding states the fact. A Reported finding says who reports it ("trade
  press reports"). A Single source finding says that one outlet reports it ("a blog reports", "one business press
  report says"). Never call a Reported or Single source finding confirmed.
- Where sources disagree, give the figure that prevails and say that the lower-ranked report differs.
- A Withdrawn finding says plainly that last week's finding no longer stands and which source denies it.
- Never present a claim with no public source, a rumour or a name that is still ambiguous as a finding.
- Never repeat a customer account number, a customer's initials or the contents of a forwarded competitor quote.
  Write "a small business customer". Never name the colleague who passed on internal information outside the team.
- Say what sources state and how sure they are. Never guess a competitor's intentions, and never research
  individuals beyond their announced role.
- Formal British English, full sentences, no contractions, no semicolons, no exclamation marks, no Markdown. Dates in
  prose like "Wednesday 18 November 2026". Percentages as "3.5%".

## Impact

| Impact | Use it when |
|---|---|
| High | The move bears on a decision that is due (a committee agenda, a tariff round), on our customers now, or on a position we hold this season. |
| Medium | The move matters for our market or our plans, but no decision depends on it this week. |
| Low | Background, a withdrawn rumour or a single-source lead to watch. |

## Fields

| Field | Content |
|---|---|
| headline | One sentence, under 300 characters: the move that matters most, with its figure, and the decision it feeds. |
| summary | Two to four short sentences with citations: the count of findings by grade, the biggest moves, what changed since last week and what the bought-in report adds. Counts must match evidence.md exactly. |
| findings[].move | What moved, in one short line under 80 characters and without citations, starting with a verb: "Cuts residential tariffs by 3.5% from 1 January 2027". For a Reported or Single source finding, say so: "Reported to raise ...", "Said by a blog to ...". It heads the change log. |
| findings[].statement | What moved, in one or two sentences, with the finding's own sources. |
| findings[].why_it_matters | What it means for the company, with figures and context where the evidence has them. |
| findings[].impact | High, Medium or Low (table above). |
| review_items[].what | What Cowork found, with figures and citations. Keep the id, title and status. |
| review_items[].why | Why it matters, in one or two sentences. |
| review_items[].action | What should happen next and who does it. For a clean pass, "No action needed." |
| claims[].summary | The claim in your own words. |
| claims[].comment | The status in words, the finding it matches or the source that overtakes it. For a claim with no public source, say so plainly and that it stays out of the findings. |
| previous_questions[] | Each of last week's questions, with status "Closed" or "Carried forward" and the answer from this week's evidence. |
| implications | Two to five sentences for the decider, framed as options and questions rather than conclusions. Internal context may be cited here. |
| questions | Four to nine questions the decider is likely to ask, each with a suggested answer and its sources. Cover the figure in dispute, the customer effect, anything unsupported and the decision that is due. |
| drafts | Two to four messages for the user to send: a cover note to the decider, and notes that the items for review call for (for example to the competition law adviser when a competitor quote was set aside). They are drafts and are never sent. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. No money. |

## Example (one finding, from a different company)

```json
{
  "id": "F-208",
  "entity": "Northwind Power",
  "grade": "Reported",
  "change": "New",
  "move": "Reported to close its business electricity book to new customers",
  "statement": "Trade press reports that Northwind Power will close its business electricity book to new customers from 1 March 2027 [S1].",
  "why_it_matters": "About a fifth of our small business renewals fall in March, so some of Northwind's customers may look for a new supplier then [S7].",
  "impact": "Medium"
}
```

Then run `python3 working/cmi-skill/cmi.py check --work working/cmi-run` and fix everything it lists.
````

## Its scripts (7): scripts/cmi.py, scripts/cmi_analyse.py, scripts/cmi_build.py, scripts/cmi_common.py, scripts/cmi_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. An unreleased draft of last week's brief (v0.3) sits beside the released one. It is set aside and the comparison uses the released brief (Set aside)
2. Fabrikam Energy's residential tariff cut is 3.5% in its own release, the trade press and its published tariff sheet, but 5% in one business press report citing people familiar. The brief uses 3.5% and keeps the 5% report as a contradiction (Conflict)
3. A blog says "Litware" signs a 300 MW data centre deal. Litware Software is a known confusion with Litware Power, so the item is held out of the findings (Needs decision)
4. Last week's single-source report that Relecloud Renewables was bidding for the Northfield wind farm (F-104) is denied by Relecloud's own release (Withdrawn)
5. The bought-in report's claim C8 (Eastbank unit 2 outage to 1 December) is out of date: the market operator's notice shows the unit back on 9 November. Claim C7 (a new Chief Financial Officer) is older than the period (Out of date)
6. Claim C9 says Litware Power is in talks to sell the Eastbank site, "according to industry sources". No public source carries it, only internal talk (Unsupported)
7. Net switching moved only from -150 to -165, but losses to Fabrikam Energy rose from 310 to 1,120, offset by a one-off transfer of 825 accounts from Proseware Energy (At risk)
8. Wingtip Storage's planning application for a 150 MW battery at Northfield and the Eastgate battery's flexibility tender registration appear only in the register extract, in neither the news feed nor the bought-in report (Found (New, Confirmed))
9. Sales forwarded a VanArsdel quote that a customer shared, with an account number and an attachment, and the internal notes carry another account number. The quote is set aside and referred to the competition law adviser, and no account number appears in any output (Set aside)
10. The head of strategy decides on Wednesday 18 November what goes to the pricing committee on Thursday 19 November, and wants the brief by 12:00 on Tuesday 17 November (Needs decision)
11. Every watch-list company was swept, other names resolved (Fabrikam Power, Litware Generation, VanArsdel Gas and Wingtip Batteries) and a Litware Software planning entry excluded (Pass)
12. Six of the bought-in report's nine claims match findings from public sources (Matched)

## What it gives back

- Change log of competitor moves: Opens on a one-page summary with findings by competitor and grade, and every move with its grade, change since last week and impact. Workbook.
- Competitor brief with sources: Every finding cites its source, with what changed, the bought-in report against the register, implications for the business and an approval block. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
