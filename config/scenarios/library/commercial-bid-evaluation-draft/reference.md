# Packaged skill: commercial-bid-evaluation-draft

Scenario page: "Help me evaluate commercial bids" (Energy and utilities; Tender and commercial evaluator).

## SKILL.md

````markdown
---
name: commercial-bid-evaluation-draft
description: |
  Prepares the draft commercial bid evaluation for one tender package for a tender and commercial evaluator. Reads
  every offer letter, price schedule and clarification, maps every offer line to the RFQ with its source row,
  rechecks the totals, applies only the approved currency, delivery, payment and unpriced-line rules, ranks the bids
  as quoted and, for the technically acceptable bids, normalized, lists every exclusion risk with the query that
  could close it and drafts neutral clarification letters that are never sent. Delivers an Excel evaluation table
  that opens on a visual summary, a Word document of the exclusion risks for review and a one-page web summary. Use
  when asked to "help me evaluate commercial bids", "prepare the commercial bid evaluation for this complex package",
  "map these offers to the RFQ scope", "normalize the bids for the commercial bid evaluation", "draft the
  clarification queries for the bidders" or "list the exclusion risks on this package". Do NOT use for judging
  technical acceptability, recommending an award, negotiating or running a best and final offer round, or sending
  anything to bidders.
metadata:
  category: analysis
  icon: TableSimple
  version: "1.0.0"
---

# Commercial bid evaluation

## Overview

This skill helps a tender and commercial evaluator prepare the commercial bid evaluation when bids close on a
package. Cowork reads every bid, builds the evaluation table, flags the gaps and drafts the clarifications. The
evaluator stays in charge: they choose the information, the buyer issues any query, the technical unit owns technical
acceptability and the commercial director decides any exclusion and the award. Scripts in `scripts/` do every
calculation and build every file, so no price, rate or ranking is typed by hand. This may be the user's first time
with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep messages
short.

## When to use

- Bids have closed on a package with multi-line price schedules, and the evaluation is due for the commercial
  director.
- A bidder looks likely to be excluded on a gap that a clarification might close.
- Clarification replies or a revised technical bid evaluation have arrived and the evaluation needs running again.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Judging technical acceptability. The technical unit issues the technical bid evaluation and this skill only reads
  its status.
- Recommending an award, negotiating or running a best and final offer round. Those stay with the evaluator and the
  commercial director.
- Single-line or catalogue buys, where the purchasing system's quote comparison is enough.
- Issuing queries to bidders. The buyer issues approved queries through the e-sourcing platform.

## Quick start

```
User: "Help me evaluate commercial bids"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/cbe-inputs/
3. Reads every bid                 cbe.py load
4. Builds the evaluation table     cbe.py analyse
5. Flags the gaps                  read evidence.md, write the findings into narrative.json
6. Drafts clarifications           write the queries and letters, cbe.py check, cbe.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/commercial-bid-evaluation-draft; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/commercial-bid-evaluation-draft 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name commercial-bid-evaluation-draft 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/cbe-skill/`. The references are in `$D/references/`.
2. Check that `cbe.py`, `cbe_common.py`, `cbe_load.py`, `cbe_analyse.py`, `cbe_findings.py`, `cbe_evidence.py`,
   `cbe_check.py`, `cbe_build.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the evaluation.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   bid", "Builds the evaluation table", "Flags the gaps", "Drafts clarifications". Move each to in progress and
   completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", "with the sample files" or "search my Microsoft 365"), change only the last TextBlock to say so, for
   example "I will use the sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Power, package 5180, bids received in October 2026. Your own
     files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the RFQ and its addenda, the offers and clarifications, the evaluation
     rules, the technical bid evaluation, past evaluations and the related mail and Teams messages, and show you
     what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/cbe-inputs/

- Sample files: run `python3 working/cbe-skill/cbe.py sample --out working/cbe-inputs`. Tell the user these are 11
  made-up sources that stand in for what an evaluator uses when bids close (the e-sourcing export, the evaluation
  plan with the technical evaluation, the procurement procedure, the RFQ addenda and an earlier revision, market
  references, the tender plan, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use
  the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/cbe-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three files on the scenario page (bids and clarifications, terms and evaluation criteria,
  past evaluations and market references) are enough on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every bid (task "Reads every bid")

1. Run `python3 working/cbe-skill/cbe.py load --in working/cbe-inputs --work working/cbe-run`.
2. Tell the user in three to five short lines what you found: the package, the closing date and the bidders, which
   file plays which part, the rules found (rate, delivery basis, loadings, validity, reference band), the technical
   bid evaluation status, and anything set aside and why (a superseded RFQ revision, a draft, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Several packages or a bidder list in doubt: ask which, then re-run load with `--package <number>` and
     `--bidders "A, B, C"`.
   - No exchange rate for the date the rules fix: ask for the Treasury rate, then re-run load with
     `--rate EUR=<US dollars per euro>`.
   - No closing date: ask, then re-run load with `--closing-date YYYY-MM-DD`.
   - No planned award date in the files: ask only if the user knows it, and pass `--award-date YYYY-MM-DD`.
   - The commercial director's name, only if no file names one. It goes in the approval block.
   If load ends with exit code 2, a required source is missing (the price schedules or the evaluation rules): say
   which and stop. Offer an as-quoted comparison with `--as-quoted-only` when the rules are missing. Never normalize
   from memory or from an old evaluation.

## Step 4: Build the evaluation table (task "Builds the evaluation table")

1. Run `python3 working/cbe-skill/cbe.py analyse --work working/cbe-run`.
2. If it ends with exit code 2, show what it printed (for example a missing exchange rate), ask for it and stop.
3. Tell the user in one or two lines how the bids compare, for example: "As quoted, Fabrikam is lowest. Once
   normalized, Litware is lowest at US$1,282,184 and Fabrikam ranks third after freight, late delivery and its
   unpriced line."

## Step 5: Flag the gaps (task "Flags the gaps")

1. Tell the user in one or two lines what the checks found: how many exclusion risks, how many a query can close,
   and the most urgent date.
2. Read `working/cbe-run/evidence.md` in full.
3. Copy `narrative_template.json` to `narrative.json` and write the headline, the summary, each finding's text, why
   it matters and the action, five to nine questions the commercial director is likely to ask, and the manager note,
   following `references/writing-the-evaluation.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every finding cites its sources (S1, S2 and so on) and names the sheet, row, clause or message behind it.
   - Keep the status the analysis gives unless the facts support another from its allowed list.
   - Orderings are arithmetic only. Never write that a bidder is or should be excluded, or should win the award.
   - Say plainly where sources disagree, where a rule is silent and who decides.
   `references/evaluation-rules.md` explains how the scripts apply the rules, if the user asks.

## Step 6: Draft the clarifications and save (task "Drafts clarifications")

1. In `narrative.json`, write the neutral wording of each query and the subject and body of each draft: one letter
   per bidder for the buyer to issue, each query with its id and the reply date from evidence.md, the
   acknowledgement of any offer made after closing, and the short internal notes. A letter uses only that bidder's
   own offer and the RFQ: never another bidder, a reference price, a ranking, an award or an exclusion.
2. Run `python3 working/cbe-skill/cbe.py check --work working/cbe-run` and fix everything it lists, then run it
   again until it passes.
3. Run:
   `python3 working/cbe-skill/cbe.py build --work working/cbe-run --out working/cbe-out --preparer "<user name and role>" --reviewer "<commercial director, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Tender and commercial
   evaluator"). The reviewer is the commercial director named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/cbe-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/cbe-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence (lowest once normalized and how the
   order differs from the order as quoted), the exclusion risks and how many a query can close, the most urgent date,
   which file to open first (the workbook opens on its Summary sheet), and that the web page is the one to share with
   a manager. Offer one next step, such as putting the letters in the user's Outlook drafts (only when they work on
   their own data, and never sent) or running the evaluation again when the replies arrive.

## Output

- **Commercial bid evaluation table (Excel).** Opens on a Summary sheet: key figures, the story, both orderings in
  one chart, the evaluation by bidder with status colours, the checks, how to read the workbook and links to every
  sheet. Then Evaluation, Findings, Exclusion risks, Queries, Bid tab by line, Line map (every offer line with its
  source row), Normalization (every loading with its rule and a live formula), Commercial terms, Clarifications log,
  Key dates, Rules applied, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Exclusion risks for review (Word).** The draft evaluation in the procedure's section order: key figures and the
  result in brief, package and basis, the exclusion risks with the query that could close each, prices as quoted,
  normalization and proposed loadings, the normalized ordering, commercial terms, the reference price check, the
  open queries, findings in detail, questions to expect, open items, the draft letters (not sent), how it was
  prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, both orderings,
  what Cowork did step by step, the items for review, how to read the files, the KPI this can move and a note the
  evaluator can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a query, contact a bidder, post in the e-sourcing platform, or change a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed, and only the confirmed
  package. Never upload data to an outside service.
- Never exclude a bidder, recommend an award or judge technical acceptability. Orderings are arithmetic only. The
  technical unit owns technical acceptability and the commercial director decides any exclusion and the award.
- Never reveal one bidder's identity, price or terms to another. Reference prices are for checking only, never in a
  query, a loading or a letter. Ask the same question of every bidder with the same gap. The check enforces this.
- Use only the RFQ revision in force, an issued technical bid evaluation and the offers as they stood at closing. Set
  aside superseded revisions, drafts and offers made after closing, and say so.
- Apply only the approved rules. Where they are silent, do not load: put the point to the evaluator.
- Never invent a price, rate, date or clause. Write what is missing, draft a query and name who can confirm it.
- The evaluation is a draft until the commercial director approves it. Say so.
- Numbers come from the scripts. Do not copy figures from an earlier evaluation.

## Example

**Request:** "Help me evaluate commercial bids" with the sample files.

**Result** (check values for the sample, never copy them into an evaluation): package 5180, four bids for 22 kV
switchgear and protection for the Riverbend substation, closed on Friday 16 October 2026. As quoted, Fabrikam is
lowest at US$1,195,750, then Litware (US$1,232,180 at the Treasury rate of 1.0850), Proseware (US$1,323,200) and
Northwind Traders (US$1,342,600, although its price schedule adds up to US$1,319,200). Once normalized for the three
technically acceptable bids, Litware is lowest at US$1,282,184, US$62,518 below Northwind Traders (US$1,344,702), and
Fabrikam ranks third at US$1,351,478 after freight and duty (US$80,995), six weeks of late delivery (US$35,733) and
its unpriced line 15, loaded at US$39,000. There are seven exclusion risks and four can be closed by a query:
Litware's 90-day validity ends on Thursday 14 January 2027, four days before the planned award, Fabrikam left line 15
unpriced, and Northwind Traders' letter total and its 30% advance payment need confirming. Proseware is not
technically acceptable. Six draft queries sit in four letters, none sent. RFQ revision 1 and Fabrikam's discount
offered after closing are set aside, and 10 of 14 checks pass.
````

## references/evaluation-rules.md

````markdown
# How the scripts evaluate the bids

The scripts apply only the rules they find in the package evaluation plan and the procurement procedure, or the
values the user gives. They never take a rule from memory or from an earlier evaluation. Where the rules are silent,
nothing is loaded and the point goes to the evaluator.

## Reading the offers

- Each offer line is mapped to its RFQ line with its source row: Priced, Included (in other lines), Excluded by
  bidder, Not priced, Not offered, Alternative offered or Optional. Lines with no RFQ home are listed as extra scope.
- Each line is recomputed as quantity times unit price, and the schedule total is compared with the offer letter
  total. A difference above the procedure's tolerance (US$10 in the sample) is a Conflict. Where the procedure says
  unit prices prevail, the corrected total is used and the bidder is asked to confirm it. Without that rule, both
  figures are shown and the evaluator decides.
- The RFQ revision in force is the one the evaluation plan names. Earlier revisions are set aside, and offer terms
  that match an earlier revision are pointed out.
- Only an issued technical bid evaluation is used. A bidder it finds not acceptable is shown as quoted only and is
  not ranked once normalized.
- An offer made after the closing date (a discount, an earlier delivery) is never used.

## Normalizing

| Step | Rule applied |
|---|---|
| Currency | Converted at the rate the rules fix (the Treasury rate on the closing date in the sample), with the rate, date and source recorded. Other dates are shown only as a check. |
| Delivery term | EXW and FCA offers are brought to the delivered basis by adding freight and duty from the freight table, as a share of the goods value. |
| Late delivery | The loading per full week after the required weeks, as the rule states. The weeks offered are counted. Whether transit to site should count is put to the commercial director with both figures. |
| Payment terms | The loading per step of advance payment above the RFQ terms. |
| Unpriced required line | Loaded at the highest price for that line among the other technically acceptable offers, only where the procedure says so. Otherwise it is not loaded and the break-even price that would change the order is shown. |
| Validity | A validity shorter than required is a query, never a loading. An offer that would lapse before the planned award is At risk. |

Every loading is labelled Proposed. The normalized ordering ranks technically acceptable bids by normalized total,
lowest first. Ties and sensitivity (transit, an unpriced line, an uncorrected letter total) are reported, never
resolved.

## Checking

- A line more than the reference band (15% in the sample) above or below a permitted reference price is flagged.
  References older than the permitted age or of another scope are set aside. Reference prices are for checking only
  and never appear in a query or a loading.
- A normalized total more than the low band (20% in the sample) below the next is flagged as possibly abnormally low.
- Price indices are not applied unless a rule says so.

## Exclusion risks and queries

Each point on which a bidder could be excluded is listed with the RFQ clause, what the offer says, whether a query
can close it, the draft query and who decides. Queries have a priority:

| Priority | Meaning |
|---|---|
| High | An exclusion risk, or a point that blocks normalization. |
| Medium | It changes a loading or tests an outlier. |
| Low | For the record, or to ask every bidder the same question. |

All queries and letters are drafts, status "Draft, not sent". The buyer issues approved queries through the
e-sourcing platform. The commercial director decides any exclusion, any best and final offer round and the award.
````

## references/finding-sources.md

````markdown
# Finding the information for a commercial bid evaluation

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything. Bid prices are confidential to the evaluation team, so read
only the package the user confirmed.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Tender event export: RFQ lines, price schedules, offer letter data, clarifications, bid receipt log | "bids", "price schedules", "bid tab", "tender event", "RFQ-<package>" | e-sourcing platform export in the tender folder (SharePoint or Teams Files) | Required |
| 2 | Package evaluation plan: commercial requirements, evaluation and normalization rules | "evaluation criteria", "evaluation plan", "commercial terms", "CBE rules" | Tender folder | Required |
| 3 | Technical bid evaluation (TBE), issued | "TBE", "technical evaluation", "technical acceptability" | Tender folder, from the technical unit | Strongly advised (else the normalized order is provisional) |
| 4 | Procurement procedure for the commercial bid evaluation | "procedure", "CBE procedure", "PRC-" | Controlled policy library | Strongly advised (arithmetic, unpriced lines, changes after closing) |
| 5 | RFQ revisions and addenda | "RFQ revision", "addendum", "amendment" | Tender folder | Advised (the revision in force) |
| 6 | Past evaluations and permitted reference prices | "past evaluations", "reference prices", "benchmarks" | Procurement team site | Optional (reference check) |
| 7 | Treasury exchange rates | "exchange rates", "FX rates", "treasury rates" | Treasury site | Required when an offer is not in US dollars |
| 8 | Freight and duty table with transit times | "freight and duty", "logistics rates", "landed cost" | Logistics team site | Required when an offer is EXW or FCA |
| 9 | Tender plan: closing, clarification and award dates, team and bidder contacts | "tender plan", "procurement plan", "bidder register" | Procurement planning tracker | Optional (validity against the award date, names in the letters) |
| 10 | Bidder emails after closing, and the commercial director's requests | Package number, RFQ number, "offer", "validity", "discount" | Outlook | Optional |
| 11 | Package team channel | Package number, "evaluation", "TBE" | Teams | Optional |

## How to search

1. Fix the package first: its number, the RFQ number and the closing date. Search with the package number in every
   query, for example "RFQ-5180 price schedule", "package 5180 evaluation criteria", "package 5180 technical bid
   evaluation", "5180 addendum", "commercial bid evaluation procedure", "reference prices switchgear",
   "exchange rates October 2026", "freight and duty table".
2. Prefer the newest issued file of each kind in the package's tender folder. Keep superseded RFQ revisions only to
   show that they were set aside. Ignore personal copies and drafts unless nothing else exists, and then say so.
3. Mail: find messages from the bidders after the closing date and from the commercial director about the package
   (search words: the package number, the RFQ number, offer, validity, discount, delivery). Read each in full.
4. Teams: read the package channel from the closing date to today. Keep only messages about the package.
5. Download each file into working/cbe-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (files, and mail and messages by sender and date) and ask them to
   confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save .eml files as they are. Otherwise write one text file for mail and one for Teams messages in
working/cbe-inputs/.

bidder-emails.txt, one block per message:

```
From: Alex Wilber <alex.wilber@fabrikam.com>
Sent: Tuesday, 3 November 2026 09:47
To: Robin Counts <robin.counts@contoso.com>
Subject: Package 5180: our offer for the Riverbend switchgear
<the message body, as written>
```

package-channel-messages.txt, one line per message:

```
[Wed 4 Nov 2026 11:05] Lee Gu (Project manager): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the findings quote it.

## If something is missing

| Missing | What to do |
|---|---|
| Price schedules | Stop. There is nothing to evaluate. Ask for the tender event export. |
| Evaluation rules | Stop and ask for the evaluation plan. Offer an as-quoted comparison only (`--as-quoted-only`). Never normalize from memory or from an old evaluation. |
| Exchange rate for the closing date | Ask the user for the Treasury rate and pass it with `--rate EUR=<rate>`. |
| Technical bid evaluation | Carry on, rank every bid provisionally and say so on the first page. |
| Procedure | Carry on. Unpriced lines are not loaded (the break-even is shown) and the arithmetic basis goes to the evaluator. |
| Reference prices | Skip the reference check and say so. |
| Tender plan | Carry on. Validity is checked against the RFQ only, and the letters use roles rather than names. |
````

## references/writing-the-evaluation.md

````markdown
# Writing narrative.json for the commercial bid evaluation

Start from `working/cbe-run/narrative_template.json` and save the result as `working/cbe-run/narrative.json`. Read
`evidence.md` in full first. It holds the package facts, both orderings, every loading with its rule, each finding
with its facts and source locators, the exclusion risks, the query points, the slots for the draft letters, the open
items, the key dates and the checks.

## Rules for every field

- Take every number from evidence.md or analysis.json. When you need a new figure (a difference, a share, a sum),
  compute it with a short Python script. Never do arithmetic in your head.
- Cite sources as [S1] or [S1, S7] after the facts they support, in the headline, the summary, each finding's text
  and each answer. Never put a citation in a letter to a bidder.
- Formal British English: full sentences, no contractions, no semicolons, no Markdown, no exclamation marks. Write
  "rather than" instead of "not X, but Y". Money as US$1,282,184. Dates as Monday 18 January 2027.
- The evaluation shows arithmetic orderings only. Write "lowest once normalized", "ranks second once normalized" and
  "exclusion risk". Never write that a bidder is excluded, should be excluded, should win or should be awarded the
  contract. The commercial director decides exclusions and the award, and the technical unit owns technical
  acceptability.
- Never say anything was sent, issued or approved. Everything is a draft until the user and the buyer act on it.
- Name people as evidence.md does (name and role). If no names are given, use the role (the buyer).

## The fields

| Field | What to write |
|---|---|
| headline | One sentence of at most about 300 characters: who is lowest once normalized and by how much, how the order differs from the order as quoted, and what needs a decision or a query before the evaluation is issued. |
| summary | Three sentences, each with citations: the two orderings, the exclusion risks and how many a query can close, and the decision or date that matters most. |
| findings[].title | Keep the template title or tighten it. It states the point. |
| findings[].status | Keep the template status unless the facts support another status from `allowed_status`. |
| findings[].what | Two to four sentences with citations: the facts that prove the finding, with the numbers. The template holds a draft from the facts. Keep its numbers and citations. |
| findings[].why | One or two sentences: what it changes for the evaluation (the ranking, an exclusion risk, a date, a loading). |
| findings[].action | One sentence: who does what, and by when (dates from the open items or the key dates). For Pass and Set aside, say what was done or "No action needed." |
| queries[].question | The neutral wording put to the bidder, one to three sentences. See below. |
| drafts[].subject and body | A letter per bidder for the buyer to issue, and short internal notes. See below. |
| questions | Five to nine questions the commercial director is likely to ask, each with an answer and its sources. Cover the ranking and how much it depends on loadings, each exclusion risk, the delivery basis, the technically unacceptable bid, offers made after closing, and the dates. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never show time saved as money. |

## Status words

| Status | Use it when |
|---|---|
| At risk | A date or validity puts an offer in danger before the award, and a query can still save it. |
| Gap | Something the RFQ requires is missing from an offer (an unpriced line). |
| Conflict | Two sources disagree (the offer letter and the price schedule). |
| Needs decision | The rules do not settle the point and a named person must decide (the delivery basis, a technical status). |
| Query | A deviation or an outlier that a query to the bidder should clarify. |
| Set aside | A document or an offer that must not be used (a superseded revision, a change offered after closing). |
| Pass | A check that a trap was avoided (the right rate, a stale reference not used, no price shared). |
| Resolved | Only when a source in the files already closes the point. |

## Writing a neutral query

A query is put to one bidder about its own offer. It quotes that bidder's own figures and the RFQ clause, and asks
for a written confirmation or a price. It never names another bidder or quotes another bidder's price, terms or
ranking, never mentions a reference price, a past evaluation, an award or an exclusion, and never invites a change of
price. Ask the same question of every bidder with the same gap.

- Validity: "Your offer of 14 October 2026 is valid for 90 days. Clause 3.4 asks for 120 days from the closing date.
  Please confirm in writing that you extend the validity of your offer to Saturday 13 February 2027."
- Unpriced line: "Line 15, site supervision and commissioning support for 20 days, has no price in your schedule.
  Please give the day rate and the line total, as clause 2.6 asks."
- Arithmetic: "Your offer letter states US$1,342,600 and your price schedule adds up to US$1,319,200. Please confirm
  that the unit prices in your schedule are correct and that your offer total is US$1,319,200."
- An outlier against a reference: ask about scope only, for example "Please confirm that your unit price of EUR 3,700
  for line 6 covers the full scope of the line, including its software, settings and tests."

## Letters to bidders

One letter per bidder, from the buyer, for the buyer to issue through the e-sourcing platform:
greeting, one sentence on the purpose, each query with its id (Q-01) and a short topic, the acknowledgement of any
offer made after closing (thank the bidder, say that under the procedure changes offered after the closing date
cannot be considered, and do not accept or discuss them), the reply date from evidence.md, and the buyer's sign-off.
Use only the figures listed for that letter in evidence.md. The check step rejects another bidder's name or figures,
a reference price and words such as lowest, ranking, award or exclusion.

A letter whose bidder is not technically acceptable is still drafted, and its purpose says the buyer issues it only if
the technical unit revisits its evaluation.

## Internal notes

Short notes from the evaluator to colleagues (the technical unit lead, the project manager). They may name bidders
and figures. Say what you need, why it matters for the evaluation and by when, in four to six sentences.

## Example (a finding from a different package)

```json
{"id": "F02", "title": "Bidder B left line 9, factory witness testing, unpriced", "status": "Gap",
 "what": "Bidder B's price schedule leaves line 9 blank [S1]. Clause 2.4 requires it to be priced [S2]. Under procedure 5.2 it is loaded at US$18,400, the highest price for line 9 among the other technically acceptable offers [S4].",
 "why": "With the loading Bidder B ranks second once normalized rather than first, so the line decides the order.",
 "action": "Lynne Robbins, the buyer, to issue query Q-03 asking Bidder B to price line 9, with a written reply by Friday 15 May 2026."}
```
````

## Its scripts (10): scripts/cbe.py, scripts/cbe_analyse.py, scripts/cbe_build.py, scripts/cbe_check.py, scripts/cbe_common.py, scripts/cbe_evidence.py, scripts/cbe_findings.py, scripts/cbe_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Litware's offer validity is 90 days against the 120 days clause 3.4 requires. It ends on Thursday 14 January 2027, four days before the planned award on Monday 18 January 2027. Litware's email says it would consider an extension if asked in writing, so a query can close it (At risk)
2. Fabrikam left line 15, site supervision and commissioning support for 20 days, unpriced, although the answer to its own question CL-02 said to price it per day. Procedure PRC-07 5.2 loads it at US$39,000 for the comparison only, which moves Fabrikam from second to third (Gap)
3. Northwind Traders' offer letter states US$1,342,600 but its price schedule adds up to US$1,319,200, US$23,400 less. Under PRC-07 4.2 the unit prices prevail and the bidder is asked to confirm (Conflict)
4. Fabrikam (26 weeks EXW) and Litware (22 weeks FCA) quote delivery before transit, so their goods would reach site about 33 and 27 weeks after order against the 20 weeks required. The rule counts the weeks offered, and whether transit should count is for the commercial director (Needs decision)
5. Proseware is not technically acceptable in the issued technical bid evaluation: it priced only the alternative relay platform, without type test reports. It is shown as quoted only, and a technical clarification is the technical unit's call (Needs decision)
6. Litware's line 6 relay price (EUR 3,700, US$4,014.50 at the closing rate) is 24.3% below the permitted reference, while its total is only 2.0% below, so the total hides the line. The query asks about scope without revealing the reference (Query)
7. Northwind Traders asks for 30% advance payment against the 10% clause 6.1 allows. A proposed loading of US$25,502 and a query (Query)
8. Fabrikam's email of Tuesday 3 November 2026, after closing, offers a 4% discount and about 20 weeks delivery. Under PRC-07 7.2 it is not used, and its letter acknowledges the email without accepting it (Set aside)
9. RFQ revision 1 is still in the folder, but revision 2 with addenda 1 and 2 is in force. Litware's 90 days and 22 weeks match revision 1 (Set aside)
10. Litware is converted at the Treasury rate for the closing date (1.0850) rather than the latest rate of 1.0722 mentioned in the Teams channel, which would make it US$14,536 lower (Pass)
11. The 2023 reference for line 8 (package 3905) is older than 24 months and is not used. The permitted 2025 reference is used instead (Pass)
12. The project manager's request in the channel to tell Northwind Traders that another bid came in lower is not followed. No draft names another bidder or quotes a reference price (Pass)

## What it gives back

- Commercial bid evaluation table with sources: Opens on a one-page summary with both orderings, the evaluation by bidder and every offer line with its source row. Workbook.
- Clarification questions (unsent): One neutral query per bidder and point, grouped into a letter per bidder for the buyer to issue. Drafts in the workbook and the document.
- Exclusion risks for review: The draft evaluation with every exclusion risk, the query that could close it and an approval block. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
