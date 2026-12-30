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
