# Packaged skill: tender-intake-register

Scenario page: "Help me respond to an enterprise pursuit and tender" (Telecom, media and advertising; Enterprise bid manager).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for a tender response

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in `working/tir-inputs/`, and
never upload, share, move or send anything.

## What an enterprise bid team uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The client's invitation: scope, documents in the pack, index of questions, timetable, submission rules, mandatory requirements | "invitation to tender", "ITT", "RFP", "request for proposal", the client's name and tender reference | Tender folder in SharePoint or Teams, saved from the client's supplier portal | Required (with the questionnaire) |
| 2 | The client's questionnaire and pricing schedule | "questionnaire", "Appendix A", "response workbook", "pricing schedule", "Appendix B" | Same tender folder | Required |
| 3 | Other appendices, addenda and clarification answers | "Appendix C", "addendum", "clarification", "Q&A log" | Tender folder, or mail from the portal | Advised |
| 4 | Bid library export: approved answers with ID, topic, owner, last reviewed date and status, with the rate card, partner input and bid rules | "bid library", "content library", "RFP library export", "answer library" | The RFP content library, exported by the bid team | Required to draft |
| 5 | Past responses | "response to", "submitted", the earlier client's name | Bid archive in the document management system | Optional, second source only |
| 6 | Site serviceability check | "serviceability", "site survey", "access check", "site list" | Solution architecture team site, network planning tool export | Advised for network tenders |
| 7 | Assurance register and reference programme | "certificate register", "policy register", "GRC export", "reference customers", "reference programme" | Assurance folder, CRM | Advised |
| 8 | Bid team contacts, owners, backups, leave and the bid plan | "RACI", "bid team", "contacts", "bid plan" | Bid team site | Advised (else the library owner teams) |
| 9 | The decision to bid | "decision to bid", "bid decision", "go/no-go" | Mail from the head of enterprise sales | Advised |
| 10 | Partner input and partner mail | the partner's name, "coverage", "response times", "subcontractor" | Outlook, partner management site | Optional |
| 11 | The bid team's Teams channel for this tender | the tender name or reference | Teams | Optional, routing evidence only |

## How to search

1. Fix the scope first: the client's name, the tender reference and the date the pack arrived. Stay inside that client
   boundary: never read another client's tender pack.
2. Files: search with the client's name and the reference, for example "Woodgrove Bank WGB-RFP-2026-07", "invitation to
   tender", "questionnaire", "bid library export", "serviceability", "reference programme", "RACI". Prefer the newest
   file of each kind. Ignore personal copies and older exports unless nothing else exists, and then say so.
3. Mail: the decision to bid, the partner's input and the client's notices (search words: the reference, "decision to
   bid", "clarification", the partner's name). Save each message as an .eml file if the tool allows, else as text.
4. Teams: read the bid team's channel for this tender. Keep only messages about it.
5. Download each file into `working/tir-inputs/` with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save mail as `.eml` files when possible. Otherwise write one text file per message:

```
From: Patti Fernandez <patti.fernandez@contoso.com>
Sent: Thursday, 12 November 2026 09:12
To: Saki Wada
Subject: Woodgrove Bank WGB-RFP-2026-07: decision to bid
<the message body, as written>
```

Teams messages go in one Word or text file, one line per message:

```
[Thu 19 Nov 2026 08:55] Isaiah Langer (Security and compliance lead): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it.

## If something is missing

| Missing | What to do |
|---|---|
| Invitation and questionnaire | Stop. There is nothing to register. Ask for the tender pack. |
| Questionnaire only | Carry on with the requirements register and say there are no questions to draft. |
| Invitation only | Carry on, ask for the deadline (load `--deadline`), and say that the mandatory requirements and the timetable could not be read. |
| Bid library | Carry on. Every answer becomes a gap with an owner, and the run says so. |
| An appendix the invitation names | Carry on. The run lists it as missing and drafts a clarification to ask for it. |
| Bid team contacts | Each gap goes to the library owner team, and the run says so. |
| Bid rules | The defaults in `tender-rules.md` apply, and the run says so. |
| Working date | Ask "Count deadlines from which date?" and pass it to analyse with `--as-of`. |
````

## references/tender-rules.md

````markdown
# Tender rules the scripts apply

The scripts read the bid team's own rules from a "Bid rules" sheet when there is one (Rule and Detail columns). When
a rule is not in the files, the default below applies and the run says so.

## Defaults

| Rule | Default |
|---|---|
| Mandatory terms | A sentence is a requirement when it uses must, shall, required or will not be considered unless. |
| Short deadlines | Flag a submission deadline fewer than 10 business days away and a clarification deadline fewer than 3. |
| Limits | A question with no limit is recorded as Not stated. |
| Prices | The pricing schedule is read for structure only. No price is entered or changed. |
| Client boundary | Only the folder and the client named by the bid manager. |
| Review age | An approved answer reviewed more than 6 months before the working date goes to its owner to confirm. |
| Answer status | An answer marked Draft, Superseded, Retired, Archived, Withdrawn, Expired or Internal is never used. |
| Internal review | Owners return answers 3 business days before the submission deadline, or on the date in the bid plan. |
| Clarifications | Items for the client reach the bid manager by 12:00 on the day the window closes, or as the bid plan says. |
| Deviations | An answer that does not meet a mandatory requirement goes to the head of enterprise sales before the clarification window closes. |
| References | A reference customer is named only while its clearance runs past the deadline, and only with the contact role. |
| Past responses | A second source only. Wording that differs from the current library is not used, and the other client's name is removed. |
| Business days | Monday to Friday, counted after the working date. Public holidays are not deducted unless the user gives them. |

## How a question gets its status

| Status | When |
|---|---|
| Drafted | Approved, current library wording covers every topic of the question (or the reference register or the partner input does). |
| To confirm | Approved wording exists but is older than the review age, uses general wording ("as in our standard schedule"), covers only part of the question, is contradicted by another source (dual links that some sites lack), depends on a missing question, or answers a requirement that is at risk. |
| Conflict | Approved wording exists but does not meet a mandatory requirement (for example 8 hours where 4 are required). |
| Gap | No approved content, only a draft or superseded entry, an attachment nobody has prepared, or a document the question names is missing. |
| Priced separately | The pricing schedule. The pricing manager completes it. |
| Missing | The client's index counts the question but the workbook does not hold it. |

## How a requirement gets its status

| Status | When |
|---|---|
| Met | The files show it is met (a certificate valid past the deadline, enough cleared references, approved wording within the required hours or level, an implementation plan that finishes in time). |
| Will comply | A submission rule the bid team follows by process (portal, attachments as PDF files, word limits). |
| Due soon | The deadline is closer than the bid team's flag. |
| Needs decision | Only the head of enterprise sales can settle it (for example prices held beyond the rate card's validity). |
| At risk | It depends on something the files do not settle (approved wording that holds only where a site has two links). |
| Not met | The files show it is not met for part of the scope. A decision is routed to the head of enterprise sales. |
| Gap | No evidence, a draft only, or the document it depends on is missing. |
| No question | No question asks for it. The cover letter carries it. |

## Ranking and routing

- High: a clarification, a decision, or an item on a mandatory requirement that is not met, has a gap or has no
  question. Medium: a scored question, an attachment or the pricing schedule. Low: the rest.
- Within a priority, the earlier needed-by date first, then clarifications, decisions, answers, partner items, the
  cover letter, attachments, confirmations and pricing, then the client's order.
- Each item has one owner: the named owner from the bid team contacts for the library owner team or the topic, else
  the team. When the owner is away on the needed-by date or for most of the business days before it, the item goes
  to the backup and the owner is copied.
````

## references/writing-the-draft.md

````markdown
# Writing narrative.json

Start from `working/tir-run/narrative_template.json` and save the result as `working/tir-run/narrative.json`.
Read `evidence.md` in full first. For every question it gives the status, the approved wording with its entry id
and review date, any facts to use (reference customers, partner cover), what must not be said, the names never to
use and the review note. The scripts have already decided every status, owner, date and note. You write the words.

The quickest way: a short Python script that loads the template, holds your wording in a dictionary by question
number, fills the other fields and writes `narrative.json`. Then run
`python3 working/tir-skill/tir.py check --work working/tir-run` and fix everything it lists.

## The answers (the client reads these)

Each answer is the text that goes into the client's portal and into the Word response draft. Write it for the
client: formal, plain sentences in the first person plural ("We ...", "Our ..."), in the client's own terms. Call
the client "the Bank" or by its name, as the invitation does.

| Status | What to write |
|---|---|
| Drafted | Keep the approved wording. You may tailor it to the question (answer the question first, join two sentences, use the client's name for the service) but never change a fact, a figure, a time, a service level or a commitment, and never add a figure. |
| To confirm | Write the approved wording as for Drafted. When the review note says the wording does not hold for part of the scope (for example dual links that some sites lack), limit the claim to the part where it holds. |
| Conflict | Write the approved facts only (for example the response time by region). Do not soften or hide the part that breaks the requirement, and do not promise the requirement either. The note asks for the decision. |
| Gap | Leave the answer empty, or write only the part that approved content covers. Never fill a gap with invented content. |
| Priced separately | Leave it empty. Prices go only in the pricing schedule, which the pricing manager completes. |

The scripts add the source line and the review note under every answer, so do not write them yourself.

Rules the check enforces:

- Stay within the word limit. A limit in rows or pages is for the owner of the attachment or the table.
- A yes-or-no question that is Drafted or To confirm starts with "Yes" or "No".
- Every number in an answer comes from that question's approved wording, its facts or the question itself. Never take
  a figure from the Teams channel, a mail, the serviceability check or another question.
- Never use a name listed under "Never name" (a lapsed or uncleared reference, another client from a past response).
- No prices or currency amounts, no contact names or telephone numbers, no source tags such as [S3], no Markdown and
  no notes in square brackets.
- For a table question, write one line per row, for example "Litware, banking, 140 sites, managed WAN and voice.
  Contact role: Head of network services." Give the contact role only, never the contact's name or number.

## The cover letter

Short and formal, to the client's procurement team, signed by the bid team. It carries every requirement listed in
`cover_letter.must_cover` that no question asks for (for example the named implementation lead, by name and
experience, with the clause number), and it discloses the subcontractors when the invitation asks for them. No prices,
no deviations and nothing about open decisions. 80 to 200 words.

## Requests to owners (drafts, never sent)

One request per person in `requests`, addressed exactly as in `to`. Each one:

- Subject: the tender and the items, for example "Woodgrove Bank tender: questions 2.1, 2.5 and 2.6 by Monday 30
  November".
- First line: a greeting with the first name, for example "Hello Pradeep,".
- One sentence on the tender and its deadline.
- For each item: its question or clause number, what is missing or out of date and why, and the format (word limit,
  table, or a PDF file named with the question number).
- The needed-by date from the template, written like "Monday 30 November" (with the time when there is one).
- When the request goes to a backup because the owner is away, say so and give the dates.
- Close by offering to talk it through ("I am happy to talk it through."), and sign with the preparer's first name. At most 220 words.

## The clarification (a draft for the bid manager to confirm and submit)

To the client's procurement team, through its portal. Every bidder sees the questions and the answers, so keep it
neutral: number one item per entry in `clarification.items`, name the question or appendix each time, state what the
pack shows and ask for what is missing. Never mention our own gaps, deviations, partners, sites or decisions.

## The decision note (a draft to the decider)

To the person in `decision_note.to`. For each decision in the template: the clause, what the files show, the options
the evidence supports with their cost or effect, and the date it is needed by, written like "Tuesday 24 November".
Ask them to approve the clarification wording before the window closes. At most 300 words.

## Headline, summary and questions

- `headline`: one sentence of at most 300 characters: how many answers are drafted from approved content, the most
  serious problem and the date that matters most.
- `summary`: two to four sentences with citations such as [S1]: the questions against the index, the mandatory
  requirements that are not met, what was set aside and why, and the open items with their date.
- `questions`: five to seven questions the head of enterprise sales is likely to ask (can we still bid, why not reuse
  the old answer, what goes to the client, who owns the gaps, is the timetable realistic, are prices in the draft),
  each with a suggested answer from the evidence and its citations.
- `manager_note` (optional): four or five sentences in the user's voice for their manager. Leave it empty for the
  default.
- `findings` (optional): `{"F3": {"what": "...", "action": "..."}}` to reword a finding with the same facts.

## Style

Formal British English, full sentences, no contractions, no semicolons, no Markdown. Dates in prose like "Tuesday 24
November 2026", times like "12:00 UTC". Copy every number from evidence.md, never from memory. Never say that
anything was sent, submitted, approved or agreed: everything here is a draft.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/tir.py, scripts/tir_analyse.py, scripts/tir_build.py, scripts/tir_common.py, scripts/tir_load.py

## What a good run on its sample files finds

1. Question 5.4 is missing: the invitation's index lists 31 questions, the workbook holds 30, and question 5.6 builds on 5.4. The clarification asking for it needs confirming by 12:00 UTC on Tuesday 24 November (Needs decision)
2. Appendix C (data processing terms) is listed in the invitation but is not in the pack, so requirement 4.4 and question 4.5 cannot be confirmed (Gap)
3. Requirement 7.2, a named implementation lead with at least five years of experience, has no question. The cover letter names Lee Gu, who offered in the Teams channel (No question)
4. On-site response within 4 hours is required at every branch. 114 of 120 branches are reached within 4 hours and the 6 island branches within 8. Fabrikam offers resident engineers at US$9,800 a month (Not met, decision for Patti Fernandez)
5. 99.95% availability at every branch is approved only where a branch has two links, and the serviceability check finds 9 branches with one link (99.0 to 99.5% by design) (Not met, decision for Patti Fernandez)
6. Clarifications close in 2 business days and the response is due in 9, both under the bid team's flags (At risk)
7. Version trap: the May 2026 library export and the June 2025 Tailspin Toys response say 99.99% at every site and a 72-hour incident notice, both superseded. The draft uses the current library (24 hours, so requirement 6.6 is met) (Set aside, resolved)
8. Prices must be firm for 180 days, to Tuesday 1 June 2027, beyond the rate card's validity of 31 March 2027, and no approved answer states a price validity (Needs decision)
9. Priority 1 resolution within 8 hours has no approved answer. SL-16 is a draft and is not used, and the service review that would approve it meets after the clarification window closes (Gap, Nestor Wilke by 24 November)
10. Capacity planning (SL-18) was last reviewed 13 months ago and service credits (SL-10) refer to a "standard schedule" that is not in the pack (To confirm)
11. References: the library says five are cleared, but the register shows A. Datum Corporation lapsed on 30 September 2026 and Tailspin Toys never cleared. The draft names three current references by contact role only, with no contact details (Supported, privacy guard)
12. Clean passes: ISO 27001 valid to 31 July 2029, a 24-hour service desk, 13 implementation waves finishing on 23 July 2027 against 30 September 2027, and 8 of 8 pricing lines mapped to the rate card (Pass)

## What it gives back

- Compliance matrix: Opens on a one-page summary with the mandatory requirements that need action first, the answers by section and the checks. Workbook.
- Response draft with sources: Every answer in the client's order from approved library content, with its source and a review note, and the cover letter. Document.
- Gaps and owners: Every gap with one named owner and a needed-by date, with the requests drafted for each owner. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it moves, to share with a manager. Web page.
