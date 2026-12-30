---
name: level-subcontract-bids
description: |
  Levels the subcontract bids for one tender package for an estimator and bid manager at a main contractor. Reads
  every bid with its qualifications, maps each bid line to the required scope, adds missing scope on the house
  levelling basis, replaces lines priced to a superseded addendum, tests every bid against the tender (addenda,
  validity, programme, bond, arithmetic, prequalification and insurance), and drafts clarifications to each bidder
  and RFI chasers to the client, never sent. Delivers a bid levelling workbook that opens on a visual summary, a
  compliance gaps document with the drafts and a one-page web summary. Use when asked to "help me with tender
  clarifications and bid leveling", "level the subcontract bids for this package", "which of these bids are
  compliant with the tender", "flag the scope gaps in these subcontract bids" or "draft the clarifications to the
  bidders". Do NOT use for answering a client's RFP or writing the tender submission, for awarding or placing a
  subcontract, or for sending anything to a bidder or the client.
metadata:
  category: analysis
  icon: Signature
  version: "1.0.0"
---

# Subcontract bid levelling and tender clarifications

## Overview

This skill helps an estimator and bid manager level the subcontract bids for one package of a tender. Cowork reads
every bid, puts them on the same scope line by line, flags the scope gaps and compliance problems, and drafts the
clarifications. The estimator stays in charge: they choose the information, every draft stays unsent, and the
preconstruction director decides which bid goes forward. Scripts in `scripts/` do every calculation and build every
file, so no price is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you
are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The subcontract bids for a package are in and a number has to be carried in the tender.
- A clarification reply, an addendum or a late bid arrives and the levelling has to be run again.
- The preconstruction director asks how many bids are compliant before the bid review.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Answering a client's RFP or writing the main tender submission.
- Awarding, negotiating or placing a subcontract. This skill prepares the decision.
- Sending clarifications or RFIs. It drafts them for the estimator to check and send.

## Quick start

```
User: "Help me with tender clarifications and bid leveling"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/level-inputs/
3. Reads every bid           level.py load
4. Levels the bids           level.py analyse
5. Flags scope gaps          read evidence.md, write the findings part of narrative.json
6. Drafts clarifications     write the drafts, level.py check, level.py build, publish three files, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/level-subcontract-bids; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/level-subcontract-bids 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name level-subcontract-bids 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/level-skill/`. The references are in `$D/references/`.
2. Check that `level.py`, `level_load.py`, `level_analyse.py`, `level_check.py`, `level_build.py`,
   `level_common.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the levelling.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   bid", "Levels the bids", "Flags scope gaps", "Drafts clarifications". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Projects, a mechanical package tender in November 2026. Your
     own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the subcontract bids, the tender documents and RFI log, the required
     scope and your estimating procedure, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/level-inputs/

- Sample files: run `python3 working/level-skill/level.py sample --out working/level-inputs`. Tell the user these
  are 13 made-up sources that stand in for what an estimator gathers for one package (the client's tender portal,
  the e-tendering system, the estimating system and cost database, the estimating procedure, the prequalification
  register, the planning system, OneDrive, Teams and Outlook), plus a guide that answers anything you would
  otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/level-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every bid (task "Reads every bid")

1. Run `python3 working/level-skill/level.py load --in working/level-inputs --work working/level-run`.
2. Tell the user in three to five short lines what you found: the client, project and package, the bids and their
   totals as quoted, which file plays which part, the date the run works from, and anything set aside and why (a
   hand comparison marked draft, a duplicate, the guide file).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The date to work from, when the load says "assumed". Re-run load with `--as-of YYYY-MM-DD`.
   - The levelling basis, when neither the procedure nor the user states one: the average of the other bids (the
     default) or the highest. Re-run load with `--basis average` or `--basis highest`.
   - Who decides which bid goes forward, only if no file names the preconstruction director. It goes in the
     approval block.
   If the load ends with exit code 2, fewer than two bids carry prices. Stop and say which file is needed.
4. Name the sources that were not found (the summary lists them, for example the prequalification register or the
   tender programme). The run goes on without them and marks those checks "Not checked".

## Step 4: Level the bids (task "Levels the bids")

1. Run `python3 working/level-skill/level.py analyse --work working/level-run`.
2. The scripts level every bid against the required scope on the house basis, replace lines priced before the
   current addendum, carry the higher of a stated total and its lines, tie every levelled total out and rank the
   bids. Tell the user in one or two lines, for example: "Levelled, the four bids sit within US$92,233. Litware is
   still lowest but not compliant, and Fabrikam is the lowest compliant bid at US$3,901,000."
3. Levelling never changes a bid. It shows what each bid would cost on the same scope, so the bids can be compared.

## Step 5: Flag the scope gaps (task "Flags scope gaps")

1. Read `working/level-run/evidence.md` in full.
2. Start `working/level-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-clarifications.md`. In this step write the headline, the summary, the five sections
   (with headings that state the point), the why and what to do of every finding, five to eight questions the
   preconstruction director is likely to ask with suggested answers, and the manager note. In short:
   - Every number comes from evidence.md, never from mental arithmetic. Every statement cites its sources (S1, S2).
   - The statuses are set by the scripts. Explain them and never soften them.
   - Name the lowest compliant levelled bid separately from the lowest bid. Never present a non-compliant bid as
     the one to carry without saying so.
   - Leave out the personal details listed under "Keep out of every text", and never use a draft that is set aside
     as evidence.
3. Tell the user in one or two lines what the gaps are, for example: "5 findings stop a bid as received: two scope
   gaps, a superseded addendum, short validity and an arithmetic slip."

## Step 6: Draft the clarifications and save (task "Drafts clarifications")

1. Write the drafts in narrative.json, one for each entry in the template's `drafts` (each bidder with questions,
   the client when RFIs are open, and the preconstruction director), following the writing guide:
   - A bidder's draft quotes only that bidder's own lines, prices and qualifications, names the reply date, and
     never names another bidder or carries another bid's price, an average, a rank or the word "lowest".
   - The client's draft names the open RFIs and the question deadline, and no bidder or price.
   - Write to the bidder's tender mailbox or named contact from the bid, never a personal number.
2. Run `python3 working/level-skill/level.py check --work working/level-run` and fix everything it lists.
3. Run:
   `python3 working/level-skill/level.py build --work working/level-run --out working/level-out --preparer "<user name and role>" --reviewer "<decider, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Estimator and bid manager").
   The reviewer is the preconstruction director named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/level-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/level-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, how many bids are compliant, the
   clarifications drafted and their reply date, which file to open first (the workbook opens on its Summary sheet),
   and that the web page is the one to share with a manager. When the user works on their own data, offer to put
   the drafts in their Outlook drafts folder, unsent, or to re-run the levelling when replies arrive.

## Output

- **Bid levelling table with sources (Excel).** Opens on a Summary sheet: key figures, the story, a chart of each
  bid as quoted plus what levelling adds, the bids with their status, the checks and how to read the workbook. Then
  Bid levelling (one row per bidder), Findings, Levelling by line, Adjustments, Compliance matrix, Qualifications,
  Client RFIs, Benchmark and Past packages (when past tenders and the floor area are known), Prequalification,
  Timetable, Checks, Questions and open items, Drafts (not sent) and Sources. Calculated cells keep their formulas.
- **Compliance gaps (Word).** Key figures, the result in brief, the chart, the findings at a glance, where the bids
  stand, the scope gaps and how they are levelled, compliance with the tender, the questions to the client, what
  the preconstruction director decides, findings in detail, questions to expect, open items, the drafts (not sent),
  how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page: the result, the chart, what Cowork did step by step, the items for
  review, how to read the files, the KPI this work moves and a note the estimator can send to their manager.
- **RFI and clarification drafts (unsent).** In the document and on the Drafts (not sent) sheet.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or submit a clarification, an RFI or a tender, never contact a bidder or the client,
  and never change a source file or a system.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never disclose one bidder's name, price, rank or the levelled averages to another bidder, and never put a bid
  price in a message to the client.
- Never use a hand comparison marked draft or a superseded file as evidence. Say what was set aside and why.
- Never invent a price, a reason or a source. Mark what the files do not support and name who can confirm it.
- Leave out personal details about bidders' staff (health, personal phone numbers or addresses). Write to the
  bidder's tender mailbox.
- The levelling is a draft until the preconstruction director approves it. Say so. Numbers come from the scripts.

## Example

**Request:** "Help me with tender clarifications and bid leveling" with the sample files.

**Result** (check values for the sample, never copy them into a pack): as quoted, Litware Building Services is
lowest at US$3,467,500, US$315,900 below the next bid. Levelled, it is US$3,823,167, because it excludes building
management system integration (L06) and testing and commissioning (L08), and its lead falls to US$42,983. A. Datum
Engineering priced the chillers before Addendum 2 and levels to US$3,866,150. Proseware Mechanical's bid lapses on
12 January 2027, before the 90-day tender validity ends on 4 March 2027. Fabrikam Mechanical, at US$3,901,000, is
the only compliant bid, subject to confirming an arithmetic difference of US$18,000 and plant room access from week
9 rather than week 6. One of four bids is compliant where the procedure asks for three, so the preconstruction
director decides. Two client RFIs are open four business days before questions close. Ten questions to four bidders
and two to the client are drafted and unsent. The hand comparison that carries Litware as quoted is set aside, and
a message with a bidder contact's health details is kept out.
