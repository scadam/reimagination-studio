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
