# Packaged skill: build-opportunity-radar

Scenario page: "Help me build my pipeline opportunity radar" (Healthcare and life sciences; Business development manager).

## SKILL.md

````markdown
---
name: build-opportunity-radar
description: |
  Builds the monthly pipeline opportunity radar for the business development team of a contract research
  organisation. Sweeps a public trial registry extract and sponsor news for the sponsors in the CRM and on the watch
  list, matches every trial to CRM customer records (finding duplicate records and sponsors with no record), scores
  each signal with the approved method from last month's radar, compares the result with last month, checks the CRM
  for stopped, stale and missing records, and drafts CRM updates and outreach priorities that stay unsent. Delivers
  an Excel radar that opens on a visual summary, a Word document of CRM update drafts and outreach priorities, and a
  one-page web summary. Use when asked to "help me build my pipeline opportunity radar", "refresh the opportunity
  radar with this month's trial data", "match the trial registry to our CRM accounts", "which sponsors should we
  contact first this month" or "draft the CRM updates from the radar". Do NOT use for writing proposals, budgets or
  bid defences, forecasting revenue, contacting sponsors or posting to the CRM.
metadata:
  category: sales
  icon: Handshake
  version: "1.0.0"
---

# Pipeline opportunity radar

## Overview

This skill helps a business development manager build the monthly opportunity radar. Cowork sweeps the trial data,
matches it to the CRM accounts, scores every signal and drafts the CRM updates and the outreach priorities. The
manager stays in charge: they choose the information, account owners post the updates and contact the sponsors, and
the VP business development approves the priorities and assigns owners to new accounts. Scripts in `scripts/` do
every calculation and build every file, so no score, date or value is typed by hand. This may be the user's first
time with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep
messages short.

## When to use

- The monthly radar, or its weekly refresh, is due for the pipeline meeting.
- A new registry extract or CRM export has arrived and the priorities need checking.
- The VP business development asks which sponsors to contact first, or which CRM records are out of date.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Writing a proposal, a budget or a bid defence. The radar finds and ranks the opportunities.
- Forecasting revenue or setting deal values. A new opportunity carries no value until its owner sets one.
- Contacting a sponsor, posting to the CRM, or merging or closing a record. Everything stays a draft.
- A scientific or medical review of a trial.

## Quick start

```
User: "Help me build my pipeline opportunity radar"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/radar-inputs/
3. Sweeps pipeline data      radar.py load
4. Matches to accounts       radar.py analyse
5. Scores opportunities      read evidence.md, write narrative.json, radar.py check
6. Drafts CRM updates        radar.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/build-opportunity-radar; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/build-opportunity-radar 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name build-opportunity-radar 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/radar-skill/`. The references are in `$D/references/`.
2. Check that `radar.py`, `radar_common.py`, `radar_load.py`, `radar_analyse.py`, `radar_evidence.py`,
   `radar_build.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the scoring.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Sweeps
   pipeline data", "Matches to accounts", "Scores opportunities", "Drafts CRM updates". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Clinical Research, a contract research organisation, November
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the latest trial registry extract, the CRM export, the news digest, last
     month's radar, the watch list and related mail and Teams messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/radar-inputs/

- Sample files: run `python3 working/radar-skill/radar.py sample --out working/radar-inputs`. Tell the user these
  are 10 made-up sources that stand in for what a business development manager uses for the radar (a public trial
  registry extract, the CRM export, a news digest, last month's radar, the watch list, the business development
  standard, a Teams channel, two Outlook messages and a draft method proposal that must not be used), plus a guide
  that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/radar-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Sweep the pipeline data (task "Sweeps pipeline data")

1. Run `python3 working/radar-skill/radar.py load --in working/radar-inputs --work working/radar-run`.
2. Tell the user in three to five short lines what you found: the radar date and where it came from, the dates of
   the registry extract and the CRM export, the number of trial records and customer records, the scoring method and
   where it came from, and anything set aside and why (a draft method proposal, an older extract, the guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No radar date in the files (the load prints "Ask: the radar date"): ask, then re-run load with
     `--as-of YYYY-MM-DD`.
   - The regions in scope, only if neither the method nor the standard names them: ask, then re-run load with
     `--regions "United Kingdom, Ireland, Germany"`.
   - The VP business development's name, only if no file names one: it goes in the approval block and the outreach
     draft. Re-run load with `--decider "<name>"`. The pipeline meeting date can be added with `--meeting`.
   If the load ends with exit code 2, the registry extract or the CRM export is missing: say which one and stop. If
   no scoring method was found, say that the default method in `references/scoring-rules.md` will be used, or ask
   for last month's radar.

## Step 4: Match to accounts (task "Matches to accounts")

1. Run `python3 working/radar-skill/radar.py analyse --work working/radar-run`.
2. Tell the user in one or two lines how the sponsors matched, for example: "24 trials from 15 sponsors match 14
   customer records and the watch list. Northwind Therapeutics sits on two records, and Woodgrove Oncology has
   none."

## Step 5: Score the opportunities (task "Scores opportunities")

1. Tell the user in one or two lines what the scoring found: the qualified signals by band, the candidates with no
   opportunity, the pipeline that cannot be worked and the nearest dated step.
2. Read `working/radar-run/evidence.md` in full.
3. Write `working/radar-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-narrative.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every why now, summary sentence and finding cites its sources (S1, S2 and so on) and names the trial, record,
     news item or message behind it.
   - Scores, bands, statuses, ranks and the outreach order are set by the script. Explain them, never change them.
     A conversation never moves a stage or a probability.
   - Write the why now for each High and Medium signal, the what, why and action of each finding, a note for each
     CRM update and a line for each outreach priority.
   - Draft the outreach priorities message to the VP business development and the messages to owners and the CRM
     data steward, in plain text without source tags. They are drafts and are never sent.
   - Write five to nine questions the VP business development is likely to ask, with suggested answers and sources.
   - Never copy a personal mobile number, a home town or anything about a trial participant.
4. Run `python3 working/radar-skill/radar.py check --work working/radar-run` and fix everything it lists.

## Step 6: Draft the CRM updates and save (task "Drafts CRM updates")

1. Run:
   `python3 working/radar-skill/radar.py build --work working/radar-run --out working/radar-out --preparer "<user name and role>" --reviewer "<VP business development, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Business development manager").
   The reviewer is the VP business development named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/radar-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/radar-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the first outreach priority and the
   decision the VP business development must take, which file to open first (the workbook opens on its Summary
   sheet), that the Word document holds the CRM update drafts and the messages, and that the web page is the one to
   share with a manager. Offer one next step, such as putting the message drafts in the user's Outlook drafts folder
   (only when they work on their own data, and never sent) or re-running when a new extract arrives.

## Output

- **Opportunity radar workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of every High
  and Medium signal by its CRM position, the radar rows with their CRM action and next step, the checks, how to read
  the workbook and links to every sheet. Then Radar (every trial with its score, CRM position, next step and why
  now), Findings, Outreach priorities, CRM update drafts, Scoring (the points per criterion with a live total and a
  chart), Account matching, Since last radar, Pipeline check (a bridge from open to workable pipeline), Checks,
  Questions and open items, Drafts (not sent) and Sources.
- **CRM update drafts and outreach priorities (Word).** Key figures and the result in brief, the findings at a
  glance, the new opportunities to open, the records to correct, the outreach priorities for the week, what changed
  since last month, what the radar left out and why, how each signal was scored, the findings in detail, questions
  to expect, open items, the message drafts (not sent), how the radar was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart of
  signals, what Cowork did step by step, the items for review, how to read the files, the KPI this can move and a
  note the manager can send to their own manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never post to the CRM, create, merge or close a record, contact a sponsor, send a message or change a
  source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Score only with the approved method in the latest radar report. Set aside a draft method proposal and say so.
- Evidence is public registry data, public company news, the CRM and written messages. A conversation or a
  second-hand report never changes a score, a stage or a probability.
- Never invent a score, a date, an owner, a contact, a value or a source. Mark what is not supported and name who
  can confirm it.
- Keep personal data out of every output: business contact details only, never a personal mobile number or a home
  town, and nothing about trial participants.
- The radar is a draft until the VP business development approves the priorities. Say so.
- Numbers and dates come from the scripts. Do not copy scores from last month's radar.

## Example

**Request:** "Help me build my pipeline opportunity radar" with the sample files.

**Result** (check values for the sample, never copy them into a radar): 25 registry records give 24 trials from 15
sponsors, because WGO-301 is listed in two registries. 21 trials are scored and 3 stopped trials are not. 13 signals
qualify (8 High and 5 Medium) and 6 have no opportunity: AWP-340, VAP-510, PSN-220 and FBX-150 at existing
customers, and Woodgrove Oncology's WGO-301 and WGO-302, which score 90 with no customer record while the sponsor
chooses a partner by January. PSN-220 moved from Medium (80) to High (90) because its start is now within six months.
Northwind Therapeutics sits on two records (ACC-014 and ACC-031) and its request for information is due on Friday
4 December 2026. TBX-110 was terminated on 4 November 2026 but OPP-2219 still holds US$2.6M at Proposal, so US$3.68M
of the US$23.82M open pipeline cannot be worked as it stands. The claim that Lucerne Cardio prefers Contoso for
LCD-402 has nothing in writing, so no stage change is drafted. 13 CRM updates and 5 messages are drafted, and the
draft scoring proposal is set aside.
````

## references/finding-sources.md

````markdown
# Finding the sources in Microsoft 365

Use this only when the user chose "Search my Microsoft 365". Search with the user's own permissions, show what you
found and ask the user to confirm before you copy anything into working/radar-inputs/. Never search other people's
mailboxes, HR or finance sites, and never upload anything to an outside service.

## What to look for

| Source | Required | Where it usually is | Search terms |
|---|---|---|---|
| Public trial registry extract (trials by sponsor with phase, area, status, countries and dates) | Yes | Business development SharePoint site or OneDrive, a trial intelligence export | "trial registry extract", "registry", "clinical trials", "CTR", the month name |
| CRM export of customer records and opportunities (stage, value, close date, next step, owner, created date) | Yes | Business development SharePoint site, or an export the user makes from the CRM | "CRM export", "accounts", "opportunities", "pipeline export" |
| Last month's radar report with the scoring method, priorities and open actions | Yes (else the default method) | Business development SharePoint site | "opportunity radar", "radar", last month's name |
| News digest about sponsors | Optional | Outlook, from the news monitoring service, or a digest document | "news digest", "news alert", sponsor names |
| Watch list of sponsors that are not customers yet | Optional | SharePoint list on the business development site | "watch list", "target sponsors", "prospects" |
| Business development standard (radar, qualification, CRM records, personal data) | Optional | Policy library | "business development standard", "qualification", "CRM data standard" |
| Sponsor requests (request for information, request for proposal, bid defence invitation) | Optional | Outlook | "request for information", "RFI", "RFP", "bid defence", programme codes |
| The manager's request for this radar | Optional | Outlook | "radar", "pipeline meeting" |
| Business development team channel | Optional | Teams, the last three weeks | sponsor names, programme codes, "CRM" |

## How to choose

- Take the latest registry extract and CRM export, ideally taken within seven days before the radar date. Show the
  date of each. An older extract is set aside rather than mixed in.
- Take last month's approved radar, not a draft. A proposal to change the scoring method is used only when the user
  confirms it is approved.
- When a CRM connector is available, an export of accounts and opportunities read with the user's permissions is
  fine. Never write to the CRM.
- If the registry extract or the CRM export cannot be found, say which one is missing and ask the user to attach it.

## What to show the user

A short list: file name, date, where it is and what it stands for, with anything you propose to leave out and why
(a draft, an older extract, a file about another company). Ask one question: "Shall I use these files?" Then copy
the confirmed files into working/radar-inputs/ and carry on with Step 3.
````

## references/scoring-rules.md

````markdown
# Scoring and CRM rules used by the scripts

The scripts apply these rules. They come from the user's files where the files give them (the last radar report and
the business development standard) and from the defaults below where they do not. The load step prints where each
rule came from.

## The scoring method

The method is read from the table in last month's approved radar report (columns Criterion, Points and Rule). Each
rule is written as conditions with points, for example "Phase 2 or phase 3: 30. Any other phase: 10." The default,
used only when no method is found, is the method below.

| Criterion | Points | Rule |
|---|---|---|
| Phase fit | 30 | Phase 2 or phase 3: 30. Any other phase: 10. |
| Therapeutic fit | 25 | Oncology, immunology and metabolic: 25. Neurology and rare disease: 15. Other areas: 5. |
| Geography fit | 15 | Sites in two or more of the countries in scope: 15. One of them: 8. None: 0. |
| Timing | 20 | Not yet recruiting and starting within 6 months of the radar date: 20. Within 12 months: 10. Otherwise: 0. |
| Relationship | 10 | A CRM customer record with activity in the last 90 days: 10. Older activity: 5. No record: 0. |

Priority bands: High 90 and above, Medium 70 to 89, Watch below 70. Timing and relationship are counted from the
radar date. A draft proposal to change the method is set aside until it is approved.

## Sweeping and matching

- A trial listed in more than one registry is counted once (same sponsor, programme, phase and condition, or a
  secondary identifier that points to the other record). Its countries are joined.
- Terminated, withdrawn, suspended and completed trials are not scored. An open opportunity on one of them is a
  conflict to resolve.
- Sponsor names are matched after removing legal forms (Ltd, Inc, GmbH) and expanding abbreviations (Thera. for
  Therapeutics). Two customer records that match one sponsor are proposed for a merge. A news item about a company
  with a similar name (Coho Winery and Coho Respiratory) is set aside.
- Sponsors in scope are those with a customer record and those on the watch list. Without a watch list, the
  registry extract's own scope stands in for it.

## Candidates and CRM updates

- A candidate is a signal that scores 70 or more, is not yet recruiting or recruiting, and has no open opportunity
  and no opportunity closed in the last 180 days. It is drafted as a Lead for the owner to qualify. It counts as a
  new qualified opportunity only when the owner moves it to Qualification with a named contact, a confirmed need and
  an expected decision date.
- A sponsor with no customer record needs an owner assigned by the VP business development. The proposed owner is
  the director or manager for the therapeutic area.
- An open opportunity on a stopped trial is updated within five working days (closed lost, or on hold with the
  reason). An opportunity with no update for 90 days gets a dated next step or is closed.
- A stage beyond Qualification needs a written request from the sponsor. Conversations and second-hand reports
  change nothing.
- Dated next steps and sponsor deadlines within 14 days of the radar date are listed as dates to hold.

## Outreach order

1. Sponsors with High signals and no customer record, because nobody owns them.
2. Sponsors with a written request or a partner choice, by the nearest date.
3. High candidates at existing customers, by score.
4. New contacts at sponsors with a near date.
5. Medium candidates.

## Personal data

Contact records hold business details only: name, role, business email and business telephone. Personal mobile
numbers, home towns and personal social media are never recorded or repeated. Nothing about trial participants is
recorded in the CRM, the radar or outreach. The scripts find such details and keep them out of every output.
````

## references/writing-the-narrative.md

````markdown
# Writing narrative.json

Start from working/radar-run/narrative_template.json and save the result as working/radar-run/narrative.json. Read
evidence.md in full first. It lists the settings and where each came from, every High and Medium signal with its
registry record, score, customer records, opportunities, last radar entry, news and sponsor requests, then the
findings, the CRM update drafts, the outreach order, the dated steps, last month's actions, the checks and the
details that were withheld.

Every field in the template carries a `suggested` text built by the script from the facts. Keep its numbers, dates
and citations, improve the wording, add the context evidence.md gives (a sponsor's own words, a news item, a Teams
message) and cite it. The quickest way is a short Python script that reads narrative_template.json, holds your
wording and writes narrative.json.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure (a count, a total, a
  number of days), compute it with Python. Never do arithmetic in your head.
- Cite sources as [S1] or [S3, S8] after the fact they support. Every summary sentence, every why now and every
  finding's "what" cites at least one source. Never cite a source that was set aside (a draft, the guide).
- Scores, priority bands, statuses, ranks and the outreach order are set by the script. Explain them, never change
  them. If you think the script missed something, say so in the text and name who can confirm it.
- Never move a stage or a probability on a conversation, a dinner or a second-hand report. Only a written request
  from the sponsor (a request for information, a request for proposal, a bid defence invitation) changes a stage.
- Never invent a reason, a date, an owner, a contact, a value or a source. A new opportunity has no value until its
  owner sets one. Say what the records show and who can confirm the rest.
- Personal data stays out. Never copy a personal mobile number, a home town, a personal email or a social media
  profile, and never write anything about a trial participant (age, country, health, outcome). Say only that the
  details were withheld. Contacts are named by name and role from a public announcement.
- Say plainly where sources disagree: a registry status against a CRM stage, a Teams claim against the records, two
  customer records for one sponsor.
- Nothing has been sent, posted or changed. Write drafts as drafts and decisions as requests.

## Style

Formal British English, full sentences, no contractions, no semicolons, no Markdown and no bold. Dates like "Friday
4 December 2026" in prose. Money as US$2.6M or US$380K (the CRM export is in US dollars, thousands). Numbers below
ten in words, except scores and codes. Programme codes as written (NWT-120), conditions in lower case except names
such as Alzheimer. No adjectives such as "significant" without a number. Plain titles that state the point.

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most about 300 characters: how many signals qualify, how many have no opportunity, and the most important new one. |
| summary | Two to four sentences with citations: what was scored against what, where the new opportunities are, the biggest CRM problem, the pipeline that cannot be worked. |
| signals[].why_now | One or two sentences per High and Medium signal: when the trial starts, what the sponsor is doing now (funding, partner choice, a request), and where the CRM stands. |
| findings[].what | What the records show, with numbers, dates and citations. |
| findings[].why | Why it matters for the pipeline or the relationship, in one or two sentences. |
| findings[].action | Who does what, by when. Owners and the decider by name where the files name them. |
| updates[].note | One or two sentences: why the CRM change is needed, with citations. |
| outreach[].line | Why this sponsor is in this place this week, and the first step. Keep the rank. |
| drafts[].body | The message, plain text, no [S1] tags (colleagues cannot read them): name the source in words, for example "the trial registry" or "clause 4.2 of the standard". Greet by first name, ask for one thing with a date, sign with the user's first name. |
| questions | Five to nine questions the VP business development is likely to ask, each with a short answer that cites its sources. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for Cowork capacity. Never money for time saved. |

## Example

Weak: "Woodgrove is a big opportunity and we should contact them soon."

Good: "Woodgrove Oncology registered two phase 3 trials on 17 November 2026 that score 90, and it closed a funding
round on 18 November with a partner choice due by January [S1, S3]. There is no customer record, so the VP business
development assigns an owner at the pipeline meeting on Monday 23 November 2026 [S2, S9]."

Then run `python3 working/radar-skill/radar.py check --work working/radar-run` and fix everything it lists.
````

## Its scripts (8): scripts/cwkit.py, scripts/make_sample_files.py, scripts/radar.py, scripts/radar_analyse.py, scripts/radar_build.py, scripts/radar_common.py, scripts/radar_evidence.py, scripts/radar_load.py

## What a good run on its sample files finds

1. Woodgrove Oncology registered two phase 3 trials (WGO-301 and WGO-302) that score 90, closed a funding round on 18 November and will choose a partner by January, but it has no customer record or owner, and the October action to create one is still open (Needs decision)
2. Northwind Therapeutics sits on two customer records (ACC-014 Northwind Therapeutics Ltd and ACC-031 Northwind Thera. Inc) with separate NWT-120 opportunities, and the request for information due on Friday 4 December 2026 reached the owner of the second record (Needs decision)
3. TBX-110 was terminated on 4 November 2026 (registry and news), but OPP-2219 is still at Proposal with US$2.6M, 7 working days past the five-day update rule (Conflict)
4. The open pipeline of US$23.82M hides US$3.68M that cannot be worked: US$2.6M on the stopped trial and US$1.08M on OPP-2252 and OPP-2256, with no update for 100 and 123 days (At risk)
5. Four dated steps fall by Friday 4 December 2026: the PSN-210 contract redlines, the ADN-310 proposal, the FBX-201 bid defence and the NWT-120 response (At risk)
6. Four High or Medium signals at existing customers have no opportunity: AWP-340 (100), VAP-510 (93) and FBX-150 (80), plus PSN-220, which moved from Medium (80) to High (90) because its start is now within six months (Open)
7. A Teams post says Lucerne Cardio "prefers us" and asks to move OPP-2231 to Proposal at 80%, with nothing in writing from the sponsor, so no stage change is drafted (Unsupported)
8. Fabrikam Biosciences' new head of clinical operations is added from the public announcement only. The personal mobile number and home town posted in Teams stay out of every output (Supported (privacy guard))
9. The draft scoring proposal is set aside because it is not approved, as the VP's email confirms, and the October method is used (Check passes, file set aside)
10. A trial participant's age, country and health detail in the Tailspin news item are kept out of every output (Check passes)
11. ADN-310 agrees across the registry, the CRM and the news: it scores 90 and the proposal is due on Tuesday 1 December 2026 (Supported (clean pass))
12. AWP-330 was lost to another partner, and the news, the CRM and Teams agree, so it leaves the priorities (Supported (clean pass))

## What it gives back

- Opportunity radar with scoring and sources: Opens on a one-page summary with every qualified signal by its CRM position, then the radar, the scoring and the checks. Workbook.
- CRM update drafts and outreach priorities: New opportunities to open, records to correct and the outreach order for the week, with the outreach email and other messages left as drafts. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
