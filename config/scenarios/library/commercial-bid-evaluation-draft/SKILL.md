---
name: commercial-bid-evaluation-draft
description: |
  Prepares the draft commercial bid evaluation for one tender package for a tender and commercial evaluator. Reads
  every offer letter, price schedule and clarification, maps every offer line to the RFQ with its source row,
  rechecks the totals, applies only the approved currency, delivery, payment and unpriced-line rules, ranks the bids
  as quoted and, for the technically acceptable bids, normalized, lists every exclusion risk with the query that
  could close it and drafts neutral clarification letters that are never sent. Delivers an Excel evaluation table
  that opens on a visual summary, a Word document of the exclusion risks for review and a one-page web summary. Use
  when asked to "help me evaluate commercial bids", "prepare the commercial bid evaluation for this complex package",
  "map these offers to the RFQ scope", "normalize the bids for the commercial bid evaluation", "draft the
  clarification queries for the bidders" or "list the exclusion risks on this package". Do NOT use for judging
  technical acceptability, recommending an award, negotiating or running a best and final offer round, or sending
  anything to bidders.
metadata:
  category: analysis
  icon: TableSimple
  version: "1.0.0"
---

# Commercial bid evaluation

## Overview

This skill helps a tender and commercial evaluator prepare the commercial bid evaluation when bids close on a
package. Cowork reads every bid, builds the evaluation table, flags the gaps and drafts the clarifications. The
evaluator stays in charge: they choose the information, the buyer issues any query, the technical unit owns technical
acceptability and the commercial director decides any exclusion and the award. Scripts in `scripts/` do every
calculation and build every file, so no price, rate or ranking is typed by hand. This may be the user's first time
with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep messages
short.

## When to use

- Bids have closed on a package with multi-line price schedules, and the evaluation is due for the commercial
  director.
- A bidder looks likely to be excluded on a gap that a clarification might close.
- Clarification replies or a revised technical bid evaluation have arrived and the evaluation needs running again.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Judging technical acceptability. The technical unit issues the technical bid evaluation and this skill only reads
  its status.
- Recommending an award, negotiating or running a best and final offer round. Those stay with the evaluator and the
  commercial director.
- Single-line or catalogue buys, where the purchasing system's quote comparison is enough.
- Issuing queries to bidders. The buyer issues approved queries through the e-sourcing platform.

## Quick start

```
User: "Help me evaluate commercial bids"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/cbe-inputs/
3. Reads every bid                 cbe.py load
4. Builds the evaluation table     cbe.py analyse
5. Flags the gaps                  read evidence.md, write the findings into narrative.json
6. Drafts clarifications           write the queries and letters, cbe.py check, cbe.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/commercial-bid-evaluation-draft; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/commercial-bid-evaluation-draft 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name commercial-bid-evaluation-draft 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/cbe-skill/`. The references are in `$D/references/`.
2. Check that `cbe.py`, `cbe_common.py`, `cbe_load.py`, `cbe_analyse.py`, `cbe_findings.py`, `cbe_evidence.py`,
   `cbe_check.py`, `cbe_build.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the evaluation.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   bid", "Builds the evaluation table", "Flags the gaps", "Drafts clarifications". Move each to in progress and
   completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", "with the sample files" or "search my Microsoft 365"), change only the last TextBlock to say so, for
   example "I will use the sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Power, package 5180, bids received in October 2026. Your own
     files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the RFQ and its addenda, the offers and clarifications, the evaluation
     rules, the technical bid evaluation, past evaluations and the related mail and Teams messages, and show you
     what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/cbe-inputs/

- Sample files: run `python3 working/cbe-skill/cbe.py sample --out working/cbe-inputs`. Tell the user these are 11
  made-up sources that stand in for what an evaluator uses when bids close (the e-sourcing export, the evaluation
  plan with the technical evaluation, the procurement procedure, the RFQ addenda and an earlier revision, market
  references, the tender plan, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use
  the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/cbe-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three files on the scenario page (bids and clarifications, terms and evaluation criteria,
  past evaluations and market references) are enough on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every bid (task "Reads every bid")

1. Run `python3 working/cbe-skill/cbe.py load --in working/cbe-inputs --work working/cbe-run`.
2. Tell the user in three to five short lines what you found: the package, the closing date and the bidders, which
   file plays which part, the rules found (rate, delivery basis, loadings, validity, reference band), the technical
   bid evaluation status, and anything set aside and why (a superseded RFQ revision, a draft, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Several packages or a bidder list in doubt: ask which, then re-run load with `--package <number>` and
     `--bidders "A, B, C"`.
   - No exchange rate for the date the rules fix: ask for the Treasury rate, then re-run load with
     `--rate EUR=<US dollars per euro>`.
   - No closing date: ask, then re-run load with `--closing-date YYYY-MM-DD`.
   - No planned award date in the files: ask only if the user knows it, and pass `--award-date YYYY-MM-DD`.
   - The commercial director's name, only if no file names one. It goes in the approval block.
   If load ends with exit code 2, a required source is missing (the price schedules or the evaluation rules): say
   which and stop. Offer an as-quoted comparison with `--as-quoted-only` when the rules are missing. Never normalize
   from memory or from an old evaluation.

## Step 4: Build the evaluation table (task "Builds the evaluation table")

1. Run `python3 working/cbe-skill/cbe.py analyse --work working/cbe-run`.
2. If it ends with exit code 2, show what it printed (for example a missing exchange rate), ask for it and stop.
3. Tell the user in one or two lines how the bids compare, for example: "As quoted, Fabrikam is lowest. Once
   normalized, Litware is lowest at US$1,282,184 and Fabrikam ranks third after freight, late delivery and its
   unpriced line."

## Step 5: Flag the gaps (task "Flags the gaps")

1. Tell the user in one or two lines what the checks found: how many exclusion risks, how many a query can close,
   and the most urgent date.
2. Read `working/cbe-run/evidence.md` in full.
3. Copy `narrative_template.json` to `narrative.json` and write the headline, the summary, each finding's text, why
   it matters and the action, five to nine questions the commercial director is likely to ask, and the manager note,
   following `references/writing-the-evaluation.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every finding cites its sources (S1, S2 and so on) and names the sheet, row, clause or message behind it.
   - Keep the status the analysis gives unless the facts support another from its allowed list.
   - Orderings are arithmetic only. Never write that a bidder is or should be excluded, or should win the award.
   - Say plainly where sources disagree, where a rule is silent and who decides.
   `references/evaluation-rules.md` explains how the scripts apply the rules, if the user asks.

## Step 6: Draft the clarifications and save (task "Drafts clarifications")

1. In `narrative.json`, write the neutral wording of each query and the subject and body of each draft: one letter
   per bidder for the buyer to issue, each query with its id and the reply date from evidence.md, the
   acknowledgement of any offer made after closing, and the short internal notes. A letter uses only that bidder's
   own offer and the RFQ: never another bidder, a reference price, a ranking, an award or an exclusion.
2. Run `python3 working/cbe-skill/cbe.py check --work working/cbe-run` and fix everything it lists, then run it
   again until it passes.
3. Run:
   `python3 working/cbe-skill/cbe.py build --work working/cbe-run --out working/cbe-out --preparer "<user name and role>" --reviewer "<commercial director, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Tender and commercial
   evaluator"). The reviewer is the commercial director named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/cbe-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/cbe-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence (lowest once normalized and how the
   order differs from the order as quoted), the exclusion risks and how many a query can close, the most urgent date,
   which file to open first (the workbook opens on its Summary sheet), and that the web page is the one to share with
   a manager. Offer one next step, such as putting the letters in the user's Outlook drafts (only when they work on
   their own data, and never sent) or running the evaluation again when the replies arrive.

## Output

- **Commercial bid evaluation table (Excel).** Opens on a Summary sheet: key figures, the story, both orderings in
  one chart, the evaluation by bidder with status colours, the checks, how to read the workbook and links to every
  sheet. Then Evaluation, Findings, Exclusion risks, Queries, Bid tab by line, Line map (every offer line with its
  source row), Normalization (every loading with its rule and a live formula), Commercial terms, Clarifications log,
  Key dates, Rules applied, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Exclusion risks for review (Word).** The draft evaluation in the procedure's section order: key figures and the
  result in brief, package and basis, the exclusion risks with the query that could close each, prices as quoted,
  normalization and proposed loadings, the normalized ordering, commercial terms, the reference price check, the
  open queries, findings in detail, questions to expect, open items, the draft letters (not sent), how it was
  prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, both orderings,
  what Cowork did step by step, the items for review, how to read the files, the KPI this can move and a note the
  evaluator can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a query, contact a bidder, post in the e-sourcing platform, or change a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed, and only the confirmed
  package. Never upload data to an outside service.
- Never exclude a bidder, recommend an award or judge technical acceptability. Orderings are arithmetic only. The
  technical unit owns technical acceptability and the commercial director decides any exclusion and the award.
- Never reveal one bidder's identity, price or terms to another. Reference prices are for checking only, never in a
  query, a loading or a letter. Ask the same question of every bidder with the same gap. The check enforces this.
- Use only the RFQ revision in force, an issued technical bid evaluation and the offers as they stood at closing. Set
  aside superseded revisions, drafts and offers made after closing, and say so.
- Apply only the approved rules. Where they are silent, do not load: put the point to the evaluator.
- Never invent a price, rate, date or clause. Write what is missing, draft a query and name who can confirm it.
- The evaluation is a draft until the commercial director approves it. Say so.
- Numbers come from the scripts. Do not copy figures from an earlier evaluation.

## Example

**Request:** "Help me evaluate commercial bids" with the sample files.

**Result** (check values for the sample, never copy them into an evaluation): package 5180, four bids for 22 kV
switchgear and protection for the Riverbend substation, closed on Friday 16 October 2026. As quoted, Fabrikam is
lowest at US$1,195,750, then Litware (US$1,232,180 at the Treasury rate of 1.0850), Proseware (US$1,323,200) and
Northwind Traders (US$1,342,600, although its price schedule adds up to US$1,319,200). Once normalized for the three
technically acceptable bids, Litware is lowest at US$1,282,184, US$62,518 below Northwind Traders (US$1,344,702), and
Fabrikam ranks third at US$1,351,478 after freight and duty (US$80,995), six weeks of late delivery (US$35,733) and
its unpriced line 15, loaded at US$39,000. There are seven exclusion risks and four can be closed by a query:
Litware's 90-day validity ends on Thursday 14 January 2027, four days before the planned award, Fabrikam left line 15
unpriced, and Northwind Traders' letter total and its 30% advance payment need confirming. Proseware is not
technically acceptable. Six draft queries sit in four letters, none sent. RFQ revision 1 and Fabrikam's discount
offered after closing are set aside, and 10 of 14 checks pass.
