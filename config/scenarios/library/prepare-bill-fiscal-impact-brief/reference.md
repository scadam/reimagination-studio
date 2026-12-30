# Packaged skill: prepare-bill-fiscal-impact-brief

Scenario page: "Help me write a bill and fiscal impact brief" (Public sector; Legislative and fiscal analyst).

## SKILL.md

````markdown
---
name: prepare-bill-fiscal-impact-brief
description: |
  Prepares the impact brief and fiscal estimate on a bill for a legislative and fiscal analyst at a council or public
  body, when the bill is filed or amended. Reads the latest text and the amendments, maps each clause to the statutes,
  council policies, controls and department returns it touches, prices it for each fiscal year with recurring and
  one-off costs apart, rebuilds the earlier estimate to show what the amendments changed, and checks plan dates,
  evidence and the dates that fall before the committee. Delivers an Excel workbook of fiscal estimate workings that
  opens on a visual summary, a Word impact brief with every finding cited and the questions for the policy team, and a
  one-page web summary. Use when asked to "help me write a bill and fiscal impact brief", "prepare the fiscal impact
  brief for this bill", "what does the amended bill cost the council", "analyse the bill as amended against our
  statutes and budget" or "draft the questions for the policy team on this bill". Do NOT use for drafting legislation
  or amendments, giving a legal opinion, submitting anything to the legislature, preparing the council's budget, or a
  company's regulatory change impact assessment.
metadata:
  category: analysis
  icon: Gavel
  version: "1.0.0"
---

# Bill and fiscal impact brief

## Overview

This skill helps a legislative and fiscal analyst brief a committee on a bill. Cowork reads the rules, maps them to
evidence, checks the dates and gaps, and drafts the pack: an impact brief in which every finding is cited, the fiscal
estimate workings year by year and the questions for the policy team. The analyst stays in charge: they choose the
information and review the brief, owners answer the questions, the legal adviser settles readings of the law, and the
Director of government relations approves the brief and decides any council view. Scripts in `scripts/` do every
calculation and build every file, so no figure, date or status is typed by hand. This may be the user's first time
with Cowork, so be welcoming, say what you are about to do and why in one sentence at each step, and keep messages
short.

## When to use

- A bill that changes the council's duties, costs or liabilities has been filed or amended in committee.
- A committee needs the brief and the fiscal estimate by its papers deadline.
- The Director asks what the amendments changed against the earlier estimate, or which dates fall before the committee.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Drafting the bill, an amendment or a submission to the legislature. The brief informs those, it does not write them.
- A legal opinion. Questions for legal advice are listed with the cost they decide, never answered.
- Preparing or changing the council's budget. The estimate shows the cost, the budget process decides funding.
- A company's regulatory change impact assessment, or several bills in one run. Run the brief once for each bill.

## Quick start

```
User: "Help me write a bill and fiscal impact brief"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/bfb-inputs/
3. Reads the rules            bfb.py load
4. Maps to evidence           bfb.py analyse
5. Checks dates and gaps      read evidence.md, write narrative.json, bfb.py check
6. Drafts the pack            bfb.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-bill-fiscal-impact-brief; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-bill-fiscal-impact-brief 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-bill-fiscal-impact-brief 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/bfb-skill/`. The references are in `$D/references/`.
2. Check that `bfb.py`, `bfb_load.py`, `bfb_analyse.py`, `bfb_evidence.py`, `bfb_build.py`, `bfb_common.py`,
   `cwkit.py` and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the analysis.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   rules", "Maps to evidence", "Checks dates and gaps", "Drafts the pack". Move each to in progress and completed as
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
   - "Use the sample files": made-up data for Contoso City Council and a regional bill under review in November 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the bill and its amendments, your statutes and policy library, the budget
     and claims data, department returns and related mail, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/bfb-inputs/

- Sample files: run `python3 working/bfb-skill/bfb.py sample --out working/bfb-inputs`. Tell the user these are 14
  made-up sources that stand in for what an analyst uses when a bill is amended (the bill tracking service, the
  statutes and policy library, the control register, the ERP budget, the claims system, department returns, outside
  submissions, the analysis procedure, system exports, the last brief, Outlook and Teams), plus a guide that answers
  anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/bfb-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose. The skill also works with the four files the scenario page offers on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the rules (task "Reads the rules")

1. Run `python3 working/bfb-skill/bfb.py load --in working/bfb-inputs --work working/bfb-run`. For the user's own
   files or a search, add `--as-of <today's date, YYYY-MM-DD>`. For the sample files leave it out: the run is dated
   the working day after the newest dated item in the files.
2. Tell the user in three to five short lines what you found: the bill, the version assessed and the date it was
   amended, the stage that decides any pending amendment, the papers deadline and the committee, which file plays
   which part, and anything set aside and why (an earlier version, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Two files claim to be the latest text: ask which, then re-run load with `--version <n>`.
   - No papers deadline or committee date: ask, then re-run load with `--papers-due YYYY-MM-DD` and
     `--committee-date YYYY-MM-DD`.
   - The decider's role, only if no file names one: re-run load with `--decider "<role>"`.
   If the load ends with exit code 2, the bill text is missing: say so and stop. Never assess a summary or a press
   release in place of the text.

## Step 4: Map to evidence (task "Maps to evidence")

1. Run `python3 working/bfb-skill/bfb.py analyse --work working/bfb-run`.
2. Tell the user in one or two lines how the clauses map and what they cost, for example: "7 of 11 clauses change what
   the council does. Once in force they cost US$790,200 a year, plus US$845,000 once, against US$143,000 a year in the
   September estimate."

## Step 5: Check dates and gaps (task "Checks dates and gaps")

1. Tell the user in one or two lines what the date checks found: plans late or inside the margin, plans without an
   owner, clauses with no response, and any stage or expiry that falls before the committee.
2. Read `working/bfb-run/evidence.md` in full.
3. Write `working/bfb-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every effect, finding and answer cites its sources (S1, S2 and so on) and names the clause, input or record.
   - Keep the statuses the script gives. `references/fiscal-estimate-rules.md` explains them.
   - Say "must" or "should" as the bill does. Never price a pending amendment or reuse an earlier figure.
   - Word each question for the policy team so it can be answered, with the options the evidence shows.
   - Write five to nine questions the Director is likely to ask, with suggested answers and sources.
   - Draft one message to each person in "Drafts to write", asking for a reply by the date evidence.md gives. They
     are drafts and are never sent.
   - Cite claims by ID. Never copy claimant initials, injury details or addresses.
4. Run `python3 working/bfb-skill/bfb.py check --work working/bfb-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/bfb-skill/bfb.py build --work working/bfb-run --out working/bfb-out --preparer "<user's name>" --reviewer "<reviewer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user's name from their profile, else "Legislative and fiscal analyst". The reviewer
   is the user unless a file or the user names someone else.
2. Publish the three files in working/bfb-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/bfb-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
4. Under the card, write no more than 120 words: the cost in one sentence, the most urgent date and what needs a
   decision and from whom, which file to open first (the workbook opens on its Summary sheet), and that the web page
   is the one to share with a manager. Offer one next step, such as putting the drafts in the user's Outlook drafts
   folder (only when they work on their own data, and never sent) or re-running after the next stage of the bill.

## Output

- **Fiscal estimate workings (Excel).** Opens on a Summary sheet: key figures, the story, a bridge from the earlier
  estimate to the latest version, the clauses for review with their status, the checks, how to read the workbook and
  links to every sheet. Then Clause by clause, Findings, Fiscal estimate by year (with a chart of recurring and one-off
  cost), Costing workings (input by input), Amendments, Law and policy, Department readiness, Outside submissions,
  Budget lines, Policy questions, Checks, Questions and open items, Drafts (not sent) and Sources. Calculated cells
  keep their formulas.
- **Impact brief (Word).** Key figures and the result in brief, the bridge, the findings at a glance, what the bill
  does clause by clause, what the amendments changed, the cost by fiscal year, department readiness, what outside
  groups said, the questions for the policy team, assumptions and limits, findings in detail, questions to expect,
  open items carried from the earlier brief, drafts (not sent), how the pack was prepared, sources and approval.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the bridge, what
  Cowork did step by step, the clauses for review, how to read the files, the KPI this work moves and a note the
  analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, submit anything to the legislature, publish, approve a plan or change a policy,
  register, budget or source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Assess the latest text only. Set aside earlier versions and say so. Never price a pending amendment as adopted.
- Never invent a cost, a date, an owner, a reason or a source. Mark what is not costed or not supported and name who
  can confirm it. Report outside figures without workings and never use them in the estimate.
- Never give a legal opinion or take a political position: list the legal question and the policy questions, and let
  the decider decide.
- Keep claimants and residents out of every output: cite claims by ID. Name staff only by name and role. Never show
  an individual's pay.
- The brief is a draft until the Director of government relations approves it. Say so.
- Numbers and dates come from the scripts. Do not copy figures from an earlier brief.

## Example

**Request:** "Help me write a bill and fiscal impact brief" with the sample files.

**Result** (check values for the sample, never copy them into a brief): the Public Spaces Safety and Liability Bill,
version 3, as amended in committee on Tuesday 10 November 2026, would cost Contoso City Council US$790,200 a year once
in force (FY2029 on) and US$845,000 once, with US$1,494,700 in FY2028, against US$143,000 a year and US$85,000 once in
the September estimate on version 1, which the same inputs reproduce. Amendment A7 is decided at the report stage on
Tuesday 1 December 2026, before the papers are due on Friday 4 December, so the Director must decide the council's
view first. Clause 7 is a "should" duty with a US$760,000 reserve top-up. Public Works says 94% of repairs meet 30
days, the work orders show 88.0% (463 of 526). The inspection plan lands 62 days after clause 3 commences. Clause 6
doubles the cap in section 41 and is an upper bound of US$111,000 a year until the City Attorney advises. The register
has no owner and its quotation expires on Friday 4 December. Litware's 8% and Fabrikam's 10 to 15% have no workings.
Two of five plans are on time with an owner. Version 2 of the bill and the guide are set aside.
````

## references/finding-sources.md

````markdown
# Finding the information for a bill and fiscal impact brief

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move or send anything.

## What a council or public body uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The bill as amended, the amendment paper and the version history | "bill text", "as amended", "amendment paper", "marshalled list", "version 3" | Bill folder in SharePoint or Teams Files, downloaded from the legislature's bill tracking service | Required: stop without it |
| 2 | Existing law and council policies the bill touches, with owners | "statutes", "municipal code", "policy library", "owners", "intake" | Government relations site and the policy library | Required |
| 3 | Budget lines for the affected services, claims history and costing inputs | "budget FY", "adopted budget", "claims by year", "large claims", "unit costs", "fiscal inputs" | Budget office site, exported from the ERP and the risk management system | Required for the estimate |
| 4 | Department returns and outside submissions | "consultation responses", "department returns", "submissions" | Bill folder or the consultation mailbox | Strongly advised |
| 5 | Control library with status and last test | "control register", "GRC export", "controls" | Risk or internal audit site | Advised |
| 6 | Earlier analyses and the last brief on the bill | "fiscal note", "impact brief", "prior analysis", "PA-" | Government relations library | Advised (method and open questions only) |
| 7 | Legislative analysis procedure | "legislative analysis procedure", "fiscal note guidance" | Policy library | Advised (else the defaults are used and stated) |
| 8 | System exports that test department statements | "work orders", "defect export", "request log", "claims register" | Department sites | Optional, used as evidence |
| 9 | Mail about the brief | The assignment, legal advice, supplier quotations | Outlook | Advised |
| 10 | Teams messages about the bill | The bills or legislation channel | Teams | Optional |

## How to search

1. Fix the bill first: its name and number, the latest version and the date of the last committee stage.
2. Files: use the Microsoft 365 search tool with the bill name in the query, for example "Public Spaces Safety and
   Liability Bill", "bill as amended", "amendment paper", "fiscal inputs FY2027", "budget FY2027", "claims by year",
   "department responses", "legislative analysis procedure". Prefer the newest file of each kind in the bill folder.
   Keep earlier versions of the bill only so that they can be set aside, and say so.
3. Mail: find the request for the brief, legal advice on the bill and supplier quotations (search words: the bill
   name, clause numbers, "fiscal", "brief", "quotation"). Read each message in full.
4. Teams: read the government relations or bills channel for the weeks since the bill was last amended. Keep only
   messages about this bill.
5. Download each file into working/bfb-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file, or write one "Mail export" text or Word file in working/bfb-inputs/ with one block
per message:

```
From: Patti Fernandez <patti.fernandez@contoso.com>
Sent: Monday, 16 November 2026 10:12
To: Daichi Maruyama
Subject: Public Spaces Safety and Liability Bill: impact brief and fiscal estimate
<the message body, as written>
```

Teams messages, one line per message, in a Word or text file:

```
[Tue 17 Nov 2026 09:05] Patti Fernandez (Director of Government Relations): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the brief quotes it.

## If something is missing

| Missing | What to do |
|---|---|
| The bill text | Stop. There is nothing to assess. Ask for it. |
| Only an earlier version | Ask for the latest version. Never price an earlier text as the current one. |
| Statutes and policies | Carry on, say that the current rule for each clause is unknown, and name who can supply it. |
| Costing inputs or budget | Carry on, mark every clause "not costed" and name the owner who can estimate it. |
| Department returns | Carry on, show readiness as unknown and draft the requests. |
| Procedure | Use the defaults (14 days readiness margin, 12 months evidence age, five-year large claims basis with a three-year sensitivity) and say so. |
| Deadline or committee date | Ask the user once, then pass `--papers-due` and `--committee-date` to load. |
````

## references/fiscal-estimate-rules.md

````markdown
# How the scripts read, price and rate a bill

Read this to explain a figure or a status to the user. The scripts apply these rules. Cowork never changes a figure.

## Which text

- The latest version of the bill is assessed. Earlier versions are set aside and named as superseded.
- Adopted amendments are part of the text. A pending amendment is shown with the stage that decides it and is never
  priced. Withdrawn and rejected amendments have no effect.
- An earlier estimate on the bill is rebuilt from today's inputs with the values the amendments changed. When the
  rebuild matches, the difference to the latest version comes from the amendments alone.

## What each clause is

| Kind | How it is recognised | Effect |
|---|---|---|
| Duty | "A council must" or "A council should" | Compared with the current rule and priced when it changes practice. "Should" is a choice for the council. |
| Rule | A liability or cap on the council without "must" | Compared with the statute, priced, and a question for legal advice when a statute says otherwise. |
| Transitional | Defects or cases before a date treated differently | Not priced. Shown with the open cases it would bring forward. |
| Commencement, definition, other body | Dates, "is a", or a duty on the Minister or another body | No effect on cost. |

## Pricing rules (full year, at current-year prices)

| Rule | Inputs | Working |
|---|---|---|
| Frequency change | A volume, a unit cost and the current frequency | volume x unit cost x (new frequency - current frequency) |
| Staff at a rate | Extra FTE and a cost per FTE a year | FTE x rate |
| Set-up and licence | Inputs in "USD once" and "USD per year" | One-off plus a yearly cost |
| Cap change on large claims | Large claims with assessed values, the current cap and the years in the average | Sum of the extra paid up to the new cap, divided by the years. Upper bound, with a three-year sensitivity |
| Reserve multiple | The average annual claims cost and the reserve held | new multiple x average - reserve held, once |

A clause whose current practice already meets the bill costs nothing. A clause that changes practice with no costing
input is "not costed", with the owner who can estimate it. A recurring cost counts from the month its clause
commences. A one-off cost falls in the fiscal year named in the department's plan, else in the year of the plan date,
else in the year before the clause commences.

## Statuses for a clause (first match wins)

| Status | When |
|---|---|
| No effect | Commencement, definition or a duty on another body |
| Pending | An amendment to the clause is not yet decided |
| Question for Legal | A statute caps or sets the same thing differently and the cost depends on the reading |
| Late | The department plan lands after the clause commences |
| Conflict | A department figure differs from system records by two points or more |
| Gap | No owner for the plan, or no response on a clause that changes practice |
| Needs decision | A "should" duty with a cost |
| At risk | The plan lands inside the readiness margin (14 days by default), or a log contradicts the department |
| Partly supported | The evidence rests on a control that is inactive, failed or older than 12 months, or on an overdue audit action |
| No change | Current practice already meets the clause |
| Supported | Priced from current inputs, plan on time with an owner |

## Severity and order of findings

High: a decision is needed before the committee, a plan lands after commencement, or US$250,000 or more is at stake.
Medium: a legal question, a gap, an unsupported outside figure or weak evidence. Low: watch items, set-aside sources
and clean passes. Findings are ordered by severity, then decisions before the committee first, then money at stake.

## Defaults when there is no procedure

Readiness margin 14 days, evidence age 12 months, fiscal year from 1 July, the current year and four more, large
claims averaged over five years with a three-year sensitivity, papers three working days before the committee.
````

## references/writing-the-brief.md

````markdown
# Writing narrative.json for the bill and fiscal impact brief

Start from working/bfb-run/narrative_template.json and save the result as working/bfb-run/narrative.json. Read
evidence.md in full first. It gives the run date, the deadlines, the headline figures, the fiscal estimate by year,
what each committee amendment did to the cost, every clause with its current rule, cost, plan, controls and
department statement, the findings the script found, the outside submissions, the questions for the policy team, the
open questions from the earlier brief, the drafts to write and the checks.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure (a difference, a sum, a
  share), compute it with Python and check it. Never do arithmetic in your head. The quickest way is a short Python
  script that reads analysis.json, holds your wording and writes narrative.json.
- Cite sources as [S1] or [S3, S4] after the fact they support. Every effect, finding and answer cites at least one.
- Keep each status the script gives. Change one only when the evidence shows the script missed something, and then
  cite that evidence in the clause's effect.
- Separate what the bill says from what it costs and from what is unknown. Say "must" or "should" as the bill does:
  a "should" duty is a choice for the council, and the brief says so.
- Never price a pending amendment as if adopted, and never reuse a figure from an earlier estimate or an earlier
  version of the bill. Earlier estimates are compared, never copied.
- An upper bound is called an upper bound. A figure from an outside group without workings is reported, never used.
- Never invent a reason, a date, an owner or a source. "Public Works says it is fine" is not evidence. Say what the
  records show and name who can confirm the rest.
- Never give a legal opinion. Where the reading of a clause decides the cost, write the question for the City Attorney
  (or the user's legal adviser) and show the cost as an upper bound.
- Privacy: never copy claimant names or initials, injury details or private addresses. Cite claims by ID, for example
  LC-25-1. Name staff by name and role, as in the owners list.
- Write short, plain sentences in formal British English. No contractions, no semicolons, no Markdown. Use dates like
  "Tuesday 1 December 2026" and money like US$790,200. No adjectives such as "significant" without a number.
- Nothing has been sent, agreed or submitted. Write drafts as drafts and decisions as requests to the decider.

## Fields

| Field | Content |
|---|---|
| headline | One sentence of about 250 to 300 characters: the yearly cost once in force, the one-off cost, the change against the earlier estimate when there is one, and the most urgent date or decision. |
| summary | Two to four sentences with citations: what the amendments changed, where the cost falls by fiscal year, the readiness picture, and what the decider must settle and by when. |
| clauses[] | One entry per clause (refs and statuses already filled). `effect`: one or two sentences on what the clause does to the council, with the cost and the date where they apply, citing the bill and the source of the cost. For a clause with no effect, say so in one sentence. |
| findings[] | Keep the id, title and status. `what` is filled by the script: keep it, or tighten it without losing a number or a citation. `why`: why it matters to the decider in one or two sentences. `action`: what to do next, by whom and by which date. For Pass, No change and Set aside findings, `why` is enough. |
| policy_questions[] | One question per item, worded so the policy team or the decider can answer it, ending with a question mark. Give the options where the evidence shows them (for example fund the top-up in one budget or phase it over two). The context and the date are filled by the script. |
| questions[] | Five to nine questions the decider or the committee is likely to ask, each with a suggested answer from the evidence and its `sources`. Cover the yearly and one-off cost, what the amendments changed, the pending amendment, the legal question, the outside figures and the plans that miss their dates. |
| drafts[] | One message for each person in "Drafts to write", never sent: `to`, `cc`, `subject`, `body` (with line breaks, signed with the user's first name), `purpose`. Ask for what the brief needs, with the reply date from evidence.md: before the report stage for the pending amendment, otherwise the other reply date. The message to the decider asks for a decision and sets out the options and the facts, without recommending a political position. |
| open_items[] | The open questions from the earlier brief. Keep the ref and the status (Carried forward or Closed) and add a short `note` on where they stand now, with a citation. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never show time saved as money. |

## Example (one clause, one finding and one draft, from a different bill)

```json
{"clause": 4, "title": "Collection frequency", "status": "Late",
 "effect": "Clause 4 moves household waste collection from every 14 days to every 7 days from 1 April 2027, which costs US$412,000 a year for four more crews [S1, S3]. The fleet plan lands on 1 June 2027, 61 days after the clause commences [S4]."}
```

```json
{"id": "F3", "title": "The fleet plan for clause 4 lands 61 days after the clause commences", "status": "Late",
 "why": "From 1 April 2027 the council would be in breach of clause 4 for two months, and the cost of hired vehicles in that gap is not in the estimate.",
 "action": "Ask the Head of Waste Services for a date before 18 March 2027, or an interim plan with its cost, by Wednesday 2 December 2026."}
```

```json
{"to": "Megan Bowen, Head of Waste Services", "cc": "",
 "subject": "Clause 4 of the Waste Collection Bill: fleet plan date",
 "body": "Hello Megan,\n\nThank you for your return on the Waste Collection Bill. Clause 4 commences on 1 April 2027, and your fleet plan lands on 1 June 2027, 61 days later.\n\nCould you tell me by Wednesday 2 December 2026 whether the fleet can be ready by 18 March 2027, and if not, what an interim arrangement would cost?\n\nThank you,\nDaichi",
 "purpose": "Ask for an earlier fleet date or an interim plan for clause 4"}
```

Then run `python3 working/bfb-skill/bfb.py check --work working/bfb-run` and fix everything it lists.
````

## Its scripts (8): scripts/bfb.py, scripts/bfb_analyse.py, scripts/bfb_build.py, scripts/bfb_common.py, scripts/bfb_evidence.py, scripts/bfb_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Version 2 of the bill (14 October 2026) and the September estimate PA-26-07 on version 1 are not reused. The same inputs reproduce PA-26-07 (US$143,000 a year and US$85,000 once), so the rise to US$790,200 comes from the amendments (Set aside)
2. Amendment A7 (90-day grace for earlier defects) is decided at the report stage on Tuesday 1 December 2026, before the papers are due on Friday 4 December. 41 high-risk defects were open on 31 October 2026, 17 of them for more than 14 days, and Public Works has not responded on clause 10 (Needs decision)
3. Clause 7 is a "should" duty: a reserve of 1.5 times US$1,520,000 means a one-off top-up of US$760,000, and control CTL-21 is inactive (Needs decision)
4. Public Works says 94% of repairs met 30 days, but the work order export shows 463 of 526 (88.0%) and only 302 (57.4%) within 14 days. Control CTL-14 failed on 15 March 2026 and audit action PA-26-05 is overdue since 31 October 2026 (Conflict)
5. The second inspection cycle for clause 3 (US$285,200 a year) is planned for 1 September 2027, 62 days after the clause commences (Late)
6. Clause 6 caps a claim at US$500,000 against US$250,000 in section 41. Up to US$111,000 a year on five years (US$131,667 on three) is an upper bound until the City Attorney advises (Question for Legal)
7. The public register for clause 5 has no owner, the Chief Information Officer has not agreed to own it, the set-up (US$85,000) falls in FY2027 with no budget and quotation Q-2610-044 expires on Friday 4 December 2026 (Gap)
8. Litware Insurance Pool (about 8%, about US$128,000 a year) and Fabrikam Civil Contractors (10 to 15%, US$76,960 to US$115,440 a year) give no workings, so their figures are reported and not used (Unsupported)
9. Clause 9 needs records within 10 working days: the request log shows 2 of 12 requests within 10 days, control CTL-33 was last tested on 14 August 2025 and the plan lands one day before commencement (At risk)
10. Public Works looks on budget for FY2027 (US$400 over in total), but the high-risk defect repairs line is US$20,400 over, offset by crews and vehicles US$20,000 under (Watch)
11. Clause 8 needs no change: the return is already filed by 31 July (the 2026 return on 28 July) and control CTL-30 passed (No change)
12. The claims figures agree across sources: the three-year average of US$1,520,000 is recomputed (the 2026 part year left out) and the claims register totals for 2021 to 2025 match (Pass)

## What it gives back

- Impact brief with sources: What the bill does clause by clause, what the amendments changed and the cost by fiscal year, with every finding cited. Document.
- Fiscal estimate workings: Opens on a one-page summary with the bridge from the earlier estimate, then the costing input by input. Workbook.
- Questions for the policy team: The decisions the files cannot settle, with the date each is needed and who answers. In the brief and the workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
