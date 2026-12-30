# Packaged skill: prepare-decision-briefing-pack

Scenario page: "Help me build a decision briefing pack" (Public sector; Ministerial and board briefing officer).

## SKILL.md

````markdown
---
name: prepare-decision-briefing-pack
description: |
  Prepares a decision briefing pack in the house template for a ministerial or board briefing officer. Reads the
  departmental submissions, the requesting branch's forecast and ledger actuals, the delegations, the act and the
  decision register, earlier briefings, stakeholder mail and Teams, then checks the funds left, who may approve each
  amount, the legal test, earlier conditions and every figure against its source. Sets out the decision options with
  sources and lists the open questions for departments, each with an owner and a date. Delivers an Excel briefing
  workbook that opens on a visual summary, the briefing pack in Word and a one-page web summary. Use when asked to
  "help me build a decision briefing pack", "prepare the briefing pack for the decision meeting", "draft the
  briefing note in the house template", "set out the decision options with sources" or "which questions do
  departments still need to answer before the decision". Do NOT use for minutes or action logs, for building or
  changing a forecast, or for recording, announcing or sending a decision.
metadata:
  category: writing
  icon: DocumentBulletList
  version: "1.0.0"
---

# Decision briefing pack

## Overview

This skill helps a ministerial or board briefing officer build the pack for a decision meeting. Cowork reads every
source, reconciles and checks the figures, drafts the pack in the house template with a source for every figure and
lists the open questions for departments. The officer stays in charge: they choose the information, departments
answer the questions, and the decider (here the Deputy Minister) decides. Scripts in `scripts/` do every calculation
and build every file, so no figure is typed by hand. This may be the user's first time with Cowork, so be welcoming,
say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- A decision meeting is coming and the submissions from several departments must become one pack by the deadline.
- A request may exceed what the decider can approve, the funds left, or the rules for the fund it draws on.
- An earlier decision set conditions and someone must check whether they were met.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Minutes, action logs or a record of the decision once it is taken.
- Building or changing a forecast. The forecast is evidence for the pack, and the branch owns it.
- Sending the pack, the questions or any reply, or recording a decision in a register. This skill drafts only.

## Quick start

```
User: "Help me build a decision briefing pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/dbp-inputs/
3. Reads every source       dbp.py load, confirm the meeting and the deadline only if the files do not give them
4. Reconciles and checks    dbp.py analyse
5. Drafts with sources      read evidence.md, write the pack part of narrative.json, dbp.py check --part pack
6. Lists open questions     write the rest, dbp.py check, dbp.py build, publish three files, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-decision-briefing-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-decision-briefing-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-decision-briefing-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/dbp-skill/`. The references are in `$D/references/`.
2. Check that `dbp.py`, `dbp_common.py`, `dbp_load.py`, `dbp_analyse.py`, `dbp_check.py`, `dbp_build.py`,
   `make_sample_files.py` and `cwkit.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   source", "Reconciles and checks", "Drafts with sources", "Lists open questions". Move each to in progress and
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
   - "Use the sample files": made-up data for the Contoso Ministry of Transport, a winter funding decision in
     November 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the departmental submissions, the forecast, the policy rules and decision
     register, the earlier briefing and the correspondence about the decision, and show you what I find before I use
     it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/dbp-inputs/

- Sample files: run `python3 working/dbp-skill/dbp.py sample --out working/dbp-inputs`. Tell the user these are 11
  made-up sources for one decision, the winter top-up requests to the Deputy Minister of the Contoso Ministry of
  Transport for the meeting on Wednesday 2 December 2026: the four files on the scenario page and seven more a
  ministry would use (the earlier briefing note, the reserve ledger, a works cost report, the meeting agenda, a
  Teams channel, a resident's message and a draft works plan), plus a guide whose "If Cowork asks" table answers
  anything you would otherwise ask.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/dbp-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose. If they are the four Contoso files from the scenario page, use the page's "If Cowork asks" answers:
  the pack is due on Friday 27 November 2026 and the Deputy Minister decides on Wednesday 2 December 2026 (pass
  `--due 2026-11-27 --meeting 2026-12-02` to load), the house template and the materiality rules are in the policy
  workbook, amounts are in US dollars, thousands, and the user reviews.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads every source (task "Reads every source")

1. Run `python3 working/dbp-skill/dbp.py load --in working/dbp-inputs --work working/dbp-run`.
2. Tell the user in three to five short lines what you found: the decision, the meeting and the pack deadline,
   which file plays which part, the requests and the fund they draw on, anything set aside and why (a draft, a
   guide), personal details withheld, and which optional sources are missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions. The load
   summary lists them under "To confirm with the user":
   - The date of the decision meeting, then re-run load with `--meeting YYYY-MM-DD`.
   - The date the pack is due, then `--due YYYY-MM-DD`.
   - The date to work from, only if no file gives one, then `--as-of YYYY-MM-DD`.
   With the sample files the agenda and the guide settle all three, so do not ask. If a request amount could not be
   read, ask for it and pass `--request "Branch=amount"`. If load stops with exit code 2, the requests, the
   delegations or the decision register are missing: say which and ask for them.

## Step 4: Reconciles and checks (task "Reconciles and checks")

1. Run `python3 working/dbp-skill/dbp.py analyse --work working/dbp-run`.
2. Tell the user in one or two lines what the checks found, for example: "The two requests need US$4,500K and the
   reserve has US$3,950K left. Roads Maintenance's US$3,000K needs the Minister, so two of four options can be
   decided on Wednesday 2 December." The rules and their defaults are in `references/briefing-rules.md`.

## Step 5: Drafts with sources (task "Drafts with sources")

1. Read `working/dbp-run/evidence.md` in full.
2. Copy `narrative_template.json` to `working/dbp-run/narrative.json` and fill the headline, the summary, every
   finding (what, why, action), the seven sections of the house template and the handling of each stakeholder
   message, following `references/writing-the-briefing.md`. In short:
   - Every number comes from evidence.md or analysis.json, never from mental arithmetic. Money as US$3,950K.
   - Every fact cites its sources (S1, S2 and so on). Keep ids, titles, statuses, owners and dates as they are.
   - The recommendation starts with "Proposal:" and names an option the decider can take on the day. The decider
     decides.
   - Where sources disagree, quote both and name who can settle it. A draft that was set aside is never evidence.
   - Never commit the Ministry in a reply, and never say anything was sent, approved or decided by this pack.
   - Personal details are withheld in evidence.md. Never write them. A member of the public is "a resident" with
     the case number.
3. Run `python3 working/dbp-skill/dbp.py check --work working/dbp-run --part pack` and fix everything it lists.

## Step 6: Lists open questions (task "Lists open questions")

1. Add to narrative.json the wording of each open question for departments (the owners and dates are set), five to
   eight questions the decider may ask with suggested answers and sources, the status and a note for each item from
   the earlier briefing, one draft per entry in the template (never sent), the manager note and two or three next
   steps.
2. Run `python3 working/dbp-skill/dbp.py check --work working/dbp-run` and fix everything it lists.
3. Run:
   `python3 working/dbp-skill/dbp.py build --work working/dbp-run --out working/dbp-out --preparer "<user name and role>" --reviewer "<reviewer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Ministerial and board briefing
   officer"). The reviewer is the user unless the files or the user name someone else.
4. Publish the three files in working/dbp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/dbp-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
6. Under the card, write no more than 120 words: what the decider can decide on the day and what stops the rest,
   the proposal, the questions due first and to whom, which file to open first (the workbook opens on its Summary
   sheet, the Word pack is the one to send for review) and that the web page is the one to share with a manager.
   Offer one next step: go through the questions here in the chat, put the drafts in the user's Outlook drafts
   folder when they work on their own data (never send them), or re-run when the answers arrive.

## Output

- **Briefing workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the reserve against
  the requests, the decision options with status colours, the checks and how to read the workbook. Then Decision
  options (cost, funds left, who may approve, decided on the day, Treasury notice date, sources), Findings, Open
  questions, Sources compared (the same point in two sources), Forecast check, Forecast accuracy, Stakeholders,
  Earlier decisions, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Decision briefing pack (Word).** A front page with the status, the key figures, the result in brief, the chart
  and the findings at a glance, then the briefing note in the seven sections of the house template (decision sought,
  background, options, financial position, stakeholders, recommendation, open questions) with a source on every
  figure, then the findings in detail, the questions the decider may ask, the items carried from the earlier
  briefing, the drafts (not sent), how the pack was prepared, the sources and the decision block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the reserve chart,
  the steps, the items for review, how to read the files, the KPI this work supports and a note for a manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post, submit, approve, record or release anything, and never change a source file, a
  register or a forecast. Drafts stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never rely on a draft or superseded document. Say which file was set aside and what it would have changed.
- Never invent a number, a reason, a date or a source. Mark what is not supported and name who can confirm it.
- Never give legal advice of the pack's own. Quote the act, the procedure and Legal Services' view where they exist.
- Privacy: no names, addresses, telephone numbers, health or family details of members of the public, and no
  individual pay. Refer to a resident by case number.
- The pack proposes. The decider decides, within their delegation. Say so.
- Numbers come from the scripts. Do not copy figures from an earlier briefing note.

## Example

**Request:** "Help me build a decision briefing pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): 10 sources read, the draft works plan and the
guide set aside, 17 checks with 4 failed. Roads Maintenance asks US$3,000K and Rail Operations US$1,500K from the
Winter Readiness Reserve, which has US$3,950K left after a US$250K draw on 18 November, so a full approval is
US$550K short and the Finance note of 10 November is out of date. Roads' US$3,000K is above the Deputy Minister's
US$2,500K limit and the Minister is away until Friday 4 December. US$1,180K of it is resurfacing brought forward
from 2027-28, which section 40 does not allow. Option B (Rail in full and Roads less the work brought forward,
US$3,320K, leaving US$630K) and Option C can be decided on Wednesday 2 December. The DR-26-14 conditions were not met,
Fleet fuel for September is US$598K in the forecast and US$684K in the ledger, Winter maintenance materials rose
US$718K with no explanation, and Fabrikam County Council believes US$2,000K was approved. Eight questions go to
five owners, the first due Thursday 26 November 2026.
````

## references/briefing-rules.md

````markdown
# Rules the scripts apply

The scripts read the rules from the user's files where they exist (the materiality rules, the delegations, the act,
the reserve procedure and the house template) and use the defaults below only when a file is missing. Each rule is
shown in the pack with its source, so the reviewer can see what was applied.

## Funds of record

- The funds left come from the reserve ledger when there is one, else from the decision register (the amount set,
  less later draws), else from the Finance note.
- A Finance note that gives a different figure from the register or the ledger, and predates a later draw, is out of
  date. The check fails and the pack quotes both.
- Requests in full that exceed the funds left are a Gap, with the shortfall.

## Who may decide

- Each request is a separate decision. A request above the decider's limit in the delegations needs the authority
  named for amounts above it (here, the Minister).
- When the agenda or Teams says that authority is away on the meeting day, any option that needs it cannot be taken
  on the day. The next meeting of that authority is named when the sources give it.

## The legal test for the reserve

- Work brought forward from a later year is not a weather cost and does not meet the reserve section of the act
  (and the procedure's matching clause). The amount comes from the submission's own words.
- A request for storm or weather damage meets it, subject to evidence. Any other cost is shown as "to confirm".
- A Legal Services view in Teams or mail is quoted where it exists. The pack never gives legal advice of its own.

## Earlier decisions and their conditions

- An open decision in the register whose conditions carry a date and concern a requesting branch is checked: a
  resubmission after the date is late, and a document the conditions ask for must exist and be approved. A draft does
  not count.
- Items from the earlier briefing note's open questions are closed or carried forward from the evidence.

## Forecast evidence (for a request that rests on a forecast)

| Check | Default when no rule is supplied |
|---|---|
| Material movement against the previous version | At least 5% and at least US$250K, or at least US$1,000K |
| Unexplained | The commentary explains less than 80% of a material movement |
| Closed months against the ledger | A difference above US$10K fails. A ledger in US dollars is converted to thousands |
| Recurring miss | The same direction in four of the last six cycles |
| Weak accuracy | Average absolute error above 10% over the last six cycles |
| Break in trend | The remaining months against the same months last year differ by more than 15 points from the last three months against last year, and still do without the last month (a documented one-off) |
| Ties | Every line adds across its months, the lines add to the total, the total equals the approved headline, and the request's figures match the package |

## Options

- A: every request in full. B: the eligible part of each request (the request less the work brought forward).
  C: the requests that are ready now, with the rest deferred to the authority that can decide them. Last: defer all.
- An option can be decided on the day when it is within the decider's limit, within the funds left and passes the
  legal test. The proposal candidate is the option that can be decided on the day and funds the most.
- A Treasury notice falls due a set number of working days after the decision for any amount above the act's
  threshold (here 10 working days and US$1,000K).

## Ranking of findings

What stops a decision on the day comes first: the route (who may decide), the funds, the legal test, reviews that
must happen before funds are released, conditions of earlier decisions, figures that do not tie to the ledger,
unexplained movements, stakeholder claims the record does not support, clashing dates, and supported items last.

## Open questions for departments

- One question for each point the files do not settle, sent to the person the sources name for it.
- Due the working day before the pack is due, so that answers reach the pack, except a review that the sources say
  finishes later (then its own date) and the route to a higher authority (the pack's due date).

## Privacy

- Messages from members of the public are read for what they ask. Names, addresses, telephone numbers, personal mail
  addresses, health and family details are withheld at load and never reach the evidence or the pack.
- The pack refers to such a person as "a resident" with the case number.

## Defaults when a file is missing

- No house template: the standard seven sections (decision sought, background, options, financial position,
  stakeholders, recommendation, open questions).
- No materiality rules: the defaults above, said in the checks.
- No agenda: the meeting and the pack due date are asked once, then passed to load with `--meeting` and `--due`.
````

## references/finding-sources.md

````markdown
# Finding the information for a decision briefing pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a ministry uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Departmental submissions: the requests and the Finance position | "submission", "request", "funding position", "top-up", the reference numbers | Ministerial correspondence and submissions system, the briefing unit's SharePoint library | Required |
| 2 | Delegations and the decision register | "instrument of delegation", "delegation limits", "decision register", "decision log" | Office of the Deputy Minister site, a SharePoint list | Required |
| 3 | The requesting branch's forecast package, previous version, ledger actuals and forecast history | "forecast package", "4+8", "forecast and actuals", "ledger extract" | Finance planning library, exported from the planning system and the ERP | Required for a request that rests on a forecast |
| 4 | Policy: the act's provisions, the reserve or contingency procedure, materiality rules, the house template | "finance act", "procedure FP-", "materiality rules", "briefing template" | Policy library, Finance site | Strongly advised |
| 5 | Stakeholder correspondence | Mail from councils, businesses and residents about the decision | Outlook, the correspondence case system | Strongly advised |
| 6 | The earlier briefing note on the same matter | "BN-", "briefing note", the earlier decision id | Briefing library | Advised (background, open items, house style) |
| 7 | The reserve or fund ledger | "reserve ledger", "cost centre", "funds available" | ERP export on the Finance site | Advised (funds of record) |
| 8 | Works or cost reports behind the other requests | "cost report", "work orders", "invoices" | Asset and works management system exports | Advised |
| 9 | The meeting agenda and the decider's diary | "agenda", "decision meeting", "papers due" | Deputy Minister's office site, Outlook calendar | Advised |
| 10 | Teams messages about the decision | The coordination channel for the matter | Teams | Advised |

## How to search

1. Fix the decision first: the meeting date, the pack deadline and the decision ids or briefing references named in
   the request.
2. Files: use the Microsoft 365 search tool with the subject and the month, for example "winter top-up request
   November 2026", "decision register", "instrument of delegation", "forecast package 4+8 Roads Maintenance",
   "briefing note BN-26-041", "decision meeting agenda 2 December 2026". Prefer the newest approved file of each kind.
   Drafts, copies marked "v0.x" or "DRAFT" and personal copies are set aside unless nothing else exists, and then say
   so.
3. Mail: read mail about the decision from the date of the first submission to today (search words: the subject,
   the fund, the branch names, the decision ids, "approval in principle"). Read each message in full.
4. Teams: read the coordination channel or chats for the same window.
5. Download each file into working/dbp-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each mail as an .eml file, or write one Word or text file for mail and one for Teams messages in
working/dbp-inputs/.

stakeholder-mail.txt, one block per message, under a heading line such as "Mail 2: Fabrikam County Council":

```
From: Mayor of Fabrikam County (mayor@fabrikam.com)
To: Deputy Minister (deputy.minister@contoso.com)
Sent: Thursday 12 November 2026 09:05
Subject: Northern corridor winter readiness
<the message body, as written>
```

teams-channel.txt, one line per message:

```
[Fri 20 Nov 2026 14:30] Megan Bowen (Chief of staff to the Deputy Minister): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the pack quotes it. Personal details in messages from
members of the public are found and kept out of the outputs by the scripts.

## If something is missing

| Missing | What to do |
|---|---|
| The submissions, the delegations or the decision register | Stop. There is no decision to brief or no way to say who decides. Ask for them. |
| The forecast behind a request | Carry on. The financial position rests on the submission alone, and the pack says so. |
| The reserve ledger | Carry on with the register and the Finance note, and say which figure was used. |
| The agenda | Ask for the meeting date and the pack deadline once, then pass `--meeting` and `--due` to load. |
| Correspondence | Carry on. The stakeholders section says no messages were supplied. |
| The house template | Use the standard seven sections in briefing-rules.md and say so. |
````

## references/writing-the-briefing.md

````markdown
# Writing narrative.json for the decision briefing pack

Start from working/dbp-run/narrative_template.json and save the result as working/dbp-run/narrative.json. Read
evidence.md in full first. It holds the decision, the funds, the requests, the options, every finding with its
facts and quotes, the forecast check, the stakeholders, the earlier decisions, the open questions and the drafts to
write, each with its source ids. The scripts have already decided every figure, status, option, owner and date.
You write the words.

## Rules

- Take every number from evidence.md or analysis.json. If you need a new figure, compute it with Python and check
  that it appears in the evidence. Never do arithmetic in your head. The quickest way is a short Python script that
  loads the template, fills it with your wording and saves narrative.json.
- Cite every fact as [S1] or [S2, S9], with the source ids from evidence.md. A quote from mail or Teams cites the
  export it came from.
- Keep every id, title, status, owner and due date from the template as it is. The check fails if you change them.
- Write for the decider, who reads the first page in two minutes: the point first, short sentences, a date and an
  owner on every action. No adjectives such as "significant" without a number.
- Formal British English, full sentences, no contractions, no semicolons, no Markdown. Dates as "Wednesday
  2 December 2026". Money as "US$3,950K" (the pack is in US dollars, thousands). Percentages as "13.7%".
- Say plainly where two sources disagree and who can settle it. Never pick a winner the evidence does not support.
- A draft, a superseded file or a guide is set aside. Do not use its content except to say what it would change and
  that it needs confirming.
- Never say that anything was sent, approved, agreed, decided, released or paid by this pack. Earlier decisions are
  named by their register id ("DR-26-14 was an approval in principle"). Drafts are drafts. The decider decides.
- Never commit the Ministry: no "guarantee", "promise", "we will ensure" or "assure you", also in replies to
  stakeholders. A reply may say when a decision is expected and what the record says.
- Privacy: evidence.md shows personal details as [withheld]. Never write them or guess them. Refer to a member of the
  public as "a resident" with the case number, and give no health or family detail. Staff by name and role, as the
  sources give them. No individual pay.

## Statuses (set by the scripts, explained by you)

| Status | Meaning in this pack |
|---|---|
| Needs decision | A route or choice only a person with authority can settle. Name who and by when. |
| Gap | Something the decision needs is missing: funds, a review, a document. Say what and who supplies it. |
| Not met | A legal or policy test fails. Quote the rule and the figure. |
| Late | A condition or deadline has passed. Say by how long and what it blocks. |
| Conflict | Two sources disagree on the same figure. Give both figures and who settles it. |
| Unsupported | A claim or movement with no evidence behind it. Give the figures and the rule. |
| At risk | A date that may be missed or clash. Name the date and what is needed. |
| Supported, Partly supported | The evidence covers the item, in full or in part. Say how much. |

Options carry their own statuses: "Proposal, with conditions", "Needs the Minister", "Defers one request", "Defers all
requests". Only an option the decider can take on the day may be proposed.

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most 240 characters: what the decider can decide on the day, and the main reason the rest cannot be decided. |
| summary | Two to four sentences, at most 100 words: the requests against the funds, what stops a full approval, the proposal, and what must be answered first. Cite each fact. |
| findings[].what | Two or three sentences with the facts, the figures and the citations. |
| findings[].why | One sentence on why it matters for the decision on the day. |
| findings[].action | One sentence, at most 25 words: who does what, by when. Use the owner from the template. |
| sections.decision_sought | One sentence (two at most): what the decider is asked to decide and by when, with the date. |
| sections.background | One or two paragraphs: the earlier decisions with their ids and briefing references, and what is still open. |
| sections.options | One or two paragraphs that walk through the options in the table: cost, funds left, who may approve, what stops each. Do not repeat the whole table. |
| sections.financial_position | Two or three paragraphs: the requesting branch's forecast against budget, what the checks found (ledger difference, unexplained movement, accuracy), then the funds left. |
| sections.stakeholders | One paragraph: who has written, what they ask and the one point the decider must know, for example a claim the record does not support. |
| sections.recommendation | First paragraph starts with "Proposal:" and names one option, for example "Proposal: Option B, ...", with the reason. Then two to four conditions or next steps, one per item. |
| sections.open_questions | One or two sentences that introduce the table: how many questions, to whom and the first due date. |
| stakeholders[].handling | One or two sentences per message: how the office should handle it and when. No commitment on the Ministry's behalf. |
| open_questions[].question | One question per id, ending with a question mark, at most 230 characters, quoting the figure that makes it necessary. |
| questions[] | Five to eight questions the decider may ask at the meeting. q is the question, answer is what the sources say, with citations, and sources lists the ids. Cover each Needs decision, Gap, Not met and Late finding, and the cost of deferring. |
| open_items[] | Each item from the earlier briefing, wording kept: status Closed or Carried forward (the template suggests one from the evidence) and a short note with a citation. |
| drafts[] | One message per draft in the template, from the preparer: to, cc, subject, body and purpose. Ask for specific answers by the dates in the pack, quote the fact that makes each one necessary, at most 220 words. A reply to an outside party states the record and when a decision is expected, and commits to nothing. Bodies may use line breaks. They are never sent. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |
| next_steps | Two or three steps to run the pack before every decision meeting (the last one asks the Copilot administrator for capacity). |

## Example (one finding and the proposal, from a different decision)

```json
{"id": "F2", "title": "The requests need US$2,900K but the contingency has US$2,400K left",
 "status": "Gap",
 "what": "Ports and Freight asks US$1,700K and Corporate Services US$1,200K, US$2,900K in all [S1]. The register shows US$2,400K left after DR-26-07 drew US$600K on 3 March [S3, S6]. The Finance note of 25 February still gives US$3,000K and is out of date [S1].",
 "why": "No option can cost more than the funds of record, so a full approval cannot be taken on the day.",
 "action": "Adele Vance to confirm the funds left by 12:00 on Thursday 12 March 2026."}
```

```json
"recommendation": ["Proposal: Option B, approve the eligible part of each request (US$2,150K), which the Deputy Minister can decide on the day and which leaves US$250K in the contingency [S1, S3, S6].",
                   "Release the funds only after Finance has reviewed the forecast, as clause 4.2 requires [S3].",
                   "Ask Ports and Freight to re-phase the work brought forward within its own budget [S1]."]
```

Then run `python3 working/dbp-skill/dbp.py check --work working/dbp-run` (with `--part pack` in step 5) and fix
everything it lists.
````

## Its scripts (8): scripts/cwkit.py, scripts/dbp.py, scripts/dbp_analyse.py, scripts/dbp_build.py, scripts/dbp_check.py, scripts/dbp_common.py, scripts/dbp_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Roads Maintenance asks US$3,000K, above the Deputy Minister's US$2,500K limit for the reserve, and the Minister is away from 30 November to 4 December (next Minister's meeting 9 December) (Needs decision)
2. The requests need US$4,500K but the reserve has US$3,950K left. The Finance note of 10 November (US$4,200K, nothing drawn) predates the US$250K draw under DR-26-21 on 18 November (Gap, and the funds check fails)
3. US$1,180K of the Roads request is northern corridor resurfacing brought forward from 2027-28, which section 40 of the act and clause 12.2 of the reserve procedure exclude (Not met)
4. Finance has not reviewed the Roads forecast, which clause 12.3 requires before a draw above US$1,000K, and cannot finish before Tuesday 1 December (Gap)
5. The conditions of DR-26-14 (approval in principle of US$2,000K) were not met: the resubmission came six days after 30 October and there is no approved winter works plan (Late)
6. The only works plan in the folder is draft v0.2, not approved by the Branch Director (Set aside, check warning)
7. Fleet fuel and repairs for September is US$598K in the forecast and US$684K in the ledger, so the overrun is US$3,069K rather than US$2,983K (Conflict, and the ledger check fails)
8. Winter maintenance materials rose US$718K with no explanation and was forecast too low in each of the last six months (25.8% average error). US$1,063K of the US$2,813K rise has no explanation (Unsupported)
9. Fabrikam County Council believes US$2,000K was approved in September, and its newsletter repeats it, while DR-26-14 was an approval in principle (Unsupported)
10. The northern corridor works have no dates, and Wide World Importers asks for no lane closures from 7 to 23 December (At risk)
11. A resident's message (case CORR-2026-4471) holds a name, an address, a telephone number and health and family details (Withheld, privacy check passes)
12. Clean passes: the Rail Operations US$1,500K meets section 40, is within the limit and is covered by invoices of US$1,465K and US$35K on order. The overtime rise of US$570K is fully explained and the forecast headline of US$85,883K matches the approved version (Supported, Pass)

## What it gives back

- Briefing pack in the house template: The seven sections from the decision sought to the open questions, with a source on every figure and an approval block. Document.
- Decision options and open questions: Opens on a one-page summary of each option against the reserve, then the options with sources and the questions for departments, each with an owner and a date. Workbook.
- What Cowork did: A one-page summary of the run and the KPI it supports, to share with a manager. Web page.
