# Packaged skill: boq-intake-read-build

Scenario page: "Help me get bills of quantities ready for pricing" (Engineering, construction and real estate; Quantity surveyor).

## SKILL.md

````markdown
---
name: boq-intake-read-build
description: |
  Gets a client's bill of quantities ready for pricing for a quantity surveyor. Reads every revision of the bill, its
  addenda and the drawings and sets aside what is superseded, traces each addendum change, client answer and review
  comment to the bill item it affects, checks the arithmetic, the specification, the drawings and the pricing policy,
  and builds the structured bill with a separate pricing overlay from approved past tenders. Delivers an Excel workbook
  that opens on a visual summary with the structured bill, the defects list and the rate overlay, a Word report with
  the defects and the client queries (drafted, never sent), and a one-page web summary. Use when asked to
  "help me get bills of quantities ready for pricing", "prepare this BoQ for pricing review", "check this bill of
  quantities against the addenda and drawings", "list the arithmetic and source defects in this bill", "draft the
  tender queries for this bill" or "build a pricing overlay from our approved rates". Do NOT use for setting margin,
  risk allowances or the tender price, submitting a tender or sending queries to a client, taking off quantities from
  drawings, or checking an engineering change or P&IDs.
metadata:
  category: engineering
  icon: Ruler
  version: "1.0.0"
---

# Bills of quantities intake and pricing readiness

## Overview

This skill helps a quantity surveyor get a client's bill of quantities ready for pricing before the pricing freeze.
Cowork reads every revision, traces each comment, checks the standards and reports the findings, each with the file
and the row, page or clause behind it. The user stays in charge: they choose the information, the estimators set the
rates that are missing, and the commercial manager decides the open items and approves release of the priced bill.
Scripts in `scripts/` do every comparison, check and calculation and build every file, so no quantity, rate or total
is typed by hand. The client's bill is never changed: rates sit in a separate overlay. This may be the user's first
time with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep
messages short.

## When to use

- A client has issued a bill of quantities, or a new revision or addendum, and it has to be made ready for pricing.
- The tender query deadline or the pricing freeze is close and the commercial manager wants the defects and the
  questions for the client.
- An estimator wants the rate evidence for each item, with the source tender, the date and any index step.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Setting margin, risk allowances, preliminaries strategy or the tender price. Those are commercial decisions.
- Submitting a tender, or sending queries to a client. Cowork drafts them and the user sends them.
- Taking off quantities from drawings or re-measuring the work.
- Checking an engineering change, a design review or P&IDs.

## Quick start

```
User: "Help me get bills of quantities ready for pricing"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/boq-inputs/
3. Reads every revision     boq.py load, then boq.py analyse
4. Traces each comment      read the comment trace
5. Checks the standards     read evidence.md, write narrative.json, boq.py check
6. Reports findings         boq.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/boq-intake-read-build; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/boq-intake-read-build 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name boq-intake-read-build 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/boq-skill/`. The references are in `$D/references/`.
2. Check that `boq.py`, `boq_load.py`, `boq_pdf.py`, `boq_analyse.py`, `boq_check.py`, `boq_build.py`,
   `boq_common.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page:
   "Reads every revision", "Traces each comment", "Checks the standards", "Reports findings". Move each to in
   progress and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock to "I will use the files you
   attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion, with the header "Information" and the question
   "Which information should I use?":
   - "Use the sample files": made-up data for Contoso Construction, a distribution centre tender in autumn 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the latest bill revision and its addenda, the specification, the
     drawings, the tender query log and your rate library, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/boq-inputs/

- Sample files: run `python3 working/boq-skill/boq.py sample --out working/boq-inputs`. Tell the user these are 13
  made-up sources that stand in for what a quantity surveyor reads when a tender bill arrives (the bill as Excel and
  PDF, the superseded revision, the addendum letters, the tender query log and a re-issued drawing from the tender
  portal, the specification, the estimating rate library, the bid review log, Outlook and Teams), plus a guide that
  answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/boq-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose. The three files on the scenario page (the bill, the specification extract and the rate library) are
  enough for a first check: the checks that need a PDF bill, an earlier revision, the query log, the review log or
  drawings show as Not checked with the reason.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads every revision (task "Reads every revision")

1. Run `python3 working/boq-skill/boq.py load --in working/boq-inputs --work working/boq-run`.
2. Tell the user in three to five short lines what you found: the project, the client and the revision to price,
   which file plays which part, the query deadline and the pricing freeze, anything set aside and why (a superseded
   revision, a guide file), and which checks cannot run because a source is missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Several tenders or two bills claiming to be the latest: ask which, then re-run load with `--revision <letter>`.
   - No pricing freeze in the files: ask for it, then re-run load with `--freeze YYYY-MM-DD` (and
     `--queries-close YYYY-MM-DD` if the query deadline is also missing).
   - Who approves release, only if no file names it: ask, then re-run load with `--decider "<role>"`.
   - No contractor name in the files: ask, then re-run load with `--company "<name>"`.
   Load dates the check today, or the date of the newest source when today is outside the tender window, and says
   so. Use `--as-of YYYY-MM-DD` only if the user asks for another date. If load ends with exit code 2 (no bill
   found), stop, say what is needed and wait for the user.
4. Run `python3 working/boq-skill/boq.py analyse --work working/boq-run`.
5. Tell the user in one or two lines what the revision check found, for example: "Revision C is the bill to price
   and its PDF matches the Excel copy on all 43 rows. Revision B was set aside, and items 7.1 and 7.2 changed between
   them without an addendum."

## Step 4: Traces each comment (task "Traces each comment")

The analysis traced every addendum change, every answer in the tender query log and every review comment to the
items they affect, and checked that each shows in the bill. A review comment counts as closed only when its fix shows
in the bill, never because a log says so. Read the comment trace in `working/boq-run/evidence.md` and tell the user in
one or two lines, for example: "26 comments traced, 6 with a problem. Item 6.2 still shows 22 dock shelters, and
review comment RC-05 was closed without the fix."

## Step 5: Checks the standards (task "Checks the standards")

1. Read `working/boq-run/evidence.md` in full: the bill and the people, the key dates, every finding with its facts
   and locations, the facts for each question to the client, the comment trace, the checks and the messages.
2. Write `working/boq-run/narrative.json` from `narrative_template.json`, following `references/writing-guide.md`.
   In short:
   - Every number, item, clause, drawing, revision, date and amount comes from evidence.md, never from mental
     arithmetic.
   - Every finding cites its sources (S1, S2 and so on) and names the item, page, clause, drawing or comment behind
     it. Keep the scripts' titles, statuses and owners.
   - Write each question for the client as it would be sent: one clear question that names the item and quotes only
     the client's own documents. Never put Contoso rates, rate references, tender numbers, the overlay or the review
     log in a question or in the client draft.
   - Write three to seven questions the commercial manager is likely to ask, with answers and sources.
   - Draft the messages as drafts only. Use a personal message only for who is away and when, never the reason.
3. Run `python3 working/boq-skill/boq.py check --work working/boq-run` and fix everything it lists.
   `references/boq-check-rules.md` explains each check, the evidence classes and the statuses if the user asks.

## Step 6: Reports findings and saves (task "Reports findings")

1. Run:
   `python3 working/boq-skill/boq.py build --work working/boq-run --out working/boq-out --preparer "<user name and role>" --reviewer "<commercial manager's name, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user: their name and job title from their profile, else "Quantity surveyor", for
   example "Daisy Phillips, Quantity surveyor". The reviewer is the commercial manager named in the files or the
   user's answer, else leave it empty.
2. Publish the three files in working/boq-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/boq-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: whether the bill is ready to price, the defects that change the
   price, the questions for the client and their deadline, the decision for the commercial manager, which file to
   open first (the workbook opens on its Summary sheet) and that the web page is the one to share with a manager.
   Offer one next step: going through the client queries together, putting the drafts into Outlook drafts (as
   drafts only, never sent, and only when the user worked on their own files), or running the check again when the
   client answers or issues another addendum.

## Output

- **Structured bill and defects workbook (Excel).** Opens on a Summary sheet: key figures, the story, the bill value
  by page and readiness in one chart, the defects for review with status colours, the checks and how to read the
  workbook. Then Defects list (every arithmetic and source defect with its effect on the price and the action),
  Findings, Structured bill (the client's layout unchanged, with each item's readiness, Excel row and PDF page),
  Pricing overlay (rate, evidence, source tender, index step and a live amount), Page totals, Revisions, Comment
  trace, Rate evidence, Client queries, Key dates, Drawings, Checks, Questions and open items, Drafts (not sent) and
  Sources.
- **Defects and client queries (Word).** Key figures, the result in brief, the findings at a glance, the revisions
  read, the comment trace, the arithmetic, the specification and the drawings, the rate evidence, the questions for
  the client, the key dates, the findings in detail, questions to expect, open items, drafts, how the check was
  done, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the user
  can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change the bill, the specification, a drawing, the rate library, a log or any source file, and
  never close or reopen a comment or answer a query in a system.
- Never send, post, submit or upload queries or messages. They are drafts until the user sends them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never price from a superseded revision, and say which file was set aside. Never alter the client's descriptions,
  quantities or units: rates live in the overlay.
- Never use a rate from a past tender that is not approved for reuse, and never use an old rate without its index
  step. Never set margin, risk or the tender price.
- Never invent a quantity, a rate, a date or a reason. Mark what is not supported and name who can confirm it.
- Keep Contoso rates, rate references, internal tender numbers and the bid team's comments out of anything meant for
  the client. Keep personal details out of the pack: a reason for an absence is never repeated.
- The pack is a draft. The commercial manager approves release of the priced bill. Say so.

## Example

**Request:** "Help me get bills of quantities ready for pricing" with the sample files.

**Result** (check values for the sample, never copy them into a pack): revision C of the Riverside Distribution
Centre bill is not ready to price as issued. 14 files read, 12 used, revision B and the guide set aside, and the PDF
matches the Excel copy on all 43 rows. 32 of 43 items are ready, 6 need the client or a decision and 5 need an estimator
rate. Page 5 prints US$1,442,225 but its items add to US$1,452,125, because the page total missed the two dock doors
of Addendum 2, so the summary is US$9,900 short. Item 6.2 still shows 22 dock shelters where Addendum 2 requires 24,
and review comment RC-05 was closed without the fix. Item 4.1 is 640 t where drawing S-201 revision D of Wednesday
18 November 2026 schedules 668 t, worth US$96,600 at the client's estimate. Item 3.5 still describes C32/40 where
Addendum 1 amended clause 3.5 to C35/45. Items 7.1 and 7.2 changed by 500 m2 each way with no addendum. Item 6.4,
US$598,000 with no specification, needs the commercial manager's decision. Item 5.5 has no approved rate because
RL-044 comes from CT-2308. The overlay prices 34 items for US$8,592,578 plus US$500,000 of fixed sums. 26 comments
traced, 6 with a problem, 20 checks with 10 failed, 13 defects, and 6 queries to send before Friday 27 November 2026.
````

## references/boq-check-rules.md

````markdown
# The rules behind the bill of quantities check

Read this when the user asks why an item has its status, how a check works or what a word means. The scripts apply
these rules. Cowork explains them and never changes a status by hand.

## Reads every revision

- The bill to price is the latest revision, by issue date and then by revision letter. `--revision` overrides it.
- The Excel copy and the PDF of the same revision are paired. Rows are matched by item number on description, unit,
  quantity and amount. Where they differ and the tender says the PDF prevails, the PDF is right and the client is
  asked to correct the Excel copy. Every row keeps its Excel row and its PDF page.
- Earlier revisions are set aside for pricing. They are compared item by item with the latest revision, and every
  change must be explained by an addendum. Changes that cancel each other out (one item up, another down by the same
  amount) are flagged because a check of totals would miss them.

## Traces each comment

| Result | Meaning |
|---|---|
| Traced | The change or answer shows in the bill. |
| Traced with a problem | It shows in part, for example the quantity changed but the page total did not. |
| Not traced | The bill still shows the old value. |
| No change needed | The client answered that the bill stays as it is, and it does. |
| Open | The client said a further answer would follow. |
| Closed with the fix | A review comment closed, and its fix shows in the bill. |
| Closed without the fix | A review comment closed, but the bill does not show the fix. A response in a log is never evidence. |
| Open, no query raised | A review comment asks for a tender query, and none is in the query log. |

Addendum changes come from the addendum letters when they are supplied, else from the bill's addenda sheet.

## Checks the standards

- Arithmetic: each amount is quantity times rate, rounded to the cent. Each page total is the sum of its items.
  Collections carry page totals and the summary carries the collections. A page total that is short by exactly an
  addendum change times its rate is traced to that change.
- Specification: concrete grades, thicknesses in millimetres, fire ratings in minutes and sizes in the description
  must agree with the item's clause. Units must match how the clause measures the item. A clause covers a neighbouring
  item when they share at least two distinctive words. A measured item worth 2% or more of the bill needs a clause.
  Preliminaries and fixed sums are outside this rule.
- Drawings: a drawing in the folder at a later revision than the bill's register, dated after the bill, makes the
  items that refer to it suspect. Schedule lines on the drawing are matched to items by unit and words, and the
  quantities compared.
- Pricing policy: a rate is used only when its source tender is approved for reuse. The most recent rate wins. A rate
  priced more than the evidence window (24 months by default) before the bill revision is indexed to the policy
  quarter as its own step: library rate times current index divided by the index of its pricing quarter, rounded to
  the cent. Fixed client sums are entered as issued and never repriced.

| Evidence | Meaning |
|---|---|
| Direct | Same description and unit, from an approved tender, within the window. |
| Indexed | A Direct rate older than the window, brought to current prices with the cost index. |
| Comparable | A similar item, for example another pipe diameter. An estimator must set the rate. |
| None | No usable rate, or the only rate comes from a tender not approved for reuse. |
| Fixed | A provisional sum, prime cost sum or contingency, entered as issued. |

Evidence rates more than 15% away from the client's estimate rate are flagged for a second look.

## Reports findings

| Item status | Meaning |
|---|---|
| Ready | Nothing to ask and a usable rate, or a fixed sum. |
| Query | The client must answer before the item can be priced as issued. |
| Needs decision | No answer can be expected in time, so the commercial manager decides how to carry it. |
| Needs rate | Nothing to ask the client, but an estimator must set the rate. |

Defects are ordered by what blocks pricing: questions for the client first, then decisions, then rates, each by the
value at stake. Effects are the change to the bill total if the defect is corrected, at the client's estimate rates
and at the evidence rates. Questions for the client are drafts. They quote only the client's documents and are never
sent by Cowork.
````

## references/finding-sources.md

````markdown
# Finding the information for a bill of quantities check

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move or send anything.

## What a contractor uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The issued bill of quantities, latest revision, Excel copy or PDF | "BoQ", "bill of quantities", "BQ", "Rev C", "priced bill template" | Tender folder in SharePoint or Teams Files, downloaded from the client's tender portal | Required |
| 2 | The same revision as the PDF tender document | "BoQ Rev C.pdf", "tender bill" | Tender folder | Strongly advised, gives a PDF page for every row and shows where the Excel copy differs |
| 3 | Earlier bill revisions | "Rev A", "Rev B", "superseded" | Tender folder, "superseded" subfolder | Advised, only to compare revisions |
| 4 | Addendum letters and tender bulletins | "addendum", "tender bulletin", "clarification notice" | Tender folder, or the client's mail | Strongly advised |
| 5 | Specification or preambles, with the measurement rules | "specification", "preambles", "spec extract", "method of measurement" | Tender folder, document management system | Strongly advised |
| 6 | Tender query log with the client's answers | "tender queries", "RFI log", "questions and answers", "clarification log" | Tender portal export in the tender folder | Advised |
| 7 | Drawings and the drawing register or transmittals | Drawing numbers such as "S-201", "drawing register", "transmittal" | Tender folder, drawings subfolder | Advised, the latest revisions only |
| 8 | Rate library, prior tenders, pricing policy and cost index | "rate library", "estimating rates", "pricing policy", "cost index" | Estimating team site | Required for the pricing overlay |
| 9 | Bid review log | "bid review log", "tender review comments", "estimating comments" | Bid site list or tracker | Advised |
| 10 | Mail from the client and from the commercial manager | The revision and addendum notices, instructions on the freeze and the queries | Outlook | Advised |
| 11 | Bid team channel | Messages about the tender: drawings re-issued, quotes expected, who covers what | Teams | Optional, used as context |

## How to search

1. Fix the tender first: the project name, the client's tender reference and the internal tender number. Use them in
   every search.
2. Files: use the Microsoft 365 search tool with the project and tender reference, for example "Riverside bill of
   quantities", "FL-DC-2026-07 addendum", "Riverside specification", "Riverside tender queries", "S-201", "rate
   library", "pricing policy". Prefer the tender folder and the newest revision of each document. Keep earlier
   revisions only to compare, and say so.
3. Mail: find the client's notices of revisions and addenda, and the commercial manager's instructions, from the
   tender issue date to today. Read each message in full.
4. Teams: read the bid team's channel for the same window. Keep only messages about this tender.
5. Download each file into working/boq-inputs/ with the file tool. Keep the original file names. Save each message
   as an .eml file or copy its text into a Word file with the sender, the date and the subject.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm with one AskUserQuestion call. Add what they name and drop what they exclude.

## What not to use

- A revision other than the latest for pricing. Earlier revisions are kept only to compare.
- Draft or unapproved rate files, and any past tender that is not marked approved for reuse.
- Other tenderers' identities or prices, if the client's portal shows them by mistake.
- Personal folders and files the user did not confirm.

If the bill itself cannot be found, stop and ask the user for it. Everything else can be missing: the check says what
it could not do and why.
````

## references/writing-guide.md

````markdown
# Writing narrative.json

Start from `working/boq-run/narrative_template.json` and save the result as `working/boq-run/narrative.json`. Read
`working/boq-run/evidence.md` in full first. It holds the bill and the people, the key dates, every finding with its
facts and locations, the facts for each question to the client, the comment trace, the checks and the messages.

## Rules for every text

- Take every number, item, clause, drawing, revision, date and amount from evidence.md. Never do arithmetic in your
  head. If you need a new figure, compute it with Python from analysis.json, or leave it out.
- Formal British English, short plain sentences, full stops rather than semicolons, no contractions, no Markdown.
  Dates as "Friday 27 November 2026". Money as the evidence writes it ("US$9,900", "US$96,600").
- Cite sources as [S1] or [S2, S7] after the facts in the summary, findings and answers. Never put source tags in
  the headline, a draft or a question for the client.
- Say what is known and mark what is not. "The client must confirm" is fine. Never guess a reason for a client error.
- Never write that anything was sent, approved or released, and never use the word "promise". Write "said that a
  finishes schedule would follow" or "committed to".
- Personal details stay out. A message that gives a reason for someone's absence is used only for who is away and
  when, never the reason.

## Fields

| Field | What to write |
|---|---|
| headline | One sentence, at most 300 characters: whether the bill is ready to price, the items ready, the questions for the client and their deadline, and the defect that matters most. |
| summary | Two to four sentences that tell the story: what Cowork read, what the trace and the sums found, what the rate evidence covers, and what must happen before the pricing freeze. Cite sources. |
| findings[] | Keep id, title and status. what: the facts with numbers and [S#] citations, two to four sentences. why: what it does to the price, the tender or the deadline, one or two sentences. action: what happens next and who does it, one or two sentences. |
| queries[] | question: the tender query as it would go to the client, one to three sentences. Name the item and quote the client's own documents (the bill page or item, the addendum, the clause, the drawing and its revision, the earlier answer). Ask one clear thing, for example "Please confirm that..." or "Please reissue...". why: one sentence on why it matters to us. It stays in the workbook and is never sent. |
| drafts[] | Keep id, to and subject. body: a short message with line breaks (greeting, two to five short paragraphs, sign-off with the user's first name). The client draft lists the questions numbered 1, 2, 3 in the same words as queries[]. The decider draft gives the result, the decisions needed and the deadline, and says nothing goes to the client before they have seen it. The team draft lists the rates needed and who holds each item. |
| questions[] | Three to seven questions the commercial manager is likely to ask, each with an answer from the evidence and its sources. Cover: is the bill ready, what changes the price, what the client must answer and by when, what is not priced yet, and what needs their decision. |
| manager_note | Four or five sentences in the user's voice for their own manager: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never put a money value on time saved. |

## Confidentiality for the client texts

The client draft and every queries[].question go outside the company. They quote only the client's own documents:
the bill and its page totals, the addenda, the specification, the drawings and the tender query log. They never carry
Contoso rates, rate references such as RL-044, Contoso tender numbers such as CT-2308, the pricing overlay, effects at
evidence rates, the rate library or the bid team's review comments. The check step rejects them.

## Example (one finding and one question, from a different tender)

```json
{"id": "F2", "title": "Item 4.3, rooflights, stays at 40 where Addendum 1 requires 44", "status": "Fail",
 "what": "Item 4.3 shows 40 nr in revision D, but Addendum 1 of Monday 2 March 2026 raised it to 44 [S1, S5]. Review comment RC-04 was closed as done although the bill did not change [S9].",
 "why": "The 4 missing rooflights are worth US$3,120 at the client's estimate, and pricing 40 would leave them out of the tender.",
 "action": "Ask the client to confirm 44 and correct item 4.3, and reopen RC-04 until the bill is corrected. Daisy Phillips raises the query."}
```

```json
{"id": "Q2", "items": ["4.3"],
 "question": "Item 4.3 of revision D shows 40 rooflights, but Addendum 1 of 2 March 2026 changes the quantity to 44. Please confirm 44 and reissue the bill page.",
 "why": "Without it we price 4 rooflights fewer than the addendum requires."}
```
````

## Its scripts (9): scripts/boq.py, scripts/boq_analyse.py, scripts/boq_build.py, scripts/boq_check.py, scripts/boq_common.py, scripts/boq_load.py, scripts/boq_pdf.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Page 5 prints US$1,442,225 but items 5.1 to 5.6 add to US$1,452,125. The US$9,900 gap is exactly the 2 dock doors Addendum 2 added to item 5.6 at US$4,950. Collection C and the summary (US$9,782,839 rather than US$9,792,739) carry it, in the Excel copy and in the PDF (Fail)
2. Item 6.2 stays at 22 dock shelters although Addendum 2, the answer to TQ-04 and clause 5.6 require 24 (US$2,700 at the client's estimate). Review comment RC-05 was closed as "Revision C has 24 dock positions" without the fix (Fail)
3. Item 4.1 is 640 t of portal frames, measured from drawing S-201 revision C. S-201 revision D of Wednesday 18 November 2026, issued after the bill, schedules 668 t: 28 t more, US$96,600 at the client's estimate. Items 4.2 to 4.4 agree with the new schedule (Conflict)
4. Item 3.5 still describes the floor slab as C32/40, while Addendum 1 amended clause 3.5 to C35/45 with 30 kg per m3 steel fibres. Review comment RC-01 asked for a tender query on Thursday 29 October 2026 and none was raised (Conflict)
5. Items 7.1 (9,100 to 9,600 m2) and 7.2 (3,900 to 3,400 m2) changed between revisions B and C with no addendum behind them. The 500 m2 cancels out in area, so a check of totals misses it (US$22,750 at the client's estimate) (Unsupported)
6. Item 6.4, the office block fit-out worth US$598,000 (6.1% of the bill), has no specification. The finishes schedule the client said would follow TQ-05 has not arrived, and the commercial manager decides how to carry it (Needs decision)
7. Item 5.5 has no approved rate: the only library rate, RL-044, comes from tender CT-2308, which is not approved for reuse. The supplier price is due on Tuesday 1 December 2026, two days before the freeze (Gap)
8. Four items need an estimator rate before the freeze: item 2.5 has only a 225 mm pipe rate for a 300 mm pipe, and items 1.5, 6.3 and 7.4 have none (US$277,840 at the client's estimate) (Gap)
9. Tender queries close on Friday 27 November 2026, two days after the check, and 6 queries are drafted and not sent. The pricing freeze is Thursday 3 December 2026 (At risk)
10. Revision B is in the folder but superseded by revision C. It is set aside for pricing and used only to compare the revisions (Pass (set aside))
11. The client's message says revision C incorporates both addenda in full, but three addendum changes are missing or only partly applied (Fail (check))
12. A Teams message gives a health reason for an absence. The pack keeps only who is away and when. The client queries carry no Contoso rates, rate references or internal tender numbers, and the check step rejects them (Pass (privacy and confidentiality checks))
13. Clean passes: the PDF tender document and the Excel copy agree on all 43 rows, all 43 extensions are right to the cent, the other addendum changes are in the bill, units match the specification, four answers in the query log agree with the bill, three rates older than 24 months carry an index step to 2026-Q3, the US$500,000 of fixed sums are carried as issued and no evidence rate is more than 15% from the client's estimate (Pass)

## What it gives back

- Structured BoQ ready for pricing: The client's layout unchanged, each item with its readiness, Excel row and PDF page, and a separate rate overlay from approved past tenders. Workbook.
- Arithmetic and source defects list: Every defect with its source, its effect on the price and the action, at the front of the workbook and in the document. Workbook and document.
- Queries for the client (unsent): Questions that quote only the client's own documents, for the commercial manager to see first. Document.
- Email: A draft note to the commercial manager with the result and the decisions needed, never sent. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
