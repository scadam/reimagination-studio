---
name: tender-first-draft
description: |
  Prepares the first draft of a response to a treasury tender or a client due-diligence questionnaire for an RFP and
  due-diligence specialist. Reads every page of the pack, reconciles the questions with the client's own index, tests
  every mandatory requirement, drafts each answer in the client's numbering and word limits from library entries
  approved for external use, and routes every gap to a named specialist with a needed-by date. Delivers a gaps and
  compliance workbook that opens on a visual summary, a Word first draft with the source under every answer, the
  client's questionnaire with the draft answers filled in and a one-page web summary. Use when asked to
  "Help me with my treasury tenders and due-diligence questionnaires",
  "Draft the response to this RFP from our approved content", "Prepare a first draft of every answer",
  "Answer this due-diligence questionnaire from the library", "Build the compliance matrix for this tender" or
  "Show me which questions have no approved answer". Do NOT use for pricing or fee proposals, legal mark-ups of
  contract terms, or submitting anything to a client portal.
metadata:
  category: sales
  icon: DocumentEdit
  version: "1.0.0"
---

# First-draft response from approved content

## Overview

This skill helps an RFP and due-diligence specialist turn a tender pack or a client's due-diligence questionnaire
into a first draft that writers can review by exception. Cowork reads every page, builds the compliance matrix, drafts
each answer from approved content with its source and routes each gap to the person who can close it. The specialist
stays in charge: they choose the information, specialists confirm their answers, and the head of institutional sales
approves the response and submits it. Scripts in `scripts/` do every count, date, match and check and build every
file, so no status or figure is typed by hand. This may be the user's first time with Cowork, so be welcoming, say
what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- A tender or a due-diligence questionnaire has arrived and the bid team needs a first draft before the specialists
  are asked for anything.
- The client has published clarification responses or an addendum and the draft must be run again.
- The bid manager asks which mandatory requirements are at risk, or which questions have no approved answer.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Pricing, fee proposals or the pricing schedule. The pricing desk owns them and the skill leaves them untouched.
- Legal mark-ups of the client's contract terms.
- Uploading, submitting or sending anything to a client or a portal.
- Rewriting the answer library itself. The skill lists the entries to refresh for their owners.

## Quick start

```
User: "Help me with my treasury tenders and due-diligence questionnaires"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/tender-inputs/
3. Reads every page                tender.py load
4. Builds the matrix               tender.py analyse, then report the matrix and the mandatory requirements
5. Drafts from approved content    read evidence.md, write the answers in narrative.json, tender.py check
6. Routes the gaps                 write the requests, tender.py check, tender.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/tender-first-draft; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/tender-first-draft 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name tender-first-draft 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/tender-skill/`. The references are in `$D/references/`.
2. Check that `tender.py`, `tender_load.py`, `tender_analyse.py`, `tender_build.py`, `tender_common.py`, `cwkit.py`
   and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the analysis.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   page", "Builds the matrix", "Drafts from approved content", "Routes the gaps". Move each to in progress and
   completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only that last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Financial Services answering a Blue Yonder Airlines treasury
     RFP due on 11 December 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the tender pack, the answer library export, policies and certificates,
     specialist notes and the bid team's messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/tender-inputs/

- Sample files: run `python3 working/tender-skill/tender.py sample --out working/tender-inputs`. Tell the user these
  are 13 made-up sources that stand in for what a bid team works from (the client's portal, the content library,
  the policy and certificate registers, internal reporting, Outlook and Teams), plus a guide that answers anything
  you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/tender-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The four files offered on the scenario page work on their own: the run then says which
  sources are missing, such as the appendix the invitation names.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every page (task "Reads every page")

1. Run `python3 working/tender-skill/tender.py load --in working/tender-inputs --work working/tender-run`.
2. Tell the user in three to five short lines what you found: the client, the tender and its reference, the deadline,
   which file plays which part (the client's pack, the library, the registers, the notes and messages) and anything
   set aside and why (a superseded guide, a duplicate file).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No bid decision found, for a tender: ask whether the bid is approved and by whom, then re-run load with
     `--bid-decision "Approved by <name or role>"`. If the bid is not approved, stop: a tender is not drafted without
     a decision to bid. A due-diligence questionnaire from an existing client needs no bid decision.
   - No deadline found: ask for it, then re-run load with `--deadline YYYY-MM-DD --deadline-time HH:MM`.
   - No evidence period found while questions ask for yearly figures: offer the last three full calendar years or
     their own, then re-run load with `--evidence-years 2023,2024,2025`.
   If load ends with exit code 2, the questionnaire or the answer library is missing. Stop and say what is needed.

## Step 4: Build the matrix (task "Builds the matrix")

1. Run `python3 working/tender-skill/tender.py analyse --work working/tender-run`. The working date is today, the
   sample's own working date when the guide gives one, or `--as-of YYYY-MM-DD` if the user names another.
2. If it ends with exit code 2, a required source is missing. Stop and say what is needed.
3. Tell the user in two or three lines what the matrix shows, for example: "The workbook holds 35 rows but question
   4.6 is missing and 4.5 appears twice. 4 of 8 mandatory requirements are met, and the certificate fails 5.5."
   Name anything that needs a clarification before the client's window closes, with the closing time.

## Step 5: Draft from approved content (task "Drafts from approved content")

1. Read `working/tender-run/evidence.md` in full. For every question it gives the approved wording, the current
   figure to use, what must not be said, the client names to remove, why the question is open and who owns it.
2. Copy `narrative_template.json` to `working/tender-run/narrative.json` and write it following
   `references/writing-the-draft.md`. In short:
   - Answers are the client's text: plain sentences in the first person plural, within the word limit, yes or no
     first for a yes-or-no question, no source tags, no prices.
   - Keep the approved wording. Tailor it to the question but never change a fact, a figure, a time or a
     commitment. Where a newer policy or guide changes a figure, use the current figure and never the old one.
   - Every number comes from the approved wording, the current fact or the question. Never quote a specialist note,
     the Teams channel or internal management information. They go to the owner in the request.
   - Mark what is not final in square brackets for the reviewers: `[To confirm: ...]`, `[Gap: ...]`,
     `[At risk: ...]` or `[Not met: ...]`, with the owner and the date. Never fill a gap with invented content.
   - Remove every other client's name and never name a client as a reference.
   - Write the headline, two to four summary sentences with citations such as [S3], and five to seven questions
     the head of institutional sales is likely to ask, with suggested answers from the evidence.
3. Run `python3 working/tender-skill/tender.py check --work working/tender-run` and fix every line about an answer,
   the headline, the summary or the questions. The lines about requests are for Step 6.

## Step 6: Route the gaps and save (task "Routes the gaps")

1. In the same narrative.json write one request per person in the template, the clarification for the client and
   the decision note for the head of institutional sales, following `references/writing-the-draft.md`. Each request
   names the questions, says what is missing and why, gives the answer format and the needed-by date. The
   clarification is neutral, because every bidder sees the answers. Everything stays a draft.
2. Run `python3 working/tender-skill/tender.py check --work working/tender-run` again and fix everything it lists.
3. Run:
   `python3 working/tender-skill/tender.py build --work working/tender-run --out working/tender-out --preparer "<user name and role>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "RFP and due-diligence
   specialist"). Add `--approver "<name, role>"` only if the user names the approver. Otherwise the approver comes
   from the bid decision.
4. Publish the four files in working/tender-out/ to the output folder with CopyArtifact, one call per file,
   create-only: the workbook, the Word first draft, the questionnaire with the draft answers and the web page. If a
   name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/tender-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence (answers drafted from approved content,
   the mandatory requirement that fails), what must happen before the clarification window closes, which file to
   open first (the workbook opens on its Summary sheet) and that the web page is the one to share with a manager.
   Offer one next step: to go through the decisions for the head of institutional sales before the clarification
   window closes, to run again after the next clarification responses or, when the user works on their own data,
   to put the requests in their Outlook drafts, where they stay unsent.

## Output

- **Gaps and compliance workbook (Excel).** Opens on a Summary sheet: key figures, the story, answers by section,
  the gaps and owners with status colours, the checks and how to read the workbook. Then Gaps and owners (every open
  item ranked, with owner and needed-by date), Findings, Compliance matrix (each mandatory requirement and response
  rule, the questions that answer it and the result), Draft answers (the source log: answer, status, entry, version,
  review date, words against the limit), Question reconciliation, Library refresh, Set aside, Timeline, Checks,
  Questions and open items, Drafts (not sent) and Sources.
- **First-draft response (Word).** Key figures, the result in brief, findings at a glance, decisions for the head of
  institutional sales, the mandatory requirements, every answer in the client's order with its source line and
  status, the library entries to refresh, findings in detail, questions to expect, the requests, the clarification
  and the decision note (all unsent), how the draft was prepared, sources and an approval block.
- **The client's questionnaire with the draft answers (Excel).** A copy of the client's workbook with each draft
  answer in the Response column, two internal review columns and a Summary sheet to delete before submission. The
  pricing schedule is untouched and compared cell by cell.
- **What Cowork did (web page).** One page to share: the result, answers by section, what Cowork did step by step,
  the items for review, the KPI this work moves and a note for a manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a request, post a message, submit or upload a response, or change a library entry, a
  register or a source file. Requests, the clarification and the decision note are drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Use only library entries approved for external use. Never quote an entry marked internal, draft or retired, and
  never reuse a past answer outside its reuse approval.
- Never invent a figure, a date, a certification, a reference or a commitment to close a gap. Mark it open and name
  who can close it.
- Never use a figure that a newer policy or guide has replaced, and keep both sources visible in the source log.
- Never put a price in an answer and never touch the pricing schedule.
- Keep other clients out of the draft: remove their names from reused wording and name references only with the
  client's consent. Keep internal notes, Teams messages and management information out of the client's text.
- The response is a draft until the head of institutional sales approves it. Specialists own their answers. Say so.

## Example

**Request:** "Help me with my treasury tenders and due-diligence questionnaires" with the sample files.

**Result** (check values for the sample, never copy them into a response): Contoso Financial Services is answering
the Blue Yonder Airlines RFP BYA-TRS-2026, due Friday 11 December 2026 at 17:00 Eastern Time, 12 business days after
the working date. 27 of 35 answers are drafted from approved content (19 ready, 8 to confirm) and 8 are open. The
client's workbook holds 35 rows, as its index says, but question 4.5 appears twice and question 4.6 is missing. 4 of
8 mandatory requirements are met: the information security certificate expired on 31 October 2026 (Not met), there
is no licence in Brazil or India (At risk), the 2025 statements are signed only on 4 December (At risk) and the
implementation lead is not confirmed. The library's 72-hour incident notice would breach requirement 5.4, so the
draft uses the 24 hours of policy version 9. The USD cut-off is 16:00 rather than 17:00, and the superseded guide
version 5 is set aside. 17 items go to 12 owners, with 3 clarification items due before 12:00 Eastern Time on
Wednesday 25 November.
