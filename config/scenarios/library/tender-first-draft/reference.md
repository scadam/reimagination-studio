# Packaged skill: tender-first-draft

Scenario page: "Help me with my treasury tenders and due-diligence questionnaires" (Financial services; RFP and due-diligence specialist).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for a tender or due-diligence questionnaire

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move or send anything.

## What a bank uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The client's invitation: timetable, response rules, mandatory requirements, service levels | "RFP", "invitation to tender", "ITT", "request for proposal", "DDQ cover letter", the client's name | Tender folder in SharePoint or Teams, saved from the client's procurement portal | Required (else the deadline and rules come from the user) |
| 2 | The client's questionnaire: questions, word limits, the client's index, the pricing schedule | "questionnaire", "response workbook", "DDQ", "RFP questions", "Schedule" | Same tender folder | Required |
| 3 | Appendices and clarification responses | "Appendix", "Annex", "clarification", "Q&A log", "addendum" | Tender folder, or mail from the portal | Advised |
| 4 | The bid decision | "bid decision", "go/no-go", "approved to bid" | Mail from the head of the business, or the bid register | Required for a tender |
| 5 | Answer library export with owner, version, last reviewed date and external-use flag | "answer library", "content library", "RFP library export" | The RFP content management system, exported by the bid team | Required |
| 6 | Past responses and their reuse approval | "submitted response", "previous RFP", the past client's name | Bid archive | Optional |
| 7 | Document register: policies, certificates, product guides, fact sheet, with version and dates | "policy register", "certificate register", "document register" | Policy management (GRC) system, assurance folder | Advised |
| 8 | Current product guides, policies and certificates themselves | "product guide", "policy v", "certificate" (often PDF) | Product library, policy library, assurance folder | Optional |
| 9 | Licence register and client reference register with consent | "licence register", "reference list", "consent" | Legal and CRM | Optional |
| 10 | Bid rules: review interval, reply time, internal review date, holidays | "bid governance", "bid rules", "bid standard" | Bid team site | Advised (defaults apply) |
| 11 | Specialist directory: topic, region, specialist, backup, availability | "contacts", "who answers", "SME list" | Bid team site | Advised (else the library owner team) |
| 12 | Specialist notes, mail and the bid team's Teams channel | Notes and replies about this tender | Outlook and Teams | Optional, evidence for routing only |
| 13 | Internal management information | "MI", "statistics", "volumes" | Reporting team site | Optional, never quoted |

## How to search

1. Fix the scope first: the client's name, the tender reference and the date the pack arrived.
2. Files: search with the client's name and the reference, for example "Blue Yonder Airlines RFP", "BYA-TRS-2026",
   "answer library export", "policy register", "certificate", "product guide", "bid rules", "specialist contacts".
   Prefer the newest file of each kind in the tender folder and the library. Ignore personal copies and drafts unless
   nothing else exists, and then say so.
3. Mail: the bid decision and the client's clarification notices (search words: the reference, "clarification",
   "bid decision", "approved to bid"). Save each message as an .eml file if the tool allows, else as text.
4. Teams: read the bid team's channel for the same tender and window. Keep only messages about this tender.
5. Download each file into `working/tender-inputs/` with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save mail as `.eml` files when possible. Otherwise write one text file per message:

```
From: Lidia Holloway <lidia.holloway@contoso.com>
Sent: Monday, 9 November 2026 15:42
To: Megan Bowen
Subject: Blue Yonder Airlines RFP BYA-TRS-2026: approved to bid
<the message body, as written>
```

Teams messages go in one Word or text file, one line per message:

```
[Mon 9 Nov 2026 16:20] Lidia Holloway (Head of Institutional Sales): <the message, as written>
```

Specialist notes go in one Word or text file, a heading line per note followed by its text:

```
Information security (Jamie K.), 2026-11-12
<the note, as written>
```

Copy text exactly as written. Do not summarise or correct it.

## If something is missing

| Missing | What to do |
|---|---|
| Questionnaire | Stop. There is nothing to draft. Ask for it. |
| Answer library | Stop. Without approved content every answer would be a gap. Ask for the export. |
| Invitation | Carry on, ask for the deadline, and say that the mandatory requirements could not be checked. |
| Bid decision | Ask whether the bid is approved. Do not draft a tender with no decision to bid. |
| An appendix the invitation names | Carry on, list it as missing, and draft a clarification to ask for it. |
| Specialist directory | Route each gap to the library owner team and say so. |
| Document register | Carry on, say that newer versions of policies and guides could not be checked. |
| Bid rules | Use the defaults in `tender-rules.md` and say so. |
````

## references/tender-rules.md

````markdown
# How the scripts decide: statuses, rules and defaults

The scripts apply these rules to every question and requirement. When the user's bid rules say something different,
the bid rules win.

## Content that may be used

- Only library entries approved for external use (the external-use flag is Yes) and not marked Draft or Retired.
- An entry reviewed more than 12 months before the response deadline is out of date: it can be drafted, but its
  owner must confirm it (status To confirm).
- An entry whose source document has a newer version in the document register, or whose figure differs from a
  current policy or guide, is drafted with the current figure and marked To confirm. Both sources stay visible.
- A past answer is used only when its response is approved for reuse, the answer's topic is within the reuse note
  ("Implementation and service answers can be reused"), it contains no price, and the client's name is removed.
- Specialist notes, Teams messages and internal management information are evidence for routing and for the
  requests. They are never quoted in an answer.

## Answer statuses

| Status | When |
|---|---|
| Ready | An approved entry answers the question, is in date, agrees with the current sources and fits the limit. |
| To confirm | Drafted from approved content, but an owner must confirm a newer figure, an old review date, reused wording or client consent. |
| Gap | No approved content, only part of the question covered, a region or year not covered, or no figures where statistics are asked. |
| At risk | A mandatory requirement or an attachment depends on something not yet true (a licence in a listed country, statements still to be signed). |
| Not met | A mandatory requirement fails as things stand (for example a certificate that expires before the deadline). |

## The matrix

- Questions are reconciled by number and by section with the client's index and the count stated in the
  invitation. A total that agrees can still hide a repeated number and a missing question.
- A sentence with must, shall, required or will not be considered is a requirement. The mandatory section's clauses
  are tested one by one: thresholds (hours, percentages), certificate validity at the deadline, licences against the
  client's countries, statements for the evidence years, nominations still unconfirmed.
- The evidence years are the years the invitation names, else the last three full calendar years before the deadline.

## Routing and dates

- Each open item goes to the specialist in the directory whose topic and region fit the library owner, else the
  question's section. When nobody is named for the region, the head of the topic is asked and the decider names an
  owner. When nobody is named at all, the library owner team is asked.
- A specialist away on the needed-by date is replaced by the backup. A specialist away before the deadline has the
  backup copied.
- Needed-by: two business days from the working date (skipping weekends and the bid rules' holidays), never after the
  day before the internal review. Items that need a clarification are needed before the clarification window closes.
- Internal review: from the bid rules, else three business days before the deadline.

## Ranking of the gaps and owners list

1. Mandatory requirement not met, at risk or awaiting a decision.
2. Items that need a clarification before the window closes.
3. Conflicts between the library and a current source.
4. Gaps in scored questions.
5. Other gaps.
6. Answers to re-confirm.

Within a group: Not met, then At risk, then Needs decision, then Gap, then To confirm, then by needed-by date and
question number.

## Severity (from the bank's bid rules)

Critical: a mandatory requirement is unmet or contradicted. High: a stale figure or an expired certificate. Medium:
facts that differ between sections. Low: a review date close to the limit.
````

## references/writing-the-draft.md

````markdown
# Writing narrative.json

Start from `working/tender-run/narrative_template.json` and save the result as `working/tender-run/narrative.json`.
Read `evidence.md` in full first. For every question it gives the approved wording, the current figure to use, what
must not be said, the names to remove, why the question is open and who owns it. The scripts have already decided
every status, owner and date. You write the words.

The quickest way: a short Python script that loads `analysis.json` and the template, holds your wording in a
dictionary by question number, and writes `narrative.json`. Then run
`python3 working/tender-skill/tender.py check --work working/tender-run` and fix everything it lists.

## The answers (the client reads these)

Each answer is the text that goes into the client's questionnaire and the Word draft. Write it for the client:
formal, plain sentences in the first person plural ("We ..."), in the client's own terms.

| Status | What to write |
|---|---|
| Ready | Keep the approved wording. You may tailor it to the question asked (answer the question first, join two sentences, use the client's name for the service) but never change a fact, a figure, a time, a service level or a commitment, and never add a figure that is not in the approved wording. |
| To confirm | Use the approved wording with the current figure from "Current fact to use", never the "Must not say" value. End with a review note in square brackets that says what the owner must confirm, for example `[To confirm: the 16:00 cut-off with Kai L. by Friday 27 November.]` |
| Gap | Write the part that approved content covers, if any, then a note: `[Gap: 2023 figures and the split by payment type, from Kai L. by Friday 27 November.]` If nothing approved applies, start with "No approved answer." and then the note. |
| At risk | Write what is approved, then `[At risk: ...]` with what could fail and the date. |
| Not met | Do not state anything that is no longer true. Write `[Not met: ...]` with the fact, the decision needed and who takes it. |

Rules the check enforces:

- Stay within the word limit. Words inside square brackets are review notes and do not count.
- A yes-or-no question that is Ready or To confirm starts with "Yes" or "No". When the files cannot settle it (for
  example the appendix the question names is missing), write only the review note and no answer for the client.
- Every number in the client's text comes from the approved wording, the current fact or the question. Never take
  a figure from a specialist note, the Teams channel or internal management information: those go to the owner in
  the request, for approval.
- Remove every other client's name ("Tailspin Toys has a named relationship manager" becomes "Each client has a
  named relationship manager"). Never name a client as a reference.
- No prices anywhere in an answer. Prices belong only in the pricing schedule, which stays untouched.
- No source tags ([S2]) in answers. The documents show the source beside each answer.
- For a question that is missing from the client's workbook, draft it all the same and add
  `[Missing from the workbook: answer once the client confirms where.]`

## Findings

The template gives each finding's facts in `what` and the next step in `action`. Keep the ids and titles. You may
rewrite `what` and `action` in plainer words with the same facts and citations, or leave them as they are.

## Requests to specialists (drafts, never sent)

One request per person in the template, addressed exactly as in `to`. Each one:

- Subject: the tender and the questions, for example "Blue Yonder Airlines RFP: questions 2.1 and 2.3 by Friday
  27 November".
- Greeting with the first name, one sentence on the tender and its deadline.
- For each question: its number, the question in the client's words, what is missing or out of date and why, and the
  answer format (word limit, table or attachment).
- The needed-by date from the template, written like "Friday 27 November". When a backup is copied, say why.
- Close by offering to talk it through, and sign with the preparer's first name. 80 to 220 words.

## The clarification (a draft for the decider to approve and submit)

Written to the client's procurement team. Every bidder sees the answers, so keep it neutral and never reveal the
bank's own weaknesses (no countries without a licence, no certificate dates). Number the questions, one per item in
the template, and name the question or requirement number in each.

## The decision note (a draft to the decider)

To the person in `decision_note.to`. List each decision in the template with what is known, the options the evidence
supports and the date it is needed by. Ask them to approve the clarification wording before the window closes. At
most 250 words.

## Headline, summary and questions

- `headline`: one sentence. How many answers are drafted from approved content, the most serious problem and the
  date that matters most.
- `summary`: two to four sentences with citations such as [S2]: what was found in the matrix, the mandatory
  requirements, the conflicts the draft corrected, and what is open with whom.
- `questions`: five to seven questions the decider is likely to ask (can we still bid, what if the certificate is
  late, why not use the old answer, who owns the gaps, what goes to the client), each with a suggested answer from
  the evidence and its citations.
- `manager_note` (optional): four or five sentences in the user's voice for their manager. Leave it out to use the
  default.

## Style

Formal British English, full sentences, no contractions, no semicolons, no Markdown. Dates in prose like "Friday
27 November 2026". Never say anything was sent, submitted or approved: everything here is a draft.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/tender.py, scripts/tender_analyse.py, scripts/tender_build.py, scripts/tender_common.py, scripts/tender_load.py

## What a good run on its sample files finds

1. Question 4.6 is missing from the client's workbook. The workbook holds 35 question rows, as the client's index says, only because question 4.5 appears twice (rows 26 and 27). The invitation says question 4.6 asks for incident statistics (Needs decision: a clarification before 12:00 Eastern Time on Wednesday 25 November)
2. The information security certificate expired on 31 October 2026 and the renewal is expected on 15 December, after the deadline (mandatory requirement 5.5). A draft library entry for the renewal is not used (Not met)
3. The library's incident notice is 72 hours (information security policy version 8), which would breach mandatory requirement 5.4. Policy version 9 says 24 hours, and the draft uses it (Conflict, corrected in the draft)
4. The same-day USD cut-off: the library entry and payments product guide version 5 say 17:00 Eastern Time, while guide version 6 says 16:00. Version 5 is superseded and set aside (Conflict, corrected in the draft (version trap))
5. The recovery time objective: the library says four hours, business continuity policy version 7 says two hours. Requirement 5.7 (at most four hours) is met either way (Conflict, the answer is To confirm)
6. Staff numbers: question 5.2 would say about 1,198 colleagues (fact sheet version 3) while question 1.2 says about 1,240 employees (version 4) (Conflict across answers, To confirm)
7. Payment volumes: the library has totals for 2024 and 2025 only, while the client asks by payment type for 2023 to 2025. A retired entry is set aside, and the internal management information is never quoted (Gap)
8. Licences: Appendix 2 lists Brazil and India, where the licence register shows no licence (mandatory requirement 5.1) (At risk)
9. The 2025 audited statements are due to be signed on Friday 4 December, two business days before the internal review (mandatory requirement 5.2) (At risk)
10. The implementation lead (mandatory requirement 5.8) is proposed but not confirmed (Needs decision)
11. References and other clients: consent is recorded for one of three references, so the draft names no client. Reused service wording names Tailspin Toys and the name is removed. A Tailspin Toys hedging answer is outside its reuse approval and is not used (Needs decision (privacy guard))
12. Clean passes: dual authorisation (5.3), platform availability of 99.95 percent against 99.9 (5.6, every month of 2025 at or above 99.9 percent), Appendix 2 volumes agree with the pricing schedule, and the pricing schedule is left untouched (Pass)

## What it gives back

- First-draft response with sources for every answer: Every answer in the client's order and word limits with its source and status, the decisions needed and the requests to specialists, all unsent. Document.
- Gaps and owner list: Opens on a one-page summary: answers by section, every open item with a named owner and a needed-by date, and the checks. Workbook.
- Compliance matrix: Each mandatory requirement and response rule, the questions that answer it and what Cowork found. A sheet in the workbook.
- The client's questionnaire with the draft answers: A copy of the client's workbook with the draft answers in the Response column and the pricing schedule untouched. Workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
