# Packaged skill: draft-paper

Scenario page: "Help me get my board and committee papers right the first time" (Financial services; Board and committee paper author).

## SKILL.md

````markdown
---
name: draft-paper
description: |
  Drafts a board or committee paper in the house template from the author's own evidence, front sheet first, and
  checks it against the house paper standard: every front sheet field, the rules, sign-offs and the versions they
  cover, deadlines, earlier decisions and their conditions, the risk appetite position, declared interests and
  personal data. Lists the questions a reviewer will ask, with suggested answers. Delivers an Excel standards check
  that opens on a visual summary, the draft paper in Word and a one-page web summary. Use when asked to "help me get
  my board and committee papers right the first time", "draft the paper", "draft this in the house template",
  "check my committee paper against the paper standard" or "what will the Corporate Secretary send back?". Do NOT use
  for choosing the forum or route of a new commission, for minutes or action logs, or to submit, circulate or
  approve a paper.
metadata:
  category: writing
  icon: DocumentEdit
  version: "1.0.0"
---

# Board and committee paper, right first time

## Overview

This skill helps a board or committee paper author get a paper through the Corporate Secretary's office the first
time. Cowork reads the house paper standard, drafts the paper in the template, front sheet first, checks it against
every requirement and lists the questions a reviewer will ask. The author stays in charge: they choose the
information, reviewers sign the version, the sponsor signs last and the Corporate Secretary decides whether the
paper goes forward. Scripts in `scripts/` do every calculation and build every file, so no figure is typed by hand.
This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence
at each step, and keep messages short.

## When to use

- A paper is on the forward agenda and the author needs a draft that meets the house standard.
- An earlier draft exists and the author wants to know what the Corporate Secretary would send back.
- An offer, a figure or a sign-off changed and the paper must be brought up to date before the deadline.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A new commission whose forum, route or paper type is still open. Settle the route first.
- Minutes, action logs, committee packs or chair reports. They follow their own templates.
- Submitting, circulating, signing or approving a paper. The skill drafts and checks only.

## Quick start

```
User: "Help me get my board and committee papers right the first time"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/paper-inputs/
3. Reads the standard          paper.py load, then paper.py analyse
4. Drafts in the template      read evidence.md, write the paper part of narrative.json
5. Checks completeness         paper.py check --stage paper, report the standards check
6. Lists reviewer questions    write the review part, paper.py check, paper.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/draft-paper; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/draft-paper 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name draft-paper 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/paper-skill/`. The references are in `$D/references/`.
2. Check that `paper.py`, `paper_load.py`, `paper_analyse.py`, `paper_check.py`, `paper_build.py`, `paper_common.py`,
   `make_sample_files.py` and `cwkit.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   standard", "Drafts in the template", "Checks completeness", "Lists reviewer questions". Move each to in progress
   and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only that last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", "Which information should I use?"):
   - "Use the sample files": made-up data for Contoso Financial Services, committee cycle of November and December
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the paper standard, the forward agenda, the minutes, the evidence and
     sign-offs for your paper, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/paper-inputs/

- Sample files: run `python3 working/paper-skill/paper.py sample --out working/paper-inputs`. Tell the user these
  are 14 made-up sources for one paper, the Fabrikam hosting renewal for the Board Risk Committee of Thursday
  3 December 2026: the four files on the scenario page and ten more a firm would use (an older standard, the
  incident export, the risk appetite dashboard, the outsourcing register, the register of interests, a Teams channel
  and four mails), plus a guide whose "If Cowork asks" table answers anything you would otherwise ask.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/paper-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. If they are the four Contoso files from the scenario page, use the page's "If Cowork asks"
  answers: Board Risk Committee on 3 December 2026, for approval, sponsored by the Chief Operating Officer, Word in
  the house template, date to work from Monday 16 November 2026 (pass `--as-of 2026-11-16` to load), and the
  Corporate Secretary decides.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads the standard (task "Reads the standard")

1. Run `python3 working/paper-skill/paper.py load --in working/paper-inputs --work working/paper-run`.
2. Tell the user in three to five short lines what you found: the standard used and anything set aside (an older
   version, a guide), the paper on the forward agenda (forum, meeting, item, paper type, sponsor), the earlier draft
   if any, the date to work from, and what is missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions, then re-run
   load with the answers:
   - The paper, when the agenda has several and no draft names one: `--title "<agenda item>"`, `--forum`,
     `--meeting YYYY-MM-DD`.
   - The date to work from, only when load says it assumed today and the files are dated well before today:
     `--as-of YYYY-MM-DD`. Deadlines are counted from it.
   - The paper type, the sponsor or the author, only when no file names them: `--type`, `--sponsor`, `--author`.
   If load ends with exit code 2, the standard, the calendar or the meeting is missing. Stop, say what is needed
   and wait. Never draft from memory of an old template.
4. Run `python3 working/paper-skill/paper.py analyse --work working/paper-run`. Tell the user in one or two lines
   what it found, for example: "Draft v2 meets 11 of 36 requirements. The figures in the recommendation come from a
   superseded offer and none of the four sign-offs covers the current version."

## Step 4: Drafts in the template (task "Drafts in the template")

1. Read `working/paper-run/evidence.md` in full.
2. Write `working/paper-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-paper.md`. In this step fill only the `paper` part:
   - The decision requested: one sentence in the standard wording for the paper type, matching the recommendation.
   - Each section in the house order, leading with its conclusion, every fact cited [S1], [S2] and so on, and every
     term listed under "Must cover" in evidence.md.
   - A mitigation and an owner for every risk.
   The scripts fill the rest of the front sheet and add the tables. Every number comes from evidence.md or a Python
   calculation, never from the earlier draft or from mental arithmetic.

## Step 5: Checks completeness (task "Checks completeness")

1. Run `python3 working/paper-skill/paper.py check --work working/paper-run --stage paper` and fix everything it
   lists, until it passes.
2. Tell the user in two or three lines where the paper stands, from the standards check in analysis.json: how many
   requirements the new draft meets against the earlier draft, what must be fixed before submission and who acts,
   and the business days left before the paper deadline. Statuses come from the scripts. Do not change them.

## Step 6: Lists reviewer questions (task "Lists reviewer questions")

1. Fill the `review` part of narrative.json, following the writing guide: the headline, two to four summary
   sentences, why each finding matters and what to do, six to nine questions a reviewer is likely to ask with
   suggested answers and sources, one draft message for each person the template lists (never sent), and the
   manager note.
2. Run `python3 working/paper-skill/paper.py check --work working/paper-run` and fix everything it lists.
3. Run:
   `python3 working/paper-skill/paper.py build --work working/paper-run --out working/paper-out --preparer "<user name and role>" --reviewer "<Corporate Secretary, if named>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Paper author"). The reviewer is
   the Corporate Secretary named in the files, else leave it empty.
4. Publish the three files in working/paper-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/paper-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: where the paper stands in one sentence, what must be fixed and who
   acts, which file to open first (the workbook opens on its Summary sheet, the document holds the paper), and that
   the web page is the one to share with a manager. Offer one next step, such as putting the drafts in the user's
   Outlook drafts folder (only on their own data, and never sent) or running the check again when a sign-off
   arrives.

## Output

- **Standards check workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the
  requirements met by the earlier draft and the new one, the items for review with status colours, the checks, and
  how to read the workbook with links to every sheet. Then Standards check, Findings, Front sheet, Sign-offs,
  Timetable, Prior decisions, Service levels, Costs, Market check, Risk appetite, Changes from the earlier draft,
  Checks, Questions and open items, Drafts (not sent) and Sources. Sheets appear only when their evidence exists.
- **Draft paper (Word).** The result in brief, then the paper in the house template (front sheet, the body in the
  standard's order with its tables, and the source list), the standards check, the findings, the reviewer questions
  with suggested answers, open items, drafts (not sent), how it was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, what Cowork did step
  by step, the items for review, how to read the files, the KPI this work moves and a note for a manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, submit, circulate, sign or approve a paper, never send a message and never change a source
  file. Drafts to other people stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Always use the current paper standard. Set aside an older version and say which one.
- Never use a figure from a superseded offer or an earlier draft as current. An earlier draft is compared, never
  used as evidence.
- Never invent a figure, a date, a sign-off, a decision or a source. Write "Not stated", say why and name who can
  confirm it.
- Show both figures when two sources disagree, and say which the paper relies on.
- No personal data: never describe a customer or employee as an individual, or their health or circumstances. Use
  counts. Customers appear as initials or IDs only in working notes, never in the paper.
- Declare every interest of a forum member that touches the parties to the paper. The Chair decides how it is
  managed.
- The paper is a draft until reviewers sign the version, the sponsor signs last and the Corporate Secretary decides
  that it goes forward. Say so.

## Example

**Request:** "Help me get my board and committee papers right the first time" with the sample files.

**Result** (check values for the sample, never copy them into a paper): the paper renews the Fabrikam digital
channels hosting contract for the Board Risk Committee of Thursday 3 December 2026 at US$14.4 million over three
years. Draft v2 met 11 of 36 requirements and the new draft meets 24. Draft v2 quoted US$15.0 million from the
superseded offer of 28 October. None of the four sign-offs covers the new version: Finance signed before v2 existed
and reviewed v1, Legal has not replied and Conduct was not asked. Fabrikam reports 99.82% availability for the third
quarter, while Contoso's records show 99.64% after an outage logged as maintenance. Three risk appetite measures are
outside appetite, Kat Larsson's interest in Northwind Traders must be declared, and the 2023 re-tender condition
needs the sponsor's decision. The paper is due on Thursday 19 November, three business days away.
````

## references/finding-sources.md

````markdown
# Finding the information for a board or committee paper

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large firm uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | House paper standard and template (front sheet fields, paper types, body order, rules, page limits, lead times, reserved matters, delegated authority) | "paper standard", "paper template", "governance standard", "board paper guidance", "front sheet" | The Corporate Secretary's governance library in SharePoint | Required |
| 2 | Committee calendar and forward agenda | "forward agenda", "committee calendar", "board calendar", "call for papers" | Board portal export or the Corporate Secretary's site | Required |
| 3 | The commission and the sponsor's instruction | Mail from the Corporate Secretary's office or the sponsor, "action", "paper for the <meeting>" | Outlook | Advised |
| 4 | Minutes extracts, action log and earlier decisions on the matter | "minutes", "action log", "matters arising", the matter name | Board portal (read only) or its SharePoint export | Advised (prior consideration, conditions, open actions) |
| 5 | The author's notes and earlier drafts | "draft v1", "draft v2", the paper title | The author's OneDrive | Advised (compared, never used as evidence) |
| 6 | Supporting data: costs, offers, contract terms | "offer", "proposal", "contract", "fees", "business case" | Finance ledger extract, procurement workspace, the team site | Required when the paper asks for money |
| 7 | Service and performance data, and the firm's own records to test it | "service report", "SLA", "incident export", "major incident review" | Vendor management folder, IT service management tool export | Advised |
| 8 | Market check or tender results | "price check", "tender", "RFP responses", "benchmark" | Procurement | Advised |
| 9 | Risk appetite measures and impact tolerances | "risk appetite dashboard", "risk appetite statement", "impact tolerance" | GRC system export, the Chief Risk Officer's site | Advised (needed for the position) |
| 10 | Outsourcing or third-party register | "critical outsourcing register", "third-party register" | Third-party risk management system export | Advised for supplier papers |
| 11 | Register of interests | "register of interests", "declarations of interest" | Board portal export | Advised (needed for conflicts) |
| 12 | Sign-off register and sign-off mails | "sign-off", "review of the paper", "content to proceed" | The author's tracker, Outlook | Required |
| 13 | Teams messages about the paper | The paper's channel or chat | Teams | Optional, used as corroboration |

## How to search

1. Fix the paper first: the forum, the meeting date and the title, from the user's request or the forward agenda.
2. Files: use the Microsoft 365 search tool with the forum and the matter, for example "paper standard",
   "forward agenda <forum>", "minutes <forum>", "<matter> offer", "<matter> sign-off", "risk appetite dashboard",
   "register of interests". Prefer the newest approved version of each. Note any older version you find, because
   it must be set aside rather than used.
3. Mail: find the commission, the call for papers, the sponsor's instruction and every sign-off reply for the matter
   since the commission. Read each in full.
4. Teams: read the channel or chat where the paper is discussed, for the same window.
5. Download each file into working/paper-inputs/ with the file tool. Keep the original file names. Save each mail
   as an .eml file where the tool allows it.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

When mail cannot be saved as .eml, write one text file per message in working/paper-inputs/:

```
From: Diego Siciliani <diego.siciliani@contoso.com>
To: Avery R. <avery.r@contoso.com>
Date: Monday 9 November 2026 18:05
Subject: RE: Hosting renewal paper: finance review

<the message body, as written>
```

Write Teams messages to one text file, one line per message:

```
[Mon 9 Nov 2026 16:40] Aaron Reid (Head of Technology Service Management): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the checks quote it.

## If something is missing

| Missing | What to do |
|---|---|
| Paper standard | Stop. Ask for the current standard. Never draft from memory of an old template. |
| Calendar or forward agenda, and no meeting date | Stop and ask for the forum and the meeting date. |
| Earlier draft | Carry on: the paper is drafted from the evidence and notes, and there is no draft-against-draft comparison. |
| Minutes | Prior consideration says Not stated, and the Corporate Secretary's office is named to confirm it. |
| Sign-off register | Sign-offs show as Not stated, and the drafts ask each function for its sign-off. |
| Risk appetite dashboard | The position says Not stated, and the Chief Risk Officer's office is named to confirm it. |
| Register of interests | Conflicts say "None found in the minutes supplied", marked Not checked. |
| Own incident records | The provider's figures are used as reported, and the check says so. |
````

## references/paper-standard-defaults.md

````markdown
# Defaults used when the house standard is silent

The skill always works from the user's own paper standard. Where that standard does not say something the checks
need, the scripts use the defaults below and name each default in the run, so the author can check it against the
house rules. They are typical of large financial services firms and are made up for this skill.

## Front sheet fields

Title, Forum and date, Sponsor, Author, Paper type, Decision requested, Prior consideration, Sign-offs, Risk appetite
position, Conflicts of interest, Length.

## Paper types and the wording of the decision requested

| Paper type | Wording |
|---|---|
| For decision | The Committee is asked to decide ... |
| For approval | The Committee is asked to approve ... |
| For discussion | The Committee is asked to discuss ... |
| For noting | The Committee is asked to note ... |
| Regulatory submission | The Committee is asked to approve the submission of ... |
| Update | The Committee is asked to note the update on ... |

## Body order

Recommendation, Background, Analysis, Options considered, Risks and mitigations, Financial and customer impact, Next
steps, then the appendices and a source list.

## Page limits and lead times

- Page limit, excluding appendices: 6 pages for the Board, 8 for a committee or the Executive Committee.
- Lead times in business days before the meeting (Monday to Friday): second-line reviews signed 17, sponsor sign-off
  12, final paper to the Corporate Secretary's office 10, pack issued 5.

## Sign-offs

Risk, finance, legal and conduct for every paper to the Board or a Board committee, each dated on or after the
version it covers, then the sponsor last. A sign-off is given again when the figures, the decision requested or the
risk appetite position change after it.

## Checks the scripts apply whatever the standard says

- A figure from a superseded offer, standard or version is never used as current.
- Every figure has a source, and the same figure agrees wherever it appears.
- A provider's own report is compared with the firm's records where both exist.
- Earlier decisions on the matter are traced with their conditions and actions.
- Declared interests of forum members are checked against the parties named in the paper.
- No customer or employee is described as an individual. Counts are used.
- A document past its review date (for example a delegated authority schedule) is not relied on without saying so.
````

## references/writing-the-paper.md

````markdown
# Writing narrative.json: the paper and the review

Start from `working/paper-run/narrative_template.json` and save the result as `working/paper-run/narrative.json`.
Read `evidence.md` in full first. It lists the paper, the house standard, the timetable, the facts for each section
with their source ids, the findings, what to leave out, the reviewer question topics, the drafts to write and the
terms each section must mention.

You write in two stages, and the check runs after each:

1. The paper (task "Drafts in the template"): `paper.decision_requested`, the paragraphs of every section in
   `paper.sections`, and the mitigation of every risk in `paper.risks`. Then run
   `python3 working/paper-skill/paper.py check --work working/paper-run --stage paper`.
2. The review (task "Lists reviewer questions"): `review.headline`, `review.summary`, why and action for every
   finding, six to nine questions with answers, the drafts and the manager note. Then run the check without
   `--stage`.

The scripts fill the rest of the front sheet (title, forum, sponsor, author, type, prior consideration, sign-offs,
risk appetite position, conflicts and length) and add the tables (service levels, market check, options, costs, key
dates and the risk table). Do not repeat a table in prose. Refer to it ("as the table shows").

## Rules for every text

- Take every number from evidence.md, exactly as written there (US$14.4 million, 99.82%, 490 complaints). When you
  need a new figure, compute it with Python from analysis.json. Never do arithmetic in your head.
- Cite every fact with its source id in square brackets after the sentence: `[S4]` or `[S3, S7]`.
- The earlier draft is never evidence. Use it only to see what has changed. Never copy its figures.
- Never use a figure from a superseded offer, standard or version, except in a sentence that says it was replaced
  ("Fabrikam's revised offer of 9 November reduced year three from US$5.7 million to US$5.1 million").
- Never describe an individual customer or employee, their age, health or circumstances. Use counts (complaints,
  customers in vulnerable circumstances, redress). Staff appear by name and role only where the paper needs them.
- Formal British English, full sentences, no contractions, no semicolons, no Markdown. Plain words: say "fell" and
  "rose" rather than "deteriorated" or "spiked". No adjective such as "significant" without a number.
- Define an acronym the first time you use it, in brackets after the words ("service level agreement (SLA)"), or
  avoid it. Register ids such as CO-07 and incident numbers are fine.
- Lead each section with its conclusion, then the evidence. Keep the alternatives, the uncertainty and the
  trade-offs: never remove a weakness to make the case look stronger.
- Where two sources disagree, give both figures, both sources and which one the paper relies on and why.
- Stay within the page limit. For a committee paper of 8 pages, the seven body sections together run to about
  1,400 to 1,900 words. The check estimates the length.

## The decision requested

One sentence that can be minuted, in the wording of the paper type from the standard (for approval: "The Committee
is asked to approve ..."). It names what is approved, the counterparty, the start date, the term and the total from
the current offer, and any condition the Committee is asked to set aside or vary. It must match the Recommendation.

Example (another paper): "The Committee is asked to approve revised commercial lending limits for three sectors
from 1 January 2027, keeping total exposure within the risk appetite limit of US$4.2 billion."

## The sections

| Section | What it says |
|---|---|
| Recommendation | The ask in one or two sentences, the total and the term, why, and the date by which the Committee must decide. Name any condition of an earlier decision that is not met and what the Committee is asked to do about it. |
| Background | The service and its register entry, the current contract, the authority basis (the reserved matter in the terms of reference) and each earlier decision with its condition or action, in date order. |
| Analysis | The evidence the Committee asked for: the service level trend quarter by quarter (the table follows), where the provider's report and your own records disagree and which the paper relies on, the market check on a like-for-like basis (fee plus one-off costs, indicative or tendered), and the position on any condition such as a re-tender. |
| Options considered | Each option with its cost and what it means for the service, including do nothing and the consequence of not approving. Say which option is recommended and why. An option without a price says so. |
| Risks and mitigations | One or two sentences that introduce the risk table and state the risk appetite position. The risks themselves go in `paper.risks`: keep the suggested risks, write a mitigation for each and name the owner. |
| Financial and customer impact | The fee against the current term, recurring and one-off amounts apart, the change in the annual run rate, and the customer impact in counts. Say whether the conduct sign-off has been given. |
| Next steps | What happens after approval, with dates (notice, start of the new term), and the sign-offs and decisions still needed before submission. |

## The review

| Field | Content |
|---|---|
| `headline` | One sentence, at most 300 characters: where the paper stands and what it still needs before it can go forward. |
| `summary` | Two to four sentences: what the new draft fixes, what is still open and who must act, and the deadline. |
| `findings[].why` | One or two sentences: why it matters to the Corporate Secretary or the Committee (the paper would be returned, a decision would rest on a wrong figure, a member could not take part). |
| `findings[].action` | One or two sentences: what to do, who does it and by when. For a Met or Resolved finding, say what keeps it that way. |
| `questions` | Six to nine questions a Committee member or the Corporate Secretary is likely to ask, with a suggested answer from the evidence and its sources. Cover every finding that is Not met, Conflict, Needs decision, At risk, Unsupported or Not checked, and the topics listed in evidence.md (the terms of the offer, the market check, the exit plan, what happens if the Committee does not approve). |
| `drafts` | One message to each person in the template's drafts: a clear ask, the facts they need, a date, and the author's first name at the end. Short and polite. They are drafts: never say anything was sent. |
| `manager_note` | Four or five sentences in the user's voice: what Cowork did, where the paper stands, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never put money on time saved. |

Statuses are set by the scripts. Do not change them, even when you think they are wrong: say so in `why` instead.

## Example (one section and one finding, from a different paper)

```json
{"heading": "Analysis", "paragraphs": ["Exposure stays within appetite under the revised limits. On the October data, total commercial exposure would be US$3.9 billion against the US$4.2 billion limit, with real estate the closest to its sector limit at 92% [S3, S5].", "The sector limit for real estate differs between the risk appetite statement (US$1.1 billion) and the credit policy (US$1.2 billion). This paper uses the risk appetite statement, which the Board approved more recently [S5, S6]."]}
```

```json
{"id": "F2", "why": "Without the conduct review the Corporate Secretary returns the paper and the decision moves to the March meeting.", "action": "Ask Mona Kane, Head of Conduct Risk, to review the customer impact section and sign this version by Tuesday 17 November."}
```
````

## Its scripts (8): scripts/cwkit.py, scripts/make_sample_files.py, scripts/paper.py, scripts/paper_analyse.py, scripts/paper_build.py, scripts/paper_check.py, scripts/paper_common.py, scripts/paper_load.py

## What a good run on its sample files finds

1. None of the four second-line sign-offs is current for the new version. Risk signed v2 on 10 November on the basis that the final paper shows the full service level trend. Finance signed on 9 November against "v2", which is dated 10 November, and the Finance Director's mail shows the review covered v1 with the superseded figures. Legal has not replied to the request of 11 November and Conduct was not asked (Not met)
2. Fabrikam reports 99.82% availability and 3 priority 1 incidents for Q3 2026. Contoso's incident records show 99.64% and 4, because the 235-minute outage of 12 September (INC0113745) was logged as planned maintenance with no approved change. On Contoso's measure the service credit band is US$300 thousand against US$120 thousand received (Conflict)
3. Draft v2 says "Within appetite" with no reference. The Q3 2026 risk appetite dashboard has OR-03 (availability 99.64% against at least 99.90%), TP-02 (exit plans tested 88.9% against 100%) and CD-01 (1.9 complaints per 1,000 digital customers against at most 1.5) outside appetite, within tolerance (Conflict)
4. The 2023 approval (minute 5.2) required a re-tender at renewal. Northwind Traders and Adventure Works gave indicative price checks on 30 October, which are not tenders, and draft v2 leaves the condition out. The sponsor decides what the Committee is asked (Needs decision)
5. Kat Larsson, a member of the Committee, declared a paid non-executive directorship of Northwind Traders, which gave one of the price checks. Draft v2 says "None declared". The Chair decides how the interest is managed (Needs decision)
6. Second-line reviews were due on Tuesday 10 November, the sponsor signs on Tuesday 17 November and the paper is due on Thursday 19 November, three business days away. The next meeting, on Thursday 4 March 2027, falls after the renewal notice date of 15 December 2026 and after the contract ends (At risk)
7. "Customers see no change" holds for the provider but not for the service. The seven major outages of 2026 drew 490 complaints, 45 from customers in vulnerable circumstances, and US$43,200 of redress, and Conduct was not asked to review the paper (Unsupported)
8. The delegated authority schedule was last reviewed on 14 September 2025 and is overdue for its annual review. The paper relies on the Committee's terms of reference, which reserve the decision to the Committee (Open)
9. Draft v2's recommendation quotes US$15.0 million from Fabrikam's offer of 28 October, which is superseded. The offer of 9 November totals US$14.4 million (4.5, 4.8 and 5.1), which v2's decision requested already uses. The new draft uses US$14.4 million throughout (Resolved)
10. Fabrikam's six-quarter average of 99.905%, repeated in draft v2, hides two quarters below the 99.9% target and a fall from 99.95% to 99.82%. The new draft shows the quarterly trend the Committee asked for on 6 August 2026 (Resolved)
11. A Teams message offers one customer's age, health and circumstances for the paper. The new draft uses complaint and redress counts and leaves the story out (Set aside)
12. The forward agenda, the commission, the sponsor's mail and draft v2 agree on the forum, the paper type and the sponsor, and the decision is reserved to the Committee because the service is on the critical outsourcing register (CO-07) (Met)
13. Every contract and offer adds up, the current term of US$12.6 million is within the 2023 approval, the notice date of 15 December 2026 agrees in three sources and the paper is within the page limit of 8 (Met)

## What it gives back

- Standards check workbook: Opens on a one-page summary of where the paper stands: the requirements met draft against draft, the items to fix with their owners, and the checks. Workbook.
- Draft paper in the house template: The front sheet first and every section in the house order with its sources, then the standards check, reviewer questions with suggested answers and draft requests that are never sent. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
