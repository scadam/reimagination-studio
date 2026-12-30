---
name: rfq-response-pack
description: |
  Builds the RFQ response pack for a quotation and application engineer. Reads every page of the customer's RFQ
  documents and addenda, sets every requirement against current approved evidence for the variant and line offered,
  checks the technical draft for out-of-date, contradictory and unsupported statements and needless deviations,
  drafts the response from approved library wording, checks the price basis, capacity and dates, and routes each gap
  to the engineer who can answer it, with a date. Delivers an Excel requirements and deviations matrix that opens on
  a visual summary, a Word quote pack draft with sources and a one-page web summary. Use when asked to "help me
  build my RFQ response pack", "check the draft for anything out of date", "build the requirements and deviations
  matrix for this RFQ", "which requirements of this RFQ are not met yet", "are any deviations no longer needed" or
  "draft the quote pack from approved content". Do NOT use for the decision whether to quote, for setting prices or
  margins, or for submitting a quote through a customer portal.
metadata:
  category: sales
  icon: DocumentCheckmark
  version: "1.0.0"
---

# RFQ response pack

## Overview

This skill helps a quotation and application engineer answer a request for quotation (RFQ) in full and on time.
Cowork reads every page, builds the requirements and deviations matrix, drafts the response from approved content
and routes the gaps to engineering. The engineer stays in charge: they choose the information, engineering answers
the open questions, the engineering lead decides deviations against mandatory requirements and the VP sales approves
the quote. Scripts in `scripts/` do every check and calculation and build every file, so no status, number or date is
typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why
in one sentence at each step, and keep messages short.

## When to use

- An RFQ has arrived and the requirements register, the technical draft and the quote pack need to come together.
- A draft is written and needs checking for anything out of date, contradictory or unsupported before review.
- An addendum, a new test report or a changed cycle time arrived after the register or the draft.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- The decision whether to quote. That is a sales decision before this work starts.
- Setting prices, discounts or margins. The pack checks the cost basis and leaves pricing to the VP sales.
- Submitting the quote, uploading to a customer portal or sending anything to the customer.
- Changing the capability library, a test report or the cost model. The pack proposes and people decide.

## Quick start

```
User: "Help me build my RFQ response pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/rfq-inputs/
3. Reads every page                rfq.py load
4. Builds the matrix               rfq.py analyse
5. Drafts from approved content    read evidence.md, write narrative.json (drafting part), rfq.py check --stage draft
6. Routes the gaps                 finish narrative.json, rfq.py check, rfq.py build, publish, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/rfq-response-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/rfq-response-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name rfq-response-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/rfq-skill/`. The references are in `$D/references/`.
2. Check that `rfq.py`, `rfq_load.py`, `rfq_analyse.py`, `rfq_findings.py`, `rfq_evidence.py`, `rfq_build.py`,
   `rfq_common.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the checks.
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
   - "Use the sample files": made-up data for Contoso Manufacturing and RFQ FM-8841 from Fabrikam Motors, received
     in October 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the customer's RFQ documents and addenda, your requirements register, the
     latest technical draft, the capability library, the cost model and the bid team's mail and Teams messages, and
     show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/rfq-inputs/

- Sample files: run `python3 working/rfq-skill/rfq.py sample --out working/rfq-inputs`. Tell the user these are 13
  made-up sources that stand in for what a quotation team uses when an RFQ arrives (the customer's sourcing request,
  specification, customer-specific requirements and an addendum, the register, two drafts of the technical proposal,
  the capability library, the cost workbook, an earlier quote, the quotation procedure, Outlook and Teams), plus a
  guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/rfq-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every page (task "Reads every page")

1. Run `python3 working/rfq-skill/rfq.py load --in working/rfq-inputs --work working/rfq-run`.
2. Tell the user in three to five short lines what you found: the customer, the RFQ and the part, how many pages
   and requirement clauses were read, which file plays which part, and anything set aside and why (an older draft, a
   guide, a duplicate). If no customer RFQ document was supplied (for example only the register, the draft, the
   library and the cost workbook), say that the register is taken as the full list and no page could be read.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Several RFQs in the folder: ask which one, then re-run load with `--rfq "<RFQ number>"`.
   - Several drafts with no clear newest one: ask which to check, then re-run load with `--draft "<number>"`.
   - The quote due date has passed and no review date is given: ask for the review date, then pass
     `--as-of YYYY-MM-DD` to analyse.
   - The engineering lead's and the VP sales' names, only if no file names them. They go in the approval block.
4. If load ends with exit code 2, a required source is missing (the capability library, or both the register and the
   RFQ documents). Say which one and stop.

## Step 4: Build the matrix (task "Builds the matrix")

1. Run `python3 working/rfq-skill/rfq.py analyse --work working/rfq-run`.
2. Tell the user in one or two lines what the matrix shows, for example: "14 of 24 requirements are met on current
   evidence. Three need a deviation, one needs a question to the customer and six need evidence or an answer. Two
   requirements were missing from the register." Name the review date it used.

## Step 5: Draft from approved content (task "Drafts from approved content")

1. Read `working/rfq-run/evidence.md` in full.
2. Start `working/rfq-run/narrative.json` from `narrative_template.json` and fill in `headline`, `summary`,
   `findings` and `response_intro`, following `references/writing-the-pack.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every finding's "what" cites its sources (S1, S2 and so on) and names the clause, statement, entry or report.
   - Keep each finding's status, owner and date. The scripts chose the approved wording for the response: never
     rewrite it, and never present other wording as approved.
   - Evidence for another variant, plant or line is not proof. Say so plainly.
3. Run `python3 working/rfq-skill/rfq.py check --work working/rfq-run --stage draft` and fix everything it lists.
4. Tell the user in one or two lines what the draft check found, for example: "5 of the 16 statements in draft 2
   need a fix, and one deviation is no longer needed."

## Step 6: Route the gaps and save (task "Routes the gaps")

1. Add `questions_for_engineering`, `clarifications`, `questions`, `drafts` and `manager_note` to narrative.json,
   following `references/writing-the-pack.md`:
   - One specific question for each Q id, to the person named, with the number and source that make it necessary.
   - One neutral question for each K id, for the customer, with nothing internal in it.
   - Five to nine questions the VP sales is likely to ask, with suggested answers and sources.
   - One draft for each D id: an internal draft asks all of that person's questions and asks for a reply by the date
     given. The customer draft names no cost, rate, margin, internal id or colleague. Drafts are never sent.
   - When a message gives a personal reason for an absence, never repeat it. Use only the return date.
2. Run `python3 working/rfq-skill/rfq.py check --work working/rfq-run` and fix everything it lists.
3. Run:
   `python3 working/rfq-skill/rfq.py build --work working/rfq-run --out working/rfq-out --preparer "<user name and role>" --reviewer "<engineering lead, if known>" --approver "<VP sales, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Quotation and application
   engineer"). The reviewer and the approver come from the files or the user's answers, else leave them empty.
4. Publish the three files in working/rfq-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/rfq-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the most urgent date and question, what
   needs a decision and who decides, which file to open first (the workbook opens on its Summary sheet), and that the
   web page is the one to share with a manager. Offer one next step, such as putting the drafts in the user's Outlook
   drafts folder (only when they work on their own data, and never sent) or re-running when the answers arrive.

## Output

- **Requirements and deviations matrix (Excel).** Opens on a Summary sheet: key figures, the story, the
  requirements by customer document and status, the items for review, the checks and how to read the workbook. Then
  the Requirements matrix (every requirement with its reference, the position on current evidence, what the draft
  says, the status, what to do and the owner), Findings, Proposed response, Deviations, Open questions, the draft
  statement check, Price basis (with a cost bridge), Line capacity, Certificates, Key dates, Past quotes, Pages read,
  Checks, Questions and open items, Drafts (not sent) and Sources.
- **Quote pack draft with sources (Word).** Key figures and the result in brief, the findings at a glance, the RFQ
  and its dates, the requirements that need work, the technical response from approved wording, the deviations, the
  price basis and its validity, capacity and quote history, the open questions for engineering, the clarification
  for the customer, the decisions, the findings in detail, questions to expect, open items, drafts (not sent), how
  the pack was prepared, sources and an approval block for the engineering lead and the VP sales.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the requirements
  by document, what Cowork did step by step, the items for review, how to read the files, the KPI this can move and
  a note the engineer can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, submit or upload a quote, or change the draft, the library, a report, the cost
  model or any source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Approved wording only: use library entries approved for external use, reviewed within the procedure's time, for
  the variant, plant and line offered. Never treat evidence for another configuration as proof.
- Never invent a test result, a date, an owner, a reason or a source. Mark what is not supported and name who can
  confirm it.
- Deviations, options and commercial terms are proposals. The engineering lead decides deviations against mandatory
  requirements, and the VP sales decides commercial deviations, options and the price basis.
- Keep internal costs, rates and margins out of anything meant for the customer.
- Personal details stay out: name colleagues by name and role, and never repeat a reason for an absence.
- The pack is a draft until the VP sales approves it. Say so.

## Example

**Request:** "Help me build my RFQ response pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): RFQ FM-8841 from Fabrikam Motors for the
coolant pump housing H2, review date Wednesday 25 November 2026. 14 of 24 requirements are met on current evidence
(12 as drafted, 2 once the draft is corrected), 3 need a deviation, 1 a clarification and 6 evidence or an answer.
Specification 5.3 (helium leak test, page 7) and Addendum 1 (carbon footprint) are missing from the register. Draft 2
offers 16 weeks against a mandatory 12 with no deviation listed (Conflict). Its 6.0 bar leak test rests on variant H1
evidence, while H2 passed 4.5 bar (Unsupported). The Plant 2 ISO 9001 certificate ends on 31 March 2027, before start
of production (At risk). DEV-01 is no longer needed, and machining takes 45 seconds rather than 42. A cost of US$7.53
a housing meets the RFQ against US$7.09, and the price list ends before the quote validity. 10 questions go to 8
people, the cycle-time and roughness questions to Miriam Graham while Lee Gu is away. Draft 1 is set aside.
