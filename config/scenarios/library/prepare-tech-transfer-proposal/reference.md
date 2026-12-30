# Packaged skill: prepare-tech-transfer-proposal

Scenario page: "Help me put together a technology-transfer proposal pack" (Healthcare and life sciences; CDMO business development scientist).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for the technology-transfer proposal pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a contract manufacturer uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The client's request letter with revisions, notices, clarification answers, key dates and the requirements index | "RFQ", "RFP", "request for quotation", the client's request reference, "revision B" | Client e-procurement portal, saved to the bid folder in SharePoint | Strongly advised |
| 2 | The requirements export (Annex A) and the molecule data sheet (Annex B), latest revision | "requirements export", "Annex A", "molecule data", the molecule code | Bid folder | Required. Stop without it |
| 3 | Process steps and yields | "process fit model", "platform process", "MSAT" | MSAT team site | Required for the quantity check |
| 4 | Suite capacity plan | "capacity plan", "slot plan", "suite schedule" | ERP capacity planning export | Required for the schedule check |
| 5 | Evidence register | "evidence register", "quality documents", "certificates" | Quality document management system export | Required to cite evidence |
| 6 | Pricing rules and approvers | "pricing rules", "commercial policy", "approval matrix" | Commercial finance site | Required for the terms check |
| 7 | Approved proposal content | "content library", "approved wording", "boilerplate" | Proposal content management system | Advised |
| 8 | Earlier proposals with lessons learned | "proposal", a project code and a year | Proposal library | Advised |
| 9 | CRM opportunity export: bids, slot holds, confidentiality agreements, bid team, client contacts | "CRM export", "opportunities", the bid reference | CRM | Optional |
| 10 | Proposal procedure | "proposal procedure", "bid procedure" | Policy library | Optional |
| 11 | Supplier notices, specialist replies | Lead time, certificate, methods, stability, payment terms, the bid reference | Outlook | Optional |
| 12 | Bid team channel | The bid reference or the client's name | Teams | Optional |

## How to search

1. Fix the subject first: the client, the request reference, the revision and the bid reference. Ask the user if
   they are not clear.
2. Files: use the Microsoft 365 search tool with the request reference, the molecule code and the names above, for
   example "TR-RFQ-2026-04", "TR-204 requirements export", "capacity plan 2027", "evidence register",
   "pricing rules 2027", "approved proposal content". Take the newest revision and say if only an older one exists.
3. Mail: find the request, every revision and clarification, supplier notices and the specialists' replies (search
   words: the request reference, the bid reference, the molecule code) since the request arrived. Read each in full.
4. Teams: read the bid channel for the same window. Keep only messages about this bid.
5. Download each file into working/ttp-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file, or write one text file for mail and one for Teams messages in
working/ttp-inputs/.

bid-mail.txt, one block per message:

```
From: Joni Sherman <joni.sherman@contoso.com>
Sent: Tuesday 17 November 2026 10:20
To: Cecil Folk
Subject: RE: TR-204 proposal: GMP certificate and quality agreement
<the message body, as written>
```

bid-channel.txt, one line per message:

```
[Mon 16 Nov 2026 14:30] Isaiah Langer (Capacity planner): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the pack quotes it.

## If something is missing

| Missing | What to do |
|---|---|
| Requirements export | Stop. Ask for it. |
| Request letter | Carry on. Ask the user for the clarification deadline and the proposal due date, and say that the notices and the index could not be checked. |
| Process steps, capacity plan, evidence register or pricing rules | Carry on. The matching check cannot run and its requirements stay To confirm with their owner. |
| Approved content | Carry on with the prior proposal's approved wording, or write the draft as an outline for the owners to fill. |
| CRM, procedure, mail, Teams | Carry on. Say which checks were not possible, for example the confidentiality agreement or the slot holds. |
````

## references/proposal-rules.md

````markdown
# Rules the scripts apply

The house procedure in the files wins when it says something different. Without one, these defaults apply and the
pack says so.

## Revisions

- The latest revision of the request and the export is used. Earlier revisions are set aside and used only to
  recover the text of a requirement that the latest export dropped without a notice.
- Each revision notice must show in the export. A requirement counted in the request's index but missing from the
  export is kept in scope from the latest text available and becomes a question to the client.

## Statuses in the checklist

| Status | Meaning |
|---|---|
| Covered | Our files show we meet the requirement as asked, with a source. |
| Covered with condition | We meet it if a stated condition holds. The condition becomes an assumption in the proposal. |
| At risk | A date, a lead time or a certificate may not hold. |
| Gap | We cannot meet it as asked. |
| Needs approval | The request asks for more than our standard position, so the approver named in the rules decides. |
| Query client | The request is unclear or incomplete, so a question goes to the client before the clarification deadline. |
| To confirm | No rule or content in the files covers it, so the owner of that section confirms the answer. |

Findings may also be Needs decision (a choice for the VP business development), Unsupported (a claim without data),
Set aside (a superseded file) or Pass (a guard that held). Findings are ranked by severity, then by the date the
answer is needed (client questions before internal decisions), then by status.

## Process fit

- Drug substance per batch = working volume (L) x titre (g/L) x overall step yield, divided by 1,000 for kg. The
  overall yield is the product of the step yields and is checked against the yield the model states.
- The titre is the client's mean at the largest scale run, with the range for the low and high cases. No titre gain
  at scale is assumed without data. Only GMP batches count towards the quantity unless the client says otherwise.
- Without a stated working volume the pack uses 90% of the bioreactor volume and says so.

## Schedule

- The fit assessment runs from kick-off for the weeks the request allows. The engineering batch takes the first open
  slot at the required scale after it. GMP batches take the next open slots at that scale.
- A batch is released at the slot end plus the batch release time in business days (Monday to Friday) from the
  quality wording or the request, default ten.
- Where the approved approach needs a signed report before the next stage, the same number of business days is
  allowed between the engineering batch and GMP batch 1. Less than that puts the first GMP date at risk.
- Held slots are never planned. They are shown as options for the VP business development, with the status of the
  bid that holds them from the CRM. Slots below the required scale are not used.
- Client-specified materials are ordered at award. The latest dated lead time wins (a supplier notice beats an older
  table). A material that arrives after the engineering batch starts is At risk, with the latest order date.

## Evidence

- Offer only items the register marks Valid or Released, under their sharing rule: a copy, a summary only, or under a
  confidentiality agreement that the CRM shows as signed and in force with this client.
- A certificate must be valid for every GMP batch it supports, or it is At risk and offered with its current expiry
  date and the renewal plan.

## Content and terms

- Reuse only approved content blocks whose review date has not passed, with the client's details changed. Prior
  proposal sections count only when marked as approved wording and when the library does not hold the same text.
- Commercial terms come from the current pricing rules. Anything beyond the standard position needs the approver
  named there. Prices never appear in the pack.
- Legal terms longer or wider than the approved wording go to the General Counsel.

## Privacy and confidentiality

- Client-facing text never names another client, its molecule, its results or another bid. Internal sheets may name
  other bids by their ID only.
- Personal contact details (telephone numbers) are not copied into the pack.
````

## references/writing-the-proposal.md

````markdown
# Writing narrative.json

Start from working/ttp-run/narrative_template.json and save the result as working/ttp-run/narrative.json. Read
evidence.md in full first. It lists the key dates, the sources, what the revision changed, the process fit, the
schedule, the evidence register with each sharing rule, the approved content blocks (word for word), claims from mail
and Teams, the lessons from earlier proposals, every requirement with its status, the findings, the questions for
the client to word, the decisions to route and the drafts to write.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure, compute it with Python.
  Never do arithmetic in your head. The quickest way is a short Python script that reads analysis.json, holds your
  wording and writes narrative.json.
- Cite sources as [S1] or [S3, S5] after the fact they support. Every summary sentence, proposal paragraph and
  suggested answer cites at least one.
- No prices and no amounts of money anywhere. Prices go in the separate pricing document. Terms such as "net 60
  days" or "20 percent of the slot fee at award" are terms, not prices, and may be stated.
- Draft the proposal only from the usable content blocks in evidence.md, with the client's details changed. List
  the IDs you used in `content_ids`. Never use a draft, retired or overdue block, and never copy terms from an earlier
  proposal.
- Client-facing text (the proposal paragraphs, the client questions and the draft to the client) never names
  another client, another molecule or another bid, never mentions a slot held for another bid and never shows an
  internal content ID.
- Never claim a titre gain at scale or any result the data does not show. Use the measured titre and the quantity
  the script computed. Where three batches fall short, say so and offer the further batch as an option that the VP
  business development decides.
- Quote the GMP certificate with its current expiry date and say that the renewal is under way. Never state a new
  expiry date.
- Where a decision is pending, write the proposal text as an option and say who decides, for example "subject to
  confirmation by Contoso before the proposal is final". Never write that something is agreed, approved or sent.
- Write short, plain sentences in formal British English. No contractions, no semicolons, no Markdown. Dates like
  "Friday 27 November 2026". No adjectives such as "significant" without a number.

## Fields

| Field | Content |
|---|---|
| headline | One sentence: the state of the pack, the biggest gap and the next date. At most 300 characters. |
| summary | Two to four sentences with citations: what was checked, what does not fit (quantity, dates, terms), what is missing from the request and what must be decided by when. |
| request_summary | One or two paragraphs with citations: the request, the revision in force and what it changed, the dates that matter and anything missing from the export. |
| proposal[] | One entry per part (technical, quality, supply, commercial, legal). `paragraphs`: two to four paragraphs written to the client in Contoso's voice, from the usable blocks and the facts, each with citations. `content_ids`: the blocks you used. The build adds the part's table and the open items. |
| findings[] | For each finding keep the title and status. `why`: why it matters to the bid in one or two sentences. `action`: what to do next, who does it and by which date. For Pass and Set aside findings, `why` is enough. |
| client_questions[] | One question per entry, worded for the client: polite, specific, answerable, and with the requirement ID. Use the facts given, and keep internal matters out. |
| questions[] | Five to nine questions the VP business development is likely to ask at the bid review, each with a suggested answer from the evidence and its `sources`. |
| drafts[] | Fill `subject`, `body` and `purpose` for each draft in the template and keep `to`, `cc`, `kind` and `covers`. The client draft lists every client question with its requirement ID, asks for answers and is signed by the user. Each internal draft asks its owner for the decisions or confirmations listed, mentions each requirement in `covers` and asks for a reply before the bid review. Every body has line breaks and is signed with the user's first name. They are drafts and are never sent. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never show time saved as money. |

## Example (one proposal paragraph and one client question, from a different bid)

```json
{
  "id": "supply",
  "paragraphs": [
    "Contoso reserves two 2,000 L slots at award, B-28-02 for the engineering batch from Monday 6 March 2028 and B-28-04 for the GMP batch from Monday 8 May 2028 [S3]. The drug substance is released ten business days after each batch [S5]."
  ],
  "content_ids": ["AC-03"]
}
```

```json
{"ref": "R-07", "topic": "samples", "question": "R-07: could Fabrikam send the reference standard and method samples by Monday 14 February 2028, so that the release methods are transferred before the first GMP batch?"}
```

Then run `python3 working/ttp-skill/ttp.py check --work working/ttp-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/ttp.py, scripts/ttp_analyse.py, scripts/ttp_build.py, scripts/ttp_common.py, scripts/ttp_load.py

## What a good run on its sample files finds

1. Three GMP batches make about 11.1 kg (10.4 to 11.9 kg across the titre range) against the 12.0 kg that notice B-1 sets for R-04. The engineering batch does not count (CL-1). Four batches would give 14.9 kg (Conflict between the request and our process data)
2. R-12 is in the letter's index (28 requirements, 6 Quality) but missing from the revision B export (27, 5 Quality), with no notice. Revision A has it: a 36-month stability study, where approved content covers 24 months (Problem hidden by an aggregate)
3. The supplier's notice sets the resin lead time at 14 weeks while the process sheet still says 8. Ordered at award on 18 December 2026, the resin arrives on 26 March 2027, four days after the engineering batch starts (Conflict between two sources, date at risk)
4. The GMP certificate EV-01 expires on 26 February 2027, before GMP batch 1 on 26 April 2027. The renewal inspection is booked for January (Expiring document)
5. A fourth GMP batch released by 30 July 2027 fits only in slot C-27-04, held for open bid BD-2026-109. B-27-06 is held for a lost bid but ends too late (Needs a human decision)
6. Notice B-3 changes R-20 to net 90 days, beyond the net 60 days the pricing rules allow with the Finance Director's approval (Term beyond policy)
7. Nobody has said whether shipping and its validation are in scope. The prior proposal added it by change order, the content block is a draft and EV-09 is in review (Omission that surfaces after signing)
8. Only one business day separates the engineering batch from GMP batch 1, while the approved approach needs a signed report first (Date at risk)
9. The Teams claim that titre rises at 2,000 L, so three batches make 12 kg, has no data behind it (Unsupported claim)
10. Revision A of the export is superseded and used only to recover the wording of R-12 (Version trap)
11. Only approved, current content is reused: a draft, a retired and an overdue block and the 2025 terms are left out, and another client's details stay out of the proposal (Privacy and confidentiality guard)
12. Evidence is offered only when released and under its sharing rule, with the confidentiality agreement signed on 20 October 2026 (Clean pass)

## What it gives back

- Proposal pack draft with sources: The proposal in the client's section order from approved content, with a source for every statement, no prices, the assumptions and the decisions before the bid review. Document.
- Risk and omission checklist: Opens on a one-page summary with every requirement, its status and owner, the quantity check and the schedule. Workbook.
- Questions for the client (unsent): The clarification questions as an email draft, in the document and the workbook. Nothing is sent. Email.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
