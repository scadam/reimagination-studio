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
