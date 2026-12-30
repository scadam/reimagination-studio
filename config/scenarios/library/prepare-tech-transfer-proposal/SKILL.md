---
name: prepare-tech-transfer-proposal
description: |
  Prepares the technology-transfer proposal pack for a CDMO business development scientist answering a client's
  request for proposal or quotation. Reads the request and every revision, reconciles the requirements export with
  the request's index, checks each requirement against the process fit, the suite capacity plan, the evidence
  register, approved content and the pricing rules, drafts the proposal from approved content with a source for every
  statement and no prices, and routes every gap as a question for the client or a decision for a named owner.
  Delivers an Excel risk and omission checklist that opens on a visual summary, a Word proposal pack draft with the
  unsent questions and drafts, and a one-page web summary. Use when asked to "help me put together a
  technology-transfer proposal pack", "prepare the proposal pack for this client request", "check this request
  against our process, capacity and evidence", "which requirements in this request can we not meet" or "draft the
  clarification questions for this technology transfer request". Do NOT use for pricing a proposal, negotiating or
  signing a contract or quality agreement, or a manufacturing RFQ priced from a bill of materials.
metadata:
  category: sales
  icon: Beaker
  version: "1.0.0"
---

# Technology-transfer proposal pack

## Overview

This skill helps a CDMO business development scientist put together the proposal pack for a client's technology
transfer request. Cowork reads every page of the request, builds the requirement matrix against your process,
capacity, evidence and pricing files, drafts the proposal from approved content and routes the gaps to the people
who can close them. The scientist stays in charge: they choose the information, specialists confirm their items,
approvers decide the terms beyond the standard, and the VP business development approves the pack before anything
goes to the client. Scripts in `scripts/` do every calculation and build every file, so no quantity, date or status
is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and
why in one sentence at each step, and keep messages short.

## When to use

- A client's request for proposal or quotation for a process transfer and drug substance supply has arrived.
- The client has issued a revision or answered clarification questions, and the pack has to follow it.
- The VP business development asks which requirements cannot be met, or what must be decided before the bid review.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Setting or changing prices. Prices stay in the separate pricing document, which this skill never writes.
- Negotiating or signing a contract, a master services agreement or a quality agreement.
- A manufacturing RFQ priced from a bill of materials, or a request with no requirements list.
- Sending anything to a client. Questions and messages stay as drafts.

## Quick start

```
User: "Help me put together a technology-transfer proposal pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/ttp-inputs/
3. Reads every page                 ttp.py load
4. Builds the matrix                ttp.py analyse
5. Drafts from approved content     read evidence.md, write narrative.json, ttp.py check
6. Routes the gaps                  ttp.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-tech-transfer-proposal; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-tech-transfer-proposal 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-tech-transfer-proposal 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/ttp-skill/`. The references are in `$D/references/`.
2. Check that `ttp.py`, `ttp_load.py`, `ttp_analyse.py`, `ttp_build.py`, `ttp_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the analysis.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   page", "Builds the matrix", "Drafts from approved content", "Routes the gaps". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Biomanufacturing answering Trey Research's request for the
     TR-204 antibody, autumn 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the client's request and its revisions, the requirements export, your
     process, capacity, evidence and pricing files, earlier proposals and the bid team's mail and Teams messages,
     and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/ttp-inputs/

- Sample files: run `python3 working/ttp-skill/ttp.py sample --out working/ttp-inputs`. Tell the user these are 11
  made-up sources that stand in for what a business development scientist uses (the client's request, its
  requirements export and an earlier revision, the process, capacity, evidence and pricing workbook, a prior
  proposal, the approved content library, the CRM export, the proposal procedure, a supplier notice, the
  specialists' replies from Outlook and the bid team's Teams channel), plus a guide that answers anything you would
  otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/ttp-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you use
  it.

## Step 3: Read every page (task "Reads every page")

1. Run `python3 working/ttp-skill/ttp.py load --in working/ttp-inputs --work working/ttp-run`. For the user's own
   files add `--as-of <today, YYYY-MM-DD>`. For the sample files leave it out: the date comes from the files.
2. Tell the user in three to five short lines what you found: the client, the request and the revision in force, the
   key dates, how many requirements the export holds against the request's index, which file plays which part, and
   anything set aside and why (an earlier revision, a duplicate, a guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - More than one request in the folder and the latest is unclear: ask which, then re-run load with only those
     files.
   - No request letter: ask for the clarification deadline and the proposal due date, then re-run load with
     `--questions-due YYYY-MM-DD --proposal-due YYYY-MM-DD` (and `--award`, `--kickoff` if the user knows them).
   - The VP business development's name, only if no file names one: re-run load with `--decider "<name>"`. It goes
     in the approval block.
   If load ends with exit code 2, the requirements export is missing: say so and stop.

## Step 4: Build the matrix (task "Builds the matrix")

1. Run `python3 working/ttp-skill/ttp.py analyse --work working/ttp-run`.
2. Tell the user in one or two lines how the requirements stand, for example: "17 of 28 requirements are covered as
   asked. Three GMP batches give 11.1 kg against the 12.0 kg in revision B, and R-12 is missing from the export."
3. If it ends with exit code 2, say what is missing and stop. Never force a status or a quantity.

## Step 5: Draft from approved content (task "Drafts from approved content")

1. Read `working/ttp-run/evidence.md` in full.
2. Write `working/ttp-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-proposal.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Draft each proposal part from the usable approved content blocks only, with the client's details changed, and
     list the block IDs you used. Cite a source for every statement.
   - No prices or amounts of money. No other client, molecule or bid in client-facing text. No titre gain at scale.
   - Write why and action for every finding, the questions for the client, five to nine questions the VP business
     development is likely to ask, the drafts listed in the template and the note for the user's manager.
   - `references/proposal-rules.md` explains the statuses, the fit, the schedule and the evidence rules.
3. Run `python3 working/ttp-skill/ttp.py check --work working/ttp-run` and fix everything it lists.

## Step 6: Route the gaps and save (task "Routes the gaps")

1. Run:
   `python3 working/ttp-skill/ttp.py build --work working/ttp-run --out working/ttp-out --preparer "<user name and role>" --reviewer "<VP business development, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user with a short job title (from their profile, for example "Cecil Folk, BD
   scientist", else "BD scientist"). The reviewer is the VP business development named in the files or the user's answer, else leave it
   empty.
2. Publish the three files in working/ttp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/ttp-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the most urgent date (the clarification
   deadline), what needs a decision and who decides, which file to open first (the workbook opens on its Summary
   sheet), and that the web page is the one to share with a manager. Offer one next step, such as putting the client
   questions and the internal requests in the user's Outlook drafts (only when they work on their own data, and
   never sent) or re-running when the client answers.

## Output

- **Risk and omission checklist (Excel).** Opens on a Summary sheet: key figures, the story, requirement status by
  section, the items for review with their status, the checks, how to read the workbook and links to every sheet.
  Then the checklist of every requirement (request says, what our files show, status, owner, finding, sources),
  Findings, Process fit (with live formulas), Schedule, Suite slots, Evidence to offer, Commercial terms (no prices),
  Approved content, Revision changes, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Proposal pack draft with sources (Word).** Key figures and the result in brief, what the revision changed and the
  key dates, the proposal draft in the client's section order with its tables, the assumptions the proposal depends
  on, the decisions before the bid review, the questions for the client, the full matrix as an annex, findings in
  detail, questions to expect, open items, drafts (not sent), how the pack was prepared, sources and an approval
  block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the status picture,
  what Cowork did step by step, the items for review, how to read the files, the KPI this work can move and a note the
  user can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or submit anything, never change a slot, a hold, a price, a record or a source file,
  and never accept or decline terms on anyone's behalf.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Answer the latest revision. Set aside earlier revisions and say so, using them only to recover a requirement the
  latest export dropped without a notice.
- Never invent a quantity, a date, an owner, a reason or a source. Mark what is not supported and name who can
  confirm it. Never assume a titre gain at scale without data.
- No prices in the pack. Terms beyond the standard position go to the approver named in the pricing rules.
- Reuse only approved content within its review date, and offer evidence only when it is released and under its
  sharing rule. Keep another client's name, molecule, results and bids out of client-facing text, and copy no
  personal telephone numbers.
- The pack is a draft until the VP business development approves it. Say so.
- Numbers and dates come from the scripts. Do not copy figures from an earlier proposal.

## Example

**Request:** "Help me put together a technology-transfer proposal pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): Contoso Biomanufacturing answers Trey Research
request TR-RFQ-2026-04, revision B, as at Monday 23 November 2026. 17 of 28 requirements are covered as asked, 2
with a condition, 3 at risk, 1 gap, 3 questions for the client and 2 terms that need approval. Three GMP batches give
about 11.1 kg against the 12.0 kg that notice B-1 sets for R-04, and a fourth batch released by 30 July 2027 fits
only in slot C-27-04, held for bid BD-2026-109. R-12 (a 36-month stability study in revision A) is in the index but
missing from the revision B export. The resin ordered at award arrives on 26 March 2027, four days after the
engineering batch starts, at the supplier's new 14-week lead time. The GMP certificate expires on 26 February 2027,
before the first GMP batch on 26 April 2027. Net 90 days is beyond the net 60 days the pricing rules allow. Only one
business day separates the engineering batch from GMP batch 1. The claim that titre rises at 2,000 L is unsupported.
Revision A is set aside. Seven client questions are due on Friday 27 November 2026 and eight decisions and
confirmations before the bid review on Monday 30 November 2026.
