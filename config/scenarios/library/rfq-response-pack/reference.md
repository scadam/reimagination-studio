# Packaged skill: rfq-response-pack

Scenario page: "Help me build my RFQ response pack" (Manufacturing; Quotation and application engineer).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for the RFQ response pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a quotation team uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Customer RFQ documents: sourcing request, technical specification, customer-specific requirements | "RFQ", "request for quotation", "sourcing request", "specification", "CSR", the RFQ number | Customer supplier portal download, saved to the opportunity folder in SharePoint or Teams | Strongly advised. Without them the register is taken as complete and no page is read |
| 2 | Requirements register with key dates and the bid team | "requirements register", "compliance matrix", "RFQ register", the RFQ number | Opportunity folder, CRM opportunity record export | Required, or the RFQ documents |
| 3 | Approved capability library, validation report index, certificate register, source priority | "capability library", "approved statements", "validation reports", "certificates" | Engineering SharePoint list, PLM test report index, quality system export | Required. Stop without it |
| 4 | Technical proposal draft with its statement and deviation tables | "technical proposal", "draft", the RFQ number | Opportunity folder, document management system | Advised. Without it the draft check is not run |
| 5 | Cost model, price list, line capacity plan, quote history | "cost model", "price list", "capacity plan", "past quotes" | Cost estimating workbook, ERP price list, S&OP plan, CRM quote history | Advised (price basis, capacity, history) |
| 6 | RFQ addenda and buyer mail | "addendum", "amendment", "clarification", the RFQ number | Outlook | Advised. An addendum often arrives after the register is confirmed |
| 7 | Quotation procedure | "quotation procedure", "quote process", "QP" | Policy library | Advised (review age, review days, standard warranty) |
| 8 | Engineering mail and the bid team channel | Replies from test, process, quality, logistics and cost, the RFQ channel | Outlook, Teams | Advised (newer values, dates, who is away) |
| 9 | Earlier quotes to the same customer | "quote", "quotation", the earlier quote numbers | Quote archive | Optional (copied wording) |

## How to search

1. Fix the subject first: the customer, the RFQ number and the part. Ask the user if they are not clear.
2. Files: use the Microsoft 365 search tool with the RFQ number and the customer, for example "FM-8841", "FM-8841
   sourcing request", "FM-8841 requirements register", "technical proposal FM-8841", "capability library",
   "cost model 2026". Prefer the newest version in the opportunity folder, keep every draft so the scripts can set
   the older ones aside, and say which one is checked.
3. Mail: search for the RFQ number since the RFQ was received. Read every addendum and every reply from
   engineering in full.
4. Teams: read the bid team channel for the RFQ over the same window. Keep only messages about this RFQ.
5. Download each file into working/rfq-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file, or write one text file for mail and one for Teams messages in
working/rfq-inputs/.

rfq-mail.txt, one block per message:

```
From: Lee Gu <lee.gu@contoso.com>
Sent: Thursday 12 November 2026 15:40
To: Henrietta Mueller
Subject: RE: FM-8841: H2 cycle time on Line 4
<the message body, as written>
```

rfq-channel.txt, one line per message:

```
[Tue 24 Nov 2026 09:15] Patti Fernandez (VP sales): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the pack quotes it. Leave out nothing, and let the
scripts keep personal details out of the pack.

## If something is missing

| Missing | What to do |
|---|---|
| Capability library | Stop. Ask for it. Nothing can be checked without approved evidence. |
| Register and RFQ documents | Stop. Ask for one of them. |
| RFQ documents only | Carry on with the register. Say that no page was read and clauses outside the register cannot be found. |
| Technical proposal draft | Carry on. The response is drafted from the library and the draft check is not run. |
| Cost workbook | Carry on. Say that the price basis, capacity and history checks were not run. |
| Quotation procedure | Use the fallback rules in rfq-review-rules.md and say so. |
| Mail and Teams | Carry on. Say that newer values, dates and absences could not be checked. |
````

## references/rfq-review-rules.md

````markdown
# The review rules the scripts apply

The scripts in `scripts/` apply these rules. Read them to explain a status to the user. Where the user's quotation
procedure gives a different value (review age, review days, standard warranty), the procedure wins and the pack says
which clause it used. Where no procedure is supplied, the fallback values below apply and the pack says so.

## Requirement status (the matrix)

| Status | Meaning |
|---|---|
| Comply | Current approved evidence for the variant, plant and line offered meets the limit, and the draft says so. |
| Correct the draft | The evidence meets the limit, but the draft cites a superseded entry, evidence for another variant or line, or lists a deviation that is no longer needed. |
| Clarify | One approved entry gives two values for different conditions (for example a new variant and a variant in series), so the customer is asked how the clause applies. |
| Deviation | The best current evidence does not meet the limit, or the standard offer differs. It must be on the customer's deviation sheet. |
| At risk | A certificate is not valid on a date the customer names and no recertification audit is on file. |
| Not shown | The only evidence is for another variant or line, or the test stopped short of the limit. |
| Not answered | Nothing in the files answers the requirement. |

## Evidence

- Only library entries with External use = Yes count, and only when reviewed within 12 months of the quote due date
  (fallback, or the procedure's value).
- Evidence counts only for the variant, plant and line offered. Plant-wide entries count for every line of that plant.
- The newest approved entry or validation report on the same subject applies. A sentence in an entry that says a
  value is "not demonstrated", "not achieved" or "not tested" does not count as evidence for that value.
- The direction of a limit comes from its words (maximum, at most, not exceed, minimum, at least). Without such
  words the subject decides (a leak rate, roughness or lead time is a maximum, a pressure or temperature a minimum).
- The same fact must have one value everywhere. The newest measurement (a report, a library entry or an engineer's
  message) is current. A cost model or a draft only repeats a value.

## Draft statements and deviations

- Statement verdicts: Contradicts RFQ (breaks a mandatory limit with no deviation listed), Wrong variant, Superseded
  entry, Not valid at SOP, Older value, Not approved, Stale review, Broken reference, No requirement, Current.
- Deviation verdicts: Still needed, No longer needed (current evidence meets the requirement, so it can be withdrawn),
  Avoidable (a priced option meets a desirable requirement, so the VP sales chooses), Not on the list (the offer
  differs from the requirement and the draft does not list it).
- The engineering lead decides deviations against mandatory requirements. The VP sales decides commercial
  deviations, options and the price basis.

## Certificates, capacity and price

- A certificate the customer requires must be valid at nomination and at start of production (and through supply
  where asked), or a recertification audit date must be on file.
- Capacity: planned load plus the annual volume with its flexibility must fit the candidate line, also at the
  newest cycle time.
- Price basis: the cost model prices what the draft offers. The cost a housing that meets the RFQ adds corrections
  (for example a newer cycle time, with the scrap allowance recomputed) and the priced options a mandatory
  requirement needs. Options for desirable requirements are shown apart for the VP sales.
- The price list must hold until the end of the quote validity, or until nomination when no validity is given.

## Dates and routing

- Working days are Monday to Friday. Public holidays are not known to the scripts, so say so when a date is tight.
- The internal quote review and the pack date come from the bid team's messages. Otherwise the review is 3 working
  days before the quote due date (fallback) and the pack is due the working day before the review.
- Questions that may need a question to the customer are needed the working day before supplier questions close.
  The cost-model update is needed 2 working days before the pack date, and a value it depends on (such as a cycle
  time) the working day before that. Everything else is needed by the pack date, or by the earliest date the owner
  has said an answer can be ready.
- Each question goes to the person who owns the subject in the bid team list. When a message says that person is
  away and names a colleague who covers, the question goes to that colleague with only the return date as reason.

## Severity and order

- High: a mandatory requirement is affected or the quote would state something the evidence does not support.
- Medium: cost, consistency, dates and commercial terms.
- Low: desirable requirements.
- Order: severity, then Conflict, Unsupported, Gap, At risk, Needs decision, No longer needed, then the order of the
  requirements.

## Source priority

When two customer documents set different limits for the same subject, the customer-specific requirements apply
first, then the specification, then the sourcing request, unless the Source priority sheet of the capability
library says otherwise. The conflict is always shown, and engineering decides.
````

## references/writing-the-pack.md

````markdown
# Writing narrative.json

Start from working/rfq-run/narrative_template.json and save the result as working/rfq-run/narrative.json. Read
evidence.md in full first. It gives the RFQ and its dates, every requirement with the position that current evidence
supports, the findings in rank order with their facts and sources, the questions for engineering in the order they
are needed, the clarifications for the customer, the recipients of the drafts, the price basis, the capacity, the
quote history and the checks.

You write in two passes, one for each task:
- "Drafts from approved content": `headline`, `summary`, `findings` and `response_intro`. Then run
  `rfq.py check --work working/rfq-run --stage draft`.
- "Routes the gaps": `questions_for_engineering`, `clarifications`, `questions`, `drafts` and `manager_note`. Then run
  `rfq.py check --work working/rfq-run` and fix everything it lists.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure, compute it with Python.
  Never do arithmetic in your head. The quickest way is a short Python script that reads analysis.json, holds your
  wording and writes narrative.json.
- Cite sources as [S1] or [S3, S7] after the fact they support. Every finding's "what", every summary sentence and
  every answer cites at least one source.
- Keep each finding's status, owner and date. You may shorten a title, never change its meaning.
- The scripts chose the approved wording for the response. Never rewrite, soften or extend approved library wording,
  and never present wording that is not in the library as approved.
- Evidence for another variant, plant or line is not proof. Say so plainly when a claim rests on it.
- Never invent a test result, a date, an owner, a reason or a source. Say what the records show and name who can
  confirm the rest.
- Deviations and commercial terms are proposals. The engineering lead decides deviations against mandatory
  requirements and the VP sales decides commercial deviations, options and the price basis. Write "propose" and
  "decide", never "approved", "withdrawn" or "agreed".
- Privacy: when a message gives a personal reason for a colleague's absence, never repeat it. Use only the return
  date and the colleague who covers ("Lee Gu is away until Wednesday 2 December 2026"). Name colleagues by name and
  role only.
- The customer sees nothing internal: the clarification and the customer draft name no cost, price list, rate,
  margin, library entry, report, internal id or colleague other than the key account manager.
- Write short, plain sentences in formal British English. No contractions, no semicolons, no Markdown. Dates like
  "Friday 27 November 2026". No adjectives such as "significant" without a number.
- Nothing has been sent, submitted or agreed. Drafts are drafts.

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most about 300 characters: how many requirements are met on current evidence, the issue that most affects the quote, and the date that matters next. |
| summary | Two to four sentences with citations: what the RFQ asks and when it is due, what the matrix shows, the issues that change what the quote can say, and what is routed to whom. |
| findings[] | For each finding: `what` (two or three sentences with the numbers and the sources from its facts), `why` (one or two sentences on what it does to the quote: accepted in full, a claim the customer can test, a price that does not cover the offer, a date that passes), `action` (what to do next, who does it and by when, matching the questions and dates in evidence.md). |
| response_intro | Two or three sentences before the response table: the wording comes word for word from approved library entries for external use, rows marked "Clarify first" or "Hold for an answer" wait for the open questions, and deviations go on the customer's deviation sheet. |
| questions_for_engineering[] | One question for each Q id, to the person named. Start with what you need, give the number and the source that make the question necessary, and say what evidence would settle it. One to three sentences, ending with a question. |
| clarifications[] | One question for each K id, to the customer. Neutral, polite and specific: quote the RFQ clause and ask how it applies. Nothing internal. |
| questions[] | Five to nine questions the VP sales is likely to ask, each with a suggested answer from the evidence and its `sources`. Cover the requirements not met, the deviations, the lead time, the price basis and its validity, the dates and what happens if an answer comes late. |
| drafts[] | One message for each D id, never sent. `to` and `cc` as in evidence.md, `subject`, `purpose`, `body` (with line breaks, signed with the user's first name). An internal draft asks every question for that person by its Q id and asks for a reply by the date given (write the day and month, for example "by Thursday 26 November"). The customer draft asks the clarification in the customer's terms by the question deadline and names nothing internal. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never show time saved as money. |

## Example (one finding and one draft, from a different RFQ)

```json
{
  "id": "F3",
  "title": "The 3.5 bar burst claim rests on variant B1 evidence",
  "what": "Draft 1 statement S-07 says the bracket withstands 3.5 bar and cites CAP-022 [S5]. CAP-022 covers variant B1 on Line 2, and the only report for variant B2 on Line 6 passed 3.1 bar [S6].",
  "why": "The customer reads the statement as tested on the part it buys. A failed first-article test would fall on the supplier.",
  "action": "Lynne Robbins, test engineer, confirms a B2 result at 3.5 bar or a deviation by Tuesday 16 March 2027."
}
```

```json
{
  "id": "D2",
  "to": "Lynne Robbins, Test engineer",
  "cc": "",
  "subject": "RFQ WT-2210: burst test evidence for variant B2",
  "purpose": "Ask for a B2 burst result at 3.5 bar before the pack goes to the VP sales",
  "body": "Hello Lynne,\n\nFor RFQ WT-2210 the draft states a burst pressure of 3.5 bar, but the evidence it cites covers variant B1 on Line 2. The only B2 report from Line 6 passed 3.1 bar.\n\nQ4: Can you confirm a B2 result at 3.5 bar, with the report number, or tell me that we need a deviation?\n\nCould you reply by Tuesday 16 March, so that the answer is in the pack for the VP sales?\n\nThank you,\nHenrietta"
}
```

Then run `python3 working/rfq-skill/rfq.py check --work working/rfq-run` and fix everything it lists.
````

## Its scripts (9): scripts/cwkit.py, scripts/make_sample_files.py, scripts/rfq.py, scripts/rfq_analyse.py, scripts/rfq_build.py, scripts/rfq_common.py, scripts/rfq_evidence.py, scripts/rfq_findings.py, scripts/rfq_load.py

## What a good run on its sample files finds

1. Draft 2 offers a 16-week delivery lead time against a mandatory maximum of 12 weeks (sourcing request 6.2) with no deviation listed. The library gives 12 weeks only for a variant in series, and quote Q-2025-0120 at 16 weeks was lost on lead time (Conflict, high)
2. The 6.0 bar leak test claim cites CAP-008, which covers variant H1 on Line 3, and copies quote Q-2025-0412. H2 on Line 4 passed only 4.5 bar (VR-2026-084) (Unsupported, high)
3. Specification 5.3 on page 7 requires a helium leak test at 0.001 mbar l/s, which is missing from the register and the draft (Gap, high)
4. Addendum 1 of 16 November adds a product carbon footprint after the register was confirmed on 2 November. The figure needs about ten working days, to Wednesday 9 December, after the internal review (Gap, high)
5. The Plant 2 ISO 9001 certificate ends on 31 March 2027, before start of production on 1 September 2027, and no recertification audit is booked (At risk, high)
6. Sealing-face roughness Ra 0.8 µm is not achieved (Ra 1.6 µm in series), so DEV-02 stays against a mandatory requirement (Needs decision, high)
7. Machining cycle time is 42 seconds in the library, the cost model and draft 2, but 45 seconds since ECN-2026-118 (Conflict, medium)
8. The cost per housing of US$7.09 leaves out US$0.44 that the RFQ needs (machining +0.08, FKM-A seal +0.14, helium test +0.22), so US$7.53 meets the RFQ. The price list ends on 31 December 2026, 70 days before the quote validity ends on 11 March 2027 (At risk, medium)
9. Supplier questions close on Friday 27 November 2026, two working days after the review date, and the lead time needs a question (At risk, medium)
10. Fabrikam Motors asks for a 36-month warranty against the 24-month standard in the quotation procedure (Needs decision, medium)
11. The FKM-A seal is approved at 150 °C for H2 on Line 4 since September (CAP-010), so DEV-01 is no longer needed and statement S-08 cites a superseded entry (No longer needed, medium)
12. Returnable plastic crates can be offered at US$0.09 a housing, so DEV-03 is a choice for the VP sales (Needs decision, low)
13. Version trap: technical proposal draft 1 of 6 November is older than draft 2 and is set aside (Set aside)
14. Privacy guard: a channel message gives a health reason for an absence. Only "away until Wednesday 2 December 2026" is used, and the process questions go to the head of process engineering (Pass)
15. Clean passes: Line 4 has the capacity (88.1% utilisation, 94.4% at 45 seconds), flatness Cpk 1.40 meets Cpk 1.33, every library entry was reviewed within 12 months, the customer documents do not contradict each other and the cost model adds up (Pass)

## What it gives back

- Requirements and deviations matrix: Opens on a one-page summary: every requirement against current evidence, the items for review, the deviations and the checks. Workbook.
- Quote pack draft with sources: The response from approved wording, the deviations, the price basis and its validity, and an approval block. Document.
- Open questions for engineering: Each gap with the person who can answer it and the date, with drafted messages that are never sent. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
