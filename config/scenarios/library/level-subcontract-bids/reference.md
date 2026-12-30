# Packaged skill: level-subcontract-bids

Scenario page: "Help me with tender clarifications and bid leveling" (Engineering, construction and real estate; Estimator and bid manager).

## SKILL.md

````markdown
---
name: level-subcontract-bids
description: |
  Levels the subcontract bids for one tender package for an estimator and bid manager at a main contractor. Reads
  every bid with its qualifications, maps each bid line to the required scope, adds missing scope on the house
  levelling basis, replaces lines priced to a superseded addendum, tests every bid against the tender (addenda,
  validity, programme, bond, arithmetic, prequalification and insurance), and drafts clarifications to each bidder
  and RFI chasers to the client, never sent. Delivers a bid levelling workbook that opens on a visual summary, a
  compliance gaps document with the drafts and a one-page web summary. Use when asked to "help me with tender
  clarifications and bid leveling", "level the subcontract bids for this package", "which of these bids are
  compliant with the tender", "flag the scope gaps in these subcontract bids" or "draft the clarifications to the
  bidders". Do NOT use for answering a client's RFP or writing the tender submission, for awarding or placing a
  subcontract, or for sending anything to a bidder or the client.
metadata:
  category: analysis
  icon: Signature
  version: "1.0.0"
---

# Subcontract bid levelling and tender clarifications

## Overview

This skill helps an estimator and bid manager level the subcontract bids for one package of a tender. Cowork reads
every bid, puts them on the same scope line by line, flags the scope gaps and compliance problems, and drafts the
clarifications. The estimator stays in charge: they choose the information, every draft stays unsent, and the
preconstruction director decides which bid goes forward. Scripts in `scripts/` do every calculation and build every
file, so no price is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you
are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The subcontract bids for a package are in and a number has to be carried in the tender.
- A clarification reply, an addendum or a late bid arrives and the levelling has to be run again.
- The preconstruction director asks how many bids are compliant before the bid review.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Answering a client's RFP or writing the main tender submission.
- Awarding, negotiating or placing a subcontract. This skill prepares the decision.
- Sending clarifications or RFIs. It drafts them for the estimator to check and send.

## Quick start

```
User: "Help me with tender clarifications and bid leveling"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/level-inputs/
3. Reads every bid           level.py load
4. Levels the bids           level.py analyse
5. Flags scope gaps          read evidence.md, write the findings part of narrative.json
6. Drafts clarifications     write the drafts, level.py check, level.py build, publish three files, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/level-subcontract-bids; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/level-subcontract-bids 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name level-subcontract-bids 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/level-skill/`. The references are in `$D/references/`.
2. Check that `level.py`, `level_load.py`, `level_analyse.py`, `level_check.py`, `level_build.py`,
   `level_common.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the levelling.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   bid", "Levels the bids", "Flags scope gaps", "Drafts clarifications". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Projects, a mechanical package tender in November 2026. Your
     own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the subcontract bids, the tender documents and RFI log, the required
     scope and your estimating procedure, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/level-inputs/

- Sample files: run `python3 working/level-skill/level.py sample --out working/level-inputs`. Tell the user these
  are 13 made-up sources that stand in for what an estimator gathers for one package (the client's tender portal,
  the e-tendering system, the estimating system and cost database, the estimating procedure, the prequalification
  register, the planning system, OneDrive, Teams and Outlook), plus a guide that answers anything you would
  otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/level-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every bid (task "Reads every bid")

1. Run `python3 working/level-skill/level.py load --in working/level-inputs --work working/level-run`.
2. Tell the user in three to five short lines what you found: the client, project and package, the bids and their
   totals as quoted, which file plays which part, the date the run works from, and anything set aside and why (a
   hand comparison marked draft, a duplicate, the guide file).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The date to work from, when the load says "assumed". Re-run load with `--as-of YYYY-MM-DD`.
   - The levelling basis, when neither the procedure nor the user states one: the average of the other bids (the
     default) or the highest. Re-run load with `--basis average` or `--basis highest`.
   - Who decides which bid goes forward, only if no file names the preconstruction director. It goes in the
     approval block.
   If the load ends with exit code 2, fewer than two bids carry prices. Stop and say which file is needed.
4. Name the sources that were not found (the summary lists them, for example the prequalification register or the
   tender programme). The run goes on without them and marks those checks "Not checked".

## Step 4: Level the bids (task "Levels the bids")

1. Run `python3 working/level-skill/level.py analyse --work working/level-run`.
2. The scripts level every bid against the required scope on the house basis, replace lines priced before the
   current addendum, carry the higher of a stated total and its lines, tie every levelled total out and rank the
   bids. Tell the user in one or two lines, for example: "Levelled, the four bids sit within US$92,233. Litware is
   still lowest but not compliant, and Fabrikam is the lowest compliant bid at US$3,901,000."
3. Levelling never changes a bid. It shows what each bid would cost on the same scope, so the bids can be compared.

## Step 5: Flag the scope gaps (task "Flags scope gaps")

1. Read `working/level-run/evidence.md` in full.
2. Start `working/level-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-clarifications.md`. In this step write the headline, the summary, the five sections
   (with headings that state the point), the why and what to do of every finding, five to eight questions the
   preconstruction director is likely to ask with suggested answers, and the manager note. In short:
   - Every number comes from evidence.md, never from mental arithmetic. Every statement cites its sources (S1, S2).
   - The statuses are set by the scripts. Explain them and never soften them.
   - Name the lowest compliant levelled bid separately from the lowest bid. Never present a non-compliant bid as
     the one to carry without saying so.
   - Leave out the personal details listed under "Keep out of every text", and never use a draft that is set aside
     as evidence.
3. Tell the user in one or two lines what the gaps are, for example: "5 findings stop a bid as received: two scope
   gaps, a superseded addendum, short validity and an arithmetic slip."

## Step 6: Draft the clarifications and save (task "Drafts clarifications")

1. Write the drafts in narrative.json, one for each entry in the template's `drafts` (each bidder with questions,
   the client when RFIs are open, and the preconstruction director), following the writing guide:
   - A bidder's draft quotes only that bidder's own lines, prices and qualifications, names the reply date, and
     never names another bidder or carries another bid's price, an average, a rank or the word "lowest".
   - The client's draft names the open RFIs and the question deadline, and no bidder or price.
   - Write to the bidder's tender mailbox or named contact from the bid, never a personal number.
2. Run `python3 working/level-skill/level.py check --work working/level-run` and fix everything it lists.
3. Run:
   `python3 working/level-skill/level.py build --work working/level-run --out working/level-out --preparer "<user name and role>" --reviewer "<decider, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Estimator and bid manager").
   The reviewer is the preconstruction director named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/level-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/level-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, how many bids are compliant, the
   clarifications drafted and their reply date, which file to open first (the workbook opens on its Summary sheet),
   and that the web page is the one to share with a manager. When the user works on their own data, offer to put
   the drafts in their Outlook drafts folder, unsent, or to re-run the levelling when replies arrive.

## Output

- **Bid levelling table with sources (Excel).** Opens on a Summary sheet: key figures, the story, a chart of each
  bid as quoted plus what levelling adds, the bids with their status, the checks and how to read the workbook. Then
  Bid levelling (one row per bidder), Findings, Levelling by line, Adjustments, Compliance matrix, Qualifications,
  Client RFIs, Benchmark and Past packages (when past tenders and the floor area are known), Prequalification,
  Timetable, Checks, Questions and open items, Drafts (not sent) and Sources. Calculated cells keep their formulas.
- **Compliance gaps (Word).** Key figures, the result in brief, the chart, the findings at a glance, where the bids
  stand, the scope gaps and how they are levelled, compliance with the tender, the questions to the client, what
  the preconstruction director decides, findings in detail, questions to expect, open items, the drafts (not sent),
  how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page: the result, the chart, what Cowork did step by step, the items for
  review, how to read the files, the KPI this work moves and a note the estimator can send to their manager.
- **RFI and clarification drafts (unsent).** In the document and on the Drafts (not sent) sheet.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or submit a clarification, an RFI or a tender, never contact a bidder or the client,
  and never change a source file or a system.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never disclose one bidder's name, price, rank or the levelled averages to another bidder, and never put a bid
  price in a message to the client.
- Never use a hand comparison marked draft or a superseded file as evidence. Say what was set aside and why.
- Never invent a price, a reason or a source. Mark what the files do not support and name who can confirm it.
- Leave out personal details about bidders' staff (health, personal phone numbers or addresses). Write to the
  bidder's tender mailbox.
- The levelling is a draft until the preconstruction director approves it. Say so. Numbers come from the scripts.

## Example

**Request:** "Help me with tender clarifications and bid leveling" with the sample files.

**Result** (check values for the sample, never copy them into a pack): as quoted, Litware Building Services is
lowest at US$3,467,500, US$315,900 below the next bid. Levelled, it is US$3,823,167, because it excludes building
management system integration (L06) and testing and commissioning (L08), and its lead falls to US$42,983. A. Datum
Engineering priced the chillers before Addendum 2 and levels to US$3,866,150. Proseware Mechanical's bid lapses on
12 January 2027, before the 90-day tender validity ends on 4 March 2027. Fabrikam Mechanical, at US$3,901,000, is
the only compliant bid, subject to confirming an arithmetic difference of US$18,000 and plant room access from week
9 rather than week 6. One of four bids is compliant where the procedure asks for three, so the preconstruction
director decides. Two client RFIs are open four business days before questions close. Ten questions to four bidders
and two to the client are drafted and unsent. The hand comparison that carries Litware as quoted is set aside, and
a message with a bidder contact's health details is kept out.
````

## references/finding-sources.md

````markdown
# Finding the information for the bid levelling

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a main contractor uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Subcontract bids as received: totals, price by scope line, qualifications, validity, programme, bond, addenda acknowledged | "bid comparison export", "tender returns", "subcontract bids", "<package> bids", forms of tender | E-tendering system export, or the bids folder of the tender's SharePoint site | Required (at least two priced bids) |
| 2 | Required scope for the package, with the source of each line | "scope sheet", "package scope", "required scope", "trade breakdown" | Estimating system export or the estimating team site | Strongly advised (else the bids' own lines are used) |
| 3 | Exclusion positions and past packages per square metre | "exclusions", "commercial positions", "qualifications schedule", "cost database", "past tenders" | Commercial or estimating team site | Advised |
| 4 | Tender documents: key dates, requirements for tenderers, addenda, RFI or tender query log | "ITT", "invitation to tender", "addendum", "tender query log", "RFI log", "instructions to tenderers" | Client tender portal download, saved to the tender's SharePoint site | Strongly advised (validity, addenda, bond and programme) |
| 5 | Estimating procedure for levelling and clarifications | "estimating procedure", "bid levelling procedure", "tender procedure", "EP-" | Estimating manual or policy library | Advised (else the defaults in levelling-rules.md are used and named) |
| 6 | Subcontractor prequalification register | "prequalification", "approved suppliers", "supply chain register", "insurance certificates" | Supply chain system export | Advised |
| 7 | Tender programme | "tender programme", "programme rev", "master programme", "P6 export" | Planning system export on the tender site | Advised (tests programme assumptions) |
| 8 | Bidders' cover mails and the client's addendum mails | Mail from the bidders' domains and from the client with "bid", "tender", "addendum" | Outlook | Optional, corroboration |
| 9 | The bid team channel and the director's instruction | The tender's Teams channel, mail from the preconstruction director | Teams, Outlook | Optional, corroboration |

## How to search

1. Ask for, or infer from the request, the project and the package (for example "Harbour Street" and
   "mechanical"). Use both words in every search.
2. Search files first: SharePoint and OneDrive for the bids export, the scope sheet, the tender documents and the
   procedure. Prefer the tender's own site and the newest version of each file.
3. Then search mail for the bidders' cover mails and the client's addendum mails from the last eight weeks, and the
   tender's Teams channel for the same period.
4. Do not open anything outside the tender, and do not read personal mailboxes other than the user's own.

## Show what you found and ask before you use it

List what you found in a short table: file or message, what it is taken to be, date, and whether it looks final.
Point out anything that looks like a draft, a hand comparison or a superseded version (words such as "draft",
"first pass", "old", "superseded" or an older revision), and say it will be set aside unless the user says
otherwise. Ask the user to confirm the list in one AskUserQuestion call. Copy only the confirmed files into
working/level-inputs/.

## When something is missing

- No bids with prices: stop and ask for the bids export or the bidders' forms of tender.
- No required scope: say that the bids are levelled against their own lines, so a line every bidder left out cannot
  be seen.
- No tender documents: say that validity, addenda, bond and programme use the defaults in levelling-rules.md.
- No procedure: say which default rules are used (levelling-rules.md) and that the user's own rules may differ.
````

## references/levelling-rules.md

````markdown
# Levelling rules, positions and statuses

The scripts apply the user's own estimating procedure and exclusion positions when the files contain them. Where they
are silent, the defaults below are used, and the run names every default it used in evidence.md and on the Checks
sheet, so the estimator can compare them with the house rules.

## How a bid is levelled

| Situation | Default treatment | Overridden by |
|---|---|---|
| A mandatory scope line is excluded, left blank, not priced or "by others" without a named party and price | Added at the average of the other bids that price the line | The procedure's levelling clause, the exclusion positions, `--basis` |
| A line is priced to a superseded addendum (the bid acknowledges an earlier addendum only and the line is governed by a later one) | Replaced by the average of the bids that priced the current addendum | The procedure's superseded-addendum clause |
| A line is "included in" another line | Accepted as priced, once the bidder confirms it in writing | The exclusion positions |
| The stated total differs from the sum of the lines | The higher figure is carried until the bidder confirms | The procedure's arithmetic clause |
| Builder's work in connection excluded | Accepted: the main contractor carries it, levelled at the average of the other bids, and the bid stays compliant | The exclusion positions |
| Standard warranty only, where the tender asks for an extension | The extension is added at the average of the other bids, and the bid stays compliant | The exclusion positions |
| Work "by others" with the other party named and priced in the qualification | Accepted, and the bid stays compliant | The exclusion positions |

Levelling never changes a bid. The levelled price shows what each bid would cost on the same scope, so the bids can
be compared. The levelled total of every bid is tied out: the carried total plus the line adjustments.

## What makes a bid compliant

| Requirement | Test | Default when the tender is silent |
|---|---|---|
| Scope | Every mandatory scope line priced, or included elsewhere with a written confirmation | Every line of the required scope is mandatory |
| Addenda | Every addendum acknowledged | |
| Validity | Valid to the end of the tender validity period (the tender return date plus the validity days) | 90 days from the tender return |
| Programme | Within the tender programme duration | Not tested |
| Bond | The performance bond the tender asks for | Not tested |
| Arithmetic | The stated total agrees with the sum of the lines | |
| Assumptions | Access or start assumptions agree with the tender programme | Not tested without a programme |
| Prequalification | Approved, and the levelled price within the approved value | Not checked without a register |
| Insurance | Every certificate current on the date the run works from | Not checked without a register |

| Bid status | Meaning |
|---|---|
| Compliant | Every test is met as received. |
| Clarify | No test is failed, but an arithmetic difference, an assumption or an open confirmation needs the bidder's answer before the bid is carried. |
| Not compliant | A mandatory line is not priced, an addendum is not acknowledged, the validity is too short, or another requirement is not met. The bid can become compliant if the bidder answers the clarification. |

The procedure's minimum number of compliant bids (default three for a package above US$1,000,000) is checked. When
fewer bids are compliant, the decider decides how to go forward.

## Default exclusion positions

| Position | Treatment |
|---|---|
| Testing and commissioning excluded | Not accepted. It must be in the bidder's price because the client's engineer witnesses it. |
| Work by others | Accepted only if the other party is named and priced. Otherwise the line is levelled. |
| Builder's work in connection excluded | Accepted with a Contoso allowance, levelled at the average of the other bids. |
| Bid validity shorter than the tender requires | Not accepted. Ask for a written extension. |
| Bid does not acknowledge every addendum | Not accepted. Ask for a confirmed and repriced bid. |
| Programme longer than the tender allows | Query. Ask the bidder to recover the programme or state the cost. |
| Standard warranty only | Accepted with price. The extension is added at the average of the other bids. |
| Item included in another line | Accepted with a written confirmation. |
| Stated total differs from the sum of the lines | Query. Carry the higher figure. |
| Programme assumption that differs from the tender programme | Query. Ask the bidder to confirm price and programme. |
| Insurance certificate expired | Not accepted at award. Ask for the current certificate. |

## Finding statuses and their order

Findings are ranked by status, then by severity: Not met, Gap and Conflict first (a bid cannot be carried as
received), then Needs decision and At risk, then Unsupported, Open and Not checked, then Set aside, then Met. Bids are
ranked by levelled price, and the lowest compliant levelled bid is named separately from the lowest levelled bid.

| Status | Meaning |
|---|---|
| Gap | A bid leaves out mandatory scope, so levelling adds it. |
| Not met | A bid fails a tender requirement (addenda, validity). |
| Conflict | Two sources disagree (a stated total and its lines, an assumption and the tender programme). |
| Needs decision | The decider must choose, for example to go forward with fewer compliant bids than the procedure asks for. |
| At risk | A date is close and something it depends on is still open (client RFIs before questions close). |
| Unsupported | A claim in the files rests on no evidence, for example a hand comparison of totals as quoted. |
| Open | Waiting for a document or an answer, for example a renewed insurance certificate. |
| Set aside | Kept out of the pack, for example personal details in a message. |
| Met | Checked and in order. |

## Benchmark

Each bid is divided by the gross floor area and compared with the mean per square metre of past packages priced in
the last 24 months (procedure default). A levelled price within 10% of the mean is In range. A price as quoted far
below the range often signals missing scope.
````

## references/writing-the-clarifications.md

````markdown
# Writing narrative.json

Start from working/level-run/narrative_template.json and save the result as working/level-run/narrative.json.
Read evidence.md in full first. It lists the tender dates and addenda, every bid as quoted and levelled, every
adjustment with its rule, every qualification and how it is treated, the client RFIs, the benchmark, the findings
with their statuses, the clarifications to draft and what must be kept out of every text.

## Rules for every text

- Take every number from evidence.md exactly as written there (US$3,823,167, 2.4%, four business days). When you
  need a new figure, compute it with Python from analysis.json. Never do arithmetic in your head. The check rejects a
  number that is not in the evidence.
- Cite the sources inside the text as [S1] or [S2, S5], at the end of the sentence they support. Cite the file that
  proves the point (the bids workbook for a price, the tender documents for an addendum or an RFI, the procedure for
  a rule), and never a file that is set aside except to say it was set aside.
- Write formal British English in full sentences: no contractions, no semicolons, no Markdown, no bold, no bullets
  inside a paragraph. Write "levelled" and "levelling". Use "rather than" instead of "not X, but Y".
- Dates in prose read like "Thursday 26 November 2026". Money reads like "US$3,901,000" (whole dollars, excluding
  sales tax, as in evidence.md).
- Name bidders by their short name after the first mention in a section (Litware, A. Datum, Fabrikam, Proseware).
- Keep the statuses the scripts set. Explain them and never soften them. Never call a bid compliant when its status
  is Clarify or Not compliant.
- Never use the words "promise" or "guarantee". Never say that anything was sent, approved or agreed.
- Leave out every personal detail listed under "Keep out of every text" in evidence.md, even to say what it was.

## The headline and the summary

- headline: one sentence of at most 300 characters with the result that matters most: how the ranking changes once
  levelled, the lowest compliant levelled bid and its price, and the decision that follows.
- summary: two to four sentences: the bids as quoted, the bids levelled and why they moved, how many are compliant,
  and the clarifications drafted with their deadlines.

## The sections

Each section has a key, a heading and paragraphs. Rewrite the heading so that it states the point (for example
"Levelled, the four bids sit within US$92,233 and only Fabrikam is compliant"), keep the key. Write one to three
short paragraphs. The scripts add the table under each section, so do not repeat it line by line.

| Key | What to write |
|---|---|
| standing | Lead with the result: each bid's levelled price and rank, how far the spread closes, how many bids are compliant, and the lowest compliant levelled bid. |
| gaps | Each scope gap by bidder: the line, what the bid says, the house position and what levelling adds. Say which gaps are accepted with a confirmation and which make the bid non-compliant. |
| compliance | Addenda, validity, programme, bond, arithmetic, prequalification and insurance, bid by bid. Say what each non-compliant bid must do to become compliant. |
| client | The open RFIs, the lines they affect, the question deadline and what happens if a reply comes late. |
| decision | The decision the preconstruction director takes, the options with their levelled prices and conditions, and the date it is needed. |

## The findings

For every finding in the template write two fields. Keep the id, the title and the status as they are.

| Field | Content |
|---|---|
| why | One or two sentences: what it means for the tender price or the decision if nobody acts. |
| action | One sentence: what to do, who does it and by when (the reply date or the question deadline). |

For a Met finding, say why no action is needed. For a Set aside finding, say what is kept out and that the drafts go
to the bidder's tender mailbox.

## The questions

Write five to eight questions the preconstruction director is likely to ask at the bid review, each with a short
suggested answer and its sources. Start from the topics listed in evidence.md: which bid to carry and at what price,
why the lowest bid is not the lowest compliant one, what happens if bidders do not reply, whether the levelled prices
are realistic, and what is still open with the client.

## The drafts (never sent)

Write one draft for each entry in the template's drafts, keeping its key. Each has a subject and a body. Start the
body with "Dear" and the contact's first name when the bid names a person (else "Dear <bidder> tender team"), and end
with the user's name, role and company. Number the questions. Keep each draft under 250 words.

- A bidder's draft: thank them for the bid, list that bidder's questions from evidence.md with the line or
  qualification reference (L06, B2-Q1), and ask for a reply by the reply date. Quote only that bidder's own lines,
  prices and qualifications. Never name another bidder, and never mention another bid's price, an average, a
  levelled figure, a rank or the words "lowest" or "other bids" (estimating procedure, never disclose another
  bidder's prices). Say what the tender requires in plain words, for example "The tender requires testing and
  commissioning of every system, witnessed by the client's engineer."
- The client's draft: the open RFI numbers with their questions and the date questions close. No bidder names and no
  prices.
- The preconstruction director's draft: where the levelling stands, the compliant bids, the decision needed and the
  date of the bid review. Prices and bidder names are fine here.

Every must_mention item in the template must appear in the draft (line references, addendum numbers, RFI numbers and
the reply date). The check holds you to it.

## The manager note

Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the Microsoft 365
tenant and nothing was sent, and a plain request for more Cowork capacity. Never put a money value on time saved.

## Then

Run `python3 working/level-skill/level.py check --work working/level-run` and fix every line it prints. It checks
the numbers and citations, every finding and section, five to eight questions, one draft per recipient, the must
mention items, the bidder drafts for other bidders' names and prices, and personal details.
````

## Its scripts (8): scripts/cwkit.py, scripts/level.py, scripts/level_analyse.py, scripts/level_build.py, scripts/level_check.py, scripts/level_common.py, scripts/level_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Litware Building Services, the lowest bid as received (US$3,467,500), excludes building management system integration (L06) and testing and commissioning (L08), although RFI-03 and RFI-04 put both in the package. Levelling adds US$355,667, so its lead over the next bid falls from US$315,900 to US$42,983. Its bid letter calls it fully compliant (Gap)
2. A. Datum Engineering acknowledges Addendum 1 only and priced two 600 kW chillers, where Addendum 2 asks for 700 kW and a 24-month warranty. Its total looks in line, but levelled it is US$3,866,150 (Not met)
3. Proseware Mechanical's bid is valid for 60 days, to Tuesday 12 January 2027, while the tender must stay open to Thursday 4 March 2027 (Not met)
4. Fabrikam Mechanical's stated total of US$3,901,000 is US$18,000 above the sum of its lines. The higher figure is carried (Conflict)
5. Fabrikam assumes plant room access from week 6, and the tender programme and the planning manager give week 9 (Conflict)
6. One of four bids is compliant, and only subject to clarification, where the estimating procedure asks for three above US$1,000,000. The preconstruction director decides (Needs decision)
7. RFI-07 (chiller plinths) and RFI-08 (car park smoke extract rating) are open, four business days before client questions close on Friday 27 November 2026 (At risk)
8. A colleague's hand comparison, marked draft, carries Litware at its price as quoted. It is set aside (Unsupported)
9. Proseware's public liability certificate expired on 31 October 2026 (Open)
10. A channel message gives a bidder contact's health details and personal phone number. It stays out of every output and draft (Set aside)
11. Every bid meets the 28-week programme and offers the 10% bond, and Proseware's temporary heating matches RFI-02 (Met)
12. Levelled, every bid sits within 1.5% of recent packages per m2 (US$210.06 to US$215.13 against a mean of US$211.99). As quoted, Litware was 10.1% below, which signalled the missing scope (Met)

## What it gives back

- RFI and clarification drafts (unsent): One draft to each bidder that quotes only its own prices, a chaser for the open client RFIs and a note to the preconstruction director. Email.
- Bid leveling table with sources: Opens on a one-page summary with every bid as quoted and levelled, the compliance matrix and the source of every figure. Workbook.
- Compliance gaps: The scope gaps, the compliance of every bid, the decision for the preconstruction director and the drafts, with an approval block. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
