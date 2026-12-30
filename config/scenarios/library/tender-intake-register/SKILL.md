---
name: tender-intake-register
description: |
  Builds the requirements register and compliance matrix for an enterprise tender, then drafts the response from the
  approved bid library with a source under every answer and routes every gap to a named owner with a needed-by date.
  Reads every page of the pack, reconciles the questions with the client's index, tests each mandatory requirement
  against the library and the site, assurance and partner evidence, and counts the business days to each deadline.
  Delivers a compliance matrix workbook that opens on a visual summary, a Word response draft with sources and a
  one-page web summary, with the requests, the clarification and the decision note as drafts that are never sent.
  Use when asked to "Help me respond to an enterprise pursuit and tender", "Build the requirements register for this
  RFP", "What are the mandatory requirements in this tender?", "Draft our tender response from the bid library" or
  "Who owns the gaps in this tender response?". Do NOT use for setting or changing prices, legal mark-ups of
  contract terms, deciding whether to bid, or submitting anything to a client portal.
metadata:
  category: sales
  icon: TableSimple
  version: "1.0.0"
---

# Tender intake, requirements register and response draft

## Overview

This skill helps an enterprise bid manager respond to a formal tender. Cowork reads every page of the pack, builds
the requirements register and compliance matrix, drafts each answer from approved bid library content with its
source, and gives every gap an owner and a date. The bid manager stays in charge: they choose the information and
confirm the register before any drafting starts, owners close their items, and the head of enterprise sales takes
the decisions and approves the submission. Scripts in `scripts/` do every count, date and match and build every
file, so no figure is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you
are about to do and why in one sentence at each step, and keep messages short.

## When to use

- A tender, RFP or invitation to tender has arrived and the pack has to be read in full before anyone writes.
- The bid manager needs the mandatory requirements, the question count against the client's index and the deadlines.
- The team wants a first draft from approved content rather than from an old response.
- An addendum or a new library export has arrived and the register and the draft must be run again.
- Someone wants to try the scenario with the Contoso Networks sample files.

## When NOT to use

- Setting, changing or approving prices. The pricing schedule is read for structure only.
- Legal mark-ups of contract terms or data processing terms.
- Deciding whether to bid. That decision belongs to the head of enterprise sales.
- Submitting answers or clarification questions to a client portal.

## Quick start

```
User: "Help me respond to an enterprise pursuit and tender"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/tir-inputs/
3. Reads every page                 tir.py load
4. Builds the matrix                tir.py analyse, then the bid manager confirms the register
5. Drafts from approved content     read evidence.md, write narrative.json, tir.py check
6. Routes the gaps                  tir.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/tender-intake-register; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/tender-intake-register 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name tender-intake-register 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/tir-skill/`. The references are in `$D/references/`.
2. Check that `tir.py`, `tir_load.py`, `tir_analyse.py`, `tir_build.py`, `tir_common.py`, `cwkit.py` and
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
   files", or "search my Microsoft 365"), change only that last TextBlock to say so and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information"):
   - "Use the sample files": made-up data for Contoso Networks answering a Woodgrove Bank tender due on 3 December
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the tender pack, your bid library export, the registers and the bid
     team's mail and Teams messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/tir-inputs/

- Sample files: run `python3 working/tir-skill/tir.py sample --out working/tir-inputs`. Tell the user these are 11
  made-up sources that stand in for what a bid team uses when a tender arrives (the client's portal, the bid
  library, the planning, assurance and CRM systems, the bid team site, Outlook and Teams), plus a guide that answers
  anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/tir-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose, and stay inside the one client and tender they named.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every page (task "Reads every page")

1. Run `python3 working/tir-skill/tir.py load --in working/tir-inputs --work working/tir-run`.
2. Tell the user in three to five short lines what you found: the client, the tender reference and its issue date,
   which file plays which part, what was set aside and why (an older library export, a second tender, the guide),
   and which optional sources are not in the files and what that means (with no bid team contacts, each gap goes to
   the library owner team).
3. If it ends with exit code 2, neither an invitation nor a questionnaire was found. Stop and ask for the tender
   pack. If only one of them is there, carry on and say what cannot be checked.

## Step 4: Build the matrix (task "Builds the matrix")

1. Run `python3 working/tir-skill/tir.py analyse --work working/tir-run`. Add `--as-of YYYY-MM-DD` when the user
   gave the date to count deadlines from (the guide's date is read automatically, otherwise today is used).
2. Show the register in brief, in three or four lines: the questions against the client's index (and any missing
   number), the mandatory requirements by status with the clause numbers of those not met, with a gap or with no
   question, and the business days to the clarification close and to the submission deadline.
3. The bid manager confirms the register before any drafting starts. Ask one AskUserQuestion call (header
   "Register") with at most three questions:
   - Always: "Do you confirm the register before I draft?" with "Confirm and draft" (I draft every answer from
     approved library content and route the gaps) and "Change something first" (tell me which requirement, question
     or library match to change).
   - Only when no guide or answer gives the working date and analyse notes that a deadline has already passed:
     "Count deadlines from which date?" Then re-run analyse with `--as-of`.
   - Only when load set aside a second invitation: "Which tender?" Then re-run load with `--tender "<reference>"`
     and analyse.
   With the sample files the guide settles everything except the confirmation, so ask that one question only.
4. For a change, a library match is set with `--map 2.5=SL-18` or removed with `--unmap 2.4` on analyse, and the
   client, tender or deadline with `--client`, `--tender` or `--deadline` on load. Re-run, show the lines that
   changed and ask for the confirmation again. The client's wording of a requirement is never changed.

## Step 5: Draft from approved content (task "Drafts from approved content")

1. Read `working/tir-run/evidence.md` in full.
2. Write `working/tir-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-draft.md`. In short:
   - Each answer keeps the approved library wording, in the client's voice and within its word limit. Never change
     or add a fact, a figure, a time or a service level, and never fill a gap with invented content.
   - A Conflict answer states the approved facts and does not hide the part that breaks the requirement. A Gap
     answer stays empty or covers only what approved content covers. The pricing schedule stays empty.
   - Never name a lapsed or uncleared reference or another client from a past response. Give contact roles only.
   - The cover letter carries every requirement that no question asks for.
   - Write one request per owner, the clarification for the bid manager to confirm and the decision note for the
     head of enterprise sales, all as drafts. Then the headline, the summary and five to seven questions to expect.
3. Run `python3 working/tir-skill/tir.py check --work working/tir-run` and fix everything it lists.

## Step 6: Route the gaps and save (task "Routes the gaps")

1. Run:
   `python3 working/tir-skill/tir.py build --work working/tir-run --out working/tir-out --preparer "<user name and role>" --approver "<head of enterprise sales, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Enterprise bid manager"). The
   approver is the head of enterprise sales named in the files or by the user, else leave it empty.
2. Publish the three files in working/tir-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded. When the user named
   a SharePoint or OneDrive folder, save copies there as new files only if they ask.
3. Show the result card: pass `working/tir-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the decisions and the first needed-by
   date, which file to open first (the workbook opens on its Summary sheet, with the gaps and owners), and that the
   web page is the one to share with a manager. Offer one next step, such as putting the requests to owners in
   Outlook drafts (own data only, never sent) or running again after an addendum.
5. If the user then asks who owns the gaps, answer in the chat from the Gaps and owners sheet: one line per owner
   with the item numbers and the needed-by date.

## Output

- **Requirements register and compliance matrix (Excel).** Opens on a Summary sheet: key figures, the story, a chart
  of answers by questionnaire section, the mandatory requirements that need action first with their status, the
  checks and how to read the workbook. Then Compliance matrix, Findings, Gaps and owners (with a chart of items per
  owner), Question register (in the client's order, with missing numbers shown), Timetable, Question count check,
  Sites and partner cover, Pricing structure (lines and units, no prices), Library entries, Checks, Questions and
  open items, Drafts (not sent) and Sources.
- **Response draft with sources (Word).** The result in brief, the tender at a glance, the decisions for the head of
  enterprise sales, gaps and owners, the mandatory requirements, the cover letter, then every answer in the client's
  section order with its source line and a review note for anything not final, the findings, questions to expect,
  the drafts (not sent), how the pack was prepared, the sources and an approval block.
- **What Cowork did (web page).** One page to share: the result, the answers by section, the items for review, how
  to read the files, the KPI this work moves and a note for the manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never submit anything to a client portal, never send a message and never change a source file or the
  bid library.
- Stay inside the user's tenant and permissions, and inside the one client and tender named. Never upload data to
  an outside service.
- Never use a draft, superseded or retired library entry, and say which export was set aside. A past response is a
  second source only, and another client's name never appears in the draft.
- Never enter, change or suggest a price. Deviations and prices held beyond the rate card are for the head of
  enterprise sales.
- Never invent a figure, a commitment, a reason or a source. An answer without approved content is a gap with a
  named owner.
- Name a reference customer only while its clearance is current, with the contact role and no contact details.
- Clarification questions are drafts for the bid manager to confirm and submit through the portal.
- The pack is a draft until the bid manager confirms the register and the head of enterprise sales approves the
  submission. Say so.

## Example

**Request:** "Help me respond to an enterprise pursuit and tender" with the sample files.

**Result** (check values for the sample, never copy them into a pack): the Woodgrove Bank tender WGB-RFP-2026-07 is
due at 12:00 UTC on Thursday 3 December 2026, 9 business days after Friday 20 November, and clarifications close in
2. The workbook holds 30 questions against 31 in the index: question 5.4 is missing, and Appendix C (data processing
terms) is not in the pack. 23 of 30 answers are drafted from approved content (17 ready, 4 to confirm and 2 in
conflict), 6 are gaps and the pricing schedule is priced separately. 10 of 17 mandatory requirements are met or
planned. Four-hour on-site response at every branch (6.2) and 99.95% availability at every branch (6.3) are not met,
and 7.2 has no question, so the cover letter names Lee Gu as implementation lead. 19 open items go to 9 people, with
3 decisions for Patti Fernandez by 12:00 UTC on Tuesday 24 November. The May 2026 library export was set aside.
