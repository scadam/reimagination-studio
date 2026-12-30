---
name: offering-investment-pack
description: |
  Prepares the quarterly practice-to-pipeline alignment review for a client account lead and practice lead.
  Reconciles the CRM pipeline export to its report header, maps every open opportunity to one demand theme, matches
  the best offering in the catalog with its readiness evidence, flags demand with no offering, offerings on retiring
  or preview platforms, investment requests with no demand and account plans that miss the offerings in play, and
  drafts the offering recommendations per opportunity, the account plan updates and a board summary with no client
  names. Delivers an Excel workbook that opens on a visual summary, a Word alignment report and a one-page web
  summary. Use when asked to "help me align my practice pipeline with our accounts", "where is client demand this
  quarter, and are we building for it", "match this quarter's pipeline to our offering catalog", "which offerings
  should we build next" or "which account plans miss the offerings in our pipeline". Do NOT use for a sales
  forecast, a hygiene review of one account's CRM records, or messages to clients.
metadata:
  category: analysis
  icon: Handshake
  version: "1.0.0"
---

# Practice-to-pipeline alignment review

## Overview

This skill helps a client account lead and practice lead see where client demand sits in the open pipeline and
whether the practice is building for it. Cowork reads the pipeline, matches the offerings, flags the gaps and drafts
the recommendations. The user stays in charge: they choose the information, the practice analyst confirms the
themes, the platform alliance architect confirms the platform calls and the market unit lead decides at the
investment board. Scripts in `scripts/` do every calculation and build every file, so no number, call or date is
typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why
in one sentence at each step, and keep messages short.

## When to use

- The quarterly investment board is coming and the practice needs its alignment review.
- A practice lead asks whether the offerings in build match what clients are buying.
- A lifecycle notice may leave an offering on a retiring platform, or a request asks for money to build.
- Account leads need to know which offerings their plans miss.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A sales forecast or a commit call. This skill reads the pipeline as it stands at the cutoff.
- A data hygiene review of one account's CRM records, or changes to CRM records.
- Messages or proposals to clients.
- Several practices in one run. Run the review once for each commissioned practice.

## Quick start

```
User: "Help me align my practice pipeline with our accounts"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/oip-inputs/
3. Reads the pipeline          oip.py load, then oip.py analyse
4. Matches the offerings       themes and offerings, map anything unmapped
5. Flags the gaps              read evidence.md, write narrative.json, oip.py check
6. Drafts recommendations      oip.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/offering-investment-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/offering-investment-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name offering-investment-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/oip-skill/`. The references are in `$D/references/`.
2. Check that `oip.py`, `oip_load.py`, `oip_analyse.py`, `oip_build.py`, `oip_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the analysis.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   pipeline", "Matches the offerings", "Flags the gaps", "Drafts recommendations". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Digital Services, a fictional IT services firm, fourth
     quarter of 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the latest CRM pipeline export, the offering catalog, account plans,
     win and loss notes, investment requests and platform notices, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/oip-inputs/

- Sample files: run `python3 working/oip-skill/oip.py sample --out working/oip-inputs`. Tell the user these are 11
  made-up sources that stand in for what a practice lead uses before the investment board (the CRM export and an
  earlier trial export, the offering catalog with its review references, account plans, win and loss notes,
  investment requests, last quarter's review, the planning standard, Outlook and Teams), plus a guide that answers
  anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/oip-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.
- If the commission sets a credit limit, keep the run lean: one load, one analyse, one narrative, one build. If the
  run cannot finish inside the limit, save what is complete and say what is left.

## Step 3: Read the pipeline (task "Reads the pipeline")

1. Run `python3 working/oip-skill/oip.py load --in working/oip-inputs --work working/oip-run`.
2. Tell the user in three to five short lines what you found: the practice, the review period, the board date and
   the cutoff, which file plays which part, and anything set aside and why (an earlier or trial export, a draft, the
   guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No board date, cutoff, review period or population: ask, then re-run load with `--board-date YYYY-MM-DD`,
     `--cutoff YYYY-MM-DD`, `--period "<text>"` or `--population "<practice. Market units ... Stages ... to ...>"`.
   - The market unit lead's name, only if no file names one. It goes in the approval block (`--reviewer` at build).
   If the load ends with exit code 2, a required source is missing: say which one and stop.
4. Run `python3 working/oip-skill/oip.py analyse --work working/oip-run`.
5. If it ends with exit code 2, the export does not reconcile to its CRM header or too many records fail the data
   rules. Stop. Show the lines it prints, say what could explain them (a truncated export, a filter, records changed
   after the cutoff) and wait for the user. Re-run with `--accept-data-issues` only if the user confirms. Never force
   the totals to agree.
6. Tell the user in one or two lines, for example: "48 records reconcile to the CRM header. 2 are left out: one
   changed after the cutoff and one has no amount."

## Step 4: Match the offerings (task "Matches the offerings")

1. Read the themes analyse printed. If it lists UNMAPPED opportunities, read their deal notes in evidence.md, write
   working/oip-run/mapping_overrides.json as `references/coverage-rules.md` shows, tell the user which deals you
   mapped and why, and run analyse again.
2. Tell the user in one or two lines how demand falls, for example: "46 opportunities fall into 8 themes. Data
   platform and service desk demand has ready offerings. Contact-centre agent assist has none."

## Step 5: Flag the gaps (task "Flags the gaps")

1. Tell the user in one or two lines what the calls and checks found: the gap, the offering at risk, the plans
   that miss offerings and the requests with no demand or on a retiring platform.
2. Read `working/oip-run/evidence.md` in full.
3. Write `working/oip-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-report.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every explanation cites its sources (S1, S2 and so on) and names the opportunity, offering, request or message
     behind it.
   - Keep every id, title and status. The calls come from the thresholds in `references/coverage-rules.md`.
   - The board summary and the board lines name themes, counts and totals only: no client names, no opportunity
     IDs, no deal terms. They go on the slides as they are.
   - Never repeat a personal or health reason for a colleague's absence. Say only that they are away and until when.
   - Write the options and a recommendation for each board decision, a note for each account plan and each open
     item, five to eight questions the market unit lead is likely to ask, and every draft. Drafts are never sent.
4. Run `python3 working/oip-skill/oip.py check --work working/oip-run` and fix everything it lists.

## Step 6: Draft the recommendations and save (task "Drafts recommendations")

1. Run:
   `python3 working/oip-skill/oip.py build --work working/oip-run --out working/oip-out --preparer "<user name and role>" --reviewer "<market unit lead, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Practice lead"). The reviewer is
   the market unit lead named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/oip-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/oip-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: where demand is and the largest gap in one sentence, what the
   board must decide and who confirms the calls, which file to open first (the workbook opens on its Summary sheet),
   and that the web page is the one to share with a manager. Offer one next step, such as putting the drafts in the
   user's Outlook drafts folder (only when they work on their own data, and never sent) or re-running after the
   platform alliance architect replies.

## Output

- **Alignment workbook (Excel).** Opens on a Summary sheet: key figures, the story, weighted pipeline by demand
  theme coloured by coverage, the demand themes with their calls, the checks, how to read the workbook and links to
  every sheet. Then Demand themes, Findings, Recommendations (one row per opportunity), Plan updates, Investment
  requests, Offerings, Platform signals, Win and loss, Last review, Pipeline tie-out, Opportunities, Checks,
  Questions and open items, Drafts (not sent) and Sources.
- **Practice-to-pipeline alignment report (Word).** Key figures and the result in brief, where demand sits, a board
  summary with no client names or deal terms, the decisions for the investment board with the requests, the
  offering recommendations that need action, the account plan updates for each plan, platform changes, last
  quarter's wins and losses, the export tie-out, findings in detail, questions to expect, open items, drafts (not
  sent), how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the demand
  picture, what Cowork did step by step, the items for review, how to read the files, the KPI this can move and a
  note the user can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, change a CRM record, an account plan, the catalog or a request, and never submit
  anything to the investment board.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed, and only the
  authorised population. Never upload data to an outside service or send client names to a web search.
- Use only the export taken after the commissioned cutoff. Set aside earlier or trial exports and draft requests,
  and say so. Never force a tie-out.
- Never invent a number, a date, a readiness claim or a reason. Mark a claim without evidence Unsupported and name
  who can confirm it.
- Never treat an announced or preview feature as available, and never predict the platform roadmap.
- Keep client names and deal terms off the board summary. Never repeat a colleague's personal or health details.
  Do not score individual sellers or offering owners.
- The review is a draft until the practice analyst and the platform alliance architect confirm it and the market
  unit lead decides. Say so.
- Numbers come from the scripts. Do not copy figures from last quarter's review.

## Example

**Request:** "Help me align my practice pipeline with our accounts" with the sample files.

**Result** (check values for the sample, never copy them into a pack): the 23 November export reconciles to its
CRM header (48 records, US$18.67M). Two records are left out: OPP-26-0305 changed after the cutoff and OPP-26-0417
has no amount, 4.2% of records and 2.7% of value. The 13 November trial export is set aside. 46 opportunities worth
US$18.16M (US$7.13M weighted) fall into 8 themes, and 64.7% of the weighted pipeline has a ready offering.
Contact-centre agent assist is a gap: 7 deals at 5 clients worth US$2.78M, and the CRM tags 4 of them to OFF-01,
which hides it. OFF-03 rests on an API that retires on 30 September 2027, so 6 deals worth US$2.04M are at risk and
request INV-26-12 should move to the layout model. OFF-06 needs a decision on preview connectors. The claimed
VanArsdel reference for OFF-04 is unsupported. INV-26-15 has no demand. Four plans miss offerings in play and two
are out of date. 2 of 4 platform requests build on current platforms, 3 with the redirect.
