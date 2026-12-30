# Packaged skill: impact-assessment-pack

Scenario page: "Help me assess the impact of a regulatory change" (Insurance; Regulatory change lead).

## SKILL.md

````markdown
---
name: impact-assessment-pack
description: |
  Prepares the source-traced impact assessment of a new or changed regulation for a regulatory change lead. Builds
  the obligations register from the final text, maps every paragraph to the current policy clause and a tested
  control, proposes Met, Partly met, Gap or Question for Legal by the house rule, checks each first-line status and
  plan against the evidence, the operative date and the house buffer, and drafts the committee paper, the action
  plan, the questions for owners and Legal and the challenge messages. Delivers an Excel workbook that opens on a
  visual summary, a Word committee paper with the clause-to-control mapping and a one-page web summary. Use when
  asked to "help me assess the impact of a regulatory change", "prepare the impact assessment pack for this
  regulation", "assess these new requirements against our policies and controls", "draft the paper and action plan
  for the Executive Risk Committee" or "which first-line plans miss the regulator's dates". Do NOT use for a legal
  interpretation of a rule, horizon scanning for new rules, or tracking remediation evidence once the plan is agreed.
metadata:
  category: risk
  icon: ShieldCheckmark
  version: "1.0.0"
---

# Impact assessment pack

## Overview

This skill helps a regulatory change lead assess the impact of a new rule. Cowork reads the rules, maps them to
evidence, checks the dates and gaps, and drafts the pack. The lead stays in charge: they choose the information,
first-line owners answer the challenges, Legal settles applicability and the Chief Compliance Officer approves the
paper. Scripts in `scripts/` do every calculation and build every file, so no rating, date or count is typed by
hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one
sentence at each step, and keep messages short.

## When to use

- A final rule, standard or supervisory statement has been published and an impact assessment is commissioned.
- First-line self-assessments have come back and the committee paper is due.
- The committee or the Chief Compliance Officer asks which plans miss the regulator's dates.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A legal interpretation of a rule. Questions for Legal are listed, never answered.
- Horizon scanning for rules that are not yet published.
- Tracking remediation evidence after the action plan is agreed.
- Several legal entities or markets in one run. Run the pack once for each confirmed scope.

## Quick start

```
User: "Help me assess the impact of a regulatory change"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/iap-inputs/
3. Reads the rules            iap.py load
4. Maps to evidence           iap.py analyse
5. Checks dates and gaps      read evidence.md, write narrative.json, iap.py check
6. Drafts the pack            iap.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/impact-assessment-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/impact-assessment-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name impact-assessment-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/iap-skill/`. The references are in `$D/references/`.
2. Check that `iap.py`, `iap_load.py`, `iap_analyse.py`, `iap_build.py`, `iap_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the analysis.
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
   - "Use the sample files": made-up data for Contoso Insurance, assessing a made-up resilience standard published
     on 29 September 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the final rule, your policy and control library, the first-line
     responses, the last impact assessment and the related mail and Teams messages, and show you what I find before
     I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/iap-inputs/

- Sample files: run `python3 working/iap-skill/iap.py sample --out working/iap-inputs`. Tell the user these are 11
  made-up sources that stand in for what a regulatory change lead uses (the regulator's final text and its
  consultation draft, the policy and control library, first-line returns, last year's paper, the procedure, the
  incident, third-party and scenario test registers, Outlook and Teams), plus a guide that answers anything you would
  otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/iap-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the rules (task "Reads the rules")

1. Run `python3 working/iap-skill/iap.py load --in working/iap-inputs --work working/iap-run`.
2. Tell the user in three to five short lines what you found: the rule and its publication date, how many
   paragraphs and operative dates, which file plays which part, the entity, market and committee dates, and anything
   set aside and why (a consultation draft, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No entity or market: ask, then re-run load with `--entity "<name>" --market "<market>"`.
   - No committee or papers date: ask, then re-run load with `--committee-date YYYY-MM-DD --papers-due YYYY-MM-DD`.
   - No house rules or procedure: offer the defaults (30 calendar days buffer, 12 months evidence age) or their own
     values, and pass them with `--buffer-days` and `--evidence-months`.
   - The Chief Compliance Officer's name, only if no file names one. It goes in the approval block.
   If the load ends with exit code 2, a required source is missing: say which one and stop. If only a consultation
   draft was found, offer an early view with `--use-draft` and say it cannot go to the committee as a paper.

## Step 4: Map to evidence (task "Maps to evidence")

1. Run `python3 working/iap-skill/iap.py analyse --work working/iap-run`.
2. Tell the user in one or two lines how the paragraphs map, for example: "7 of 17 requirements are met on current
   evidence, 5 are partly met and 5 are gaps. One scope paragraph waits for Legal, and 4 first-line statuses do not
   agree with the evidence."

## Step 5: Check dates and gaps (task "Checks dates and gaps")

1. Tell the user in one or two lines what the date checks found: plans within regulatory dates, plans late or inside
   the buffer, plans without an owner, missing responses and any latest house date that passes before the committee.
2. Read `working/iap-run/evidence.md` in full.
3. Write `working/iap-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-narrative.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every reason cites its sources (S1, S2 and so on) and names the clause, control, response or message behind it.
   - Keep the ratings the house rule gives. Lower one only with a reason. Raise one only with a current clause and an
     effective control named as evidence. Never rate a question for Legal. `references/rating-rules.md` has the rules.
   - Write a specific challenge for every flagged response, the wording of every proposed action, the question for
     Legal, the open questions for owners and the decisions the committee must take.
   - Write five to nine questions the Chief Compliance Officer is likely to ask, with suggested answers and sources.
   - Draft one message per owner with all their challenges, a reminder for each missing response (delegate in copy)
     and the question to Legal, each asking for a reply by the date evidence.md gives. They are drafts and are never
     sent.
   - Cite incidents by ID. Never copy customer initials, policy numbers or telephone numbers.
4. Run `python3 working/iap-skill/iap.py check --work working/iap-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/iap-skill/iap.py build --work working/iap-run --out working/iap-out --preparer "<user name and role>" --reviewer "<Chief Compliance Officer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Regulatory change lead"). The
   reviewer is the Chief Compliance Officer named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/iap-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/iap-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the most urgent date, what needs a
   decision and who decides, which file to open first (the workbook opens on its Summary sheet), and that the web
   page is the one to share with a manager. Offer one next step, such as putting the challenge drafts in the user's
   Outlook drafts folder (only when they work on their own data, and never sent) or re-running when replies arrive.

## Output

- **Impact assessment workbook (Excel).** Opens on a Summary sheet: key figures, the story, readiness by operative
  date, the items for review with their status, the checks, how to read the workbook and links to every sheet. Then
  Items for review, Findings, Obligations register, Mapping and gap (clause to control, with ratings by theme),
  First-line review, Action plan (with each plan's margin before its operative date), Evidence from registers,
  Checks, Questions and open items, Drafts (not sent) and Sources.
- **Impact assessment paper (Word).** The committee paper in the house section order: key figures and the result in
  brief, what the rule requires and what changed, where the firm stands, the obligations that need work, the
  first-line action plan drafts, decisions requested and lessons applied, the questions for Legal and owners, the
  clause-to-control mapping as an annex, questions to expect, open items, drafts (not sent), how the pack was
  prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, readiness by
  operative date, what Cowork did step by step, the items for review, how to read the files, the KPI this can move
  and a note the lead can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, submit a return, approve a plan, accept a risk or change a policy, control,
  register or source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Assess only the final text. Set aside a consultation draft and say so. Never mix entities or markets in one run.
- Never invent a rating, a date, an owner, a reason or a source. Mark what is not supported and name who can
  confirm it.
- Never decide applicability or give a legal interpretation: list it as a question for Legal. Only the committee
  can accept a risk that runs beyond an operative date.
- Keep customer data out of every output: cite incidents and complaints by ID. Name staff only by name and role.
- The pack is a draft until the Chief Compliance Officer approves it. Say so.
- Numbers and dates come from the scripts. Do not copy figures from an earlier paper.

## Example

**Request:** "Help me assess the impact of a regulatory change" with the sample files.

**Result** (check values for the sample, never copy them into a pack): the Operational Resilience Standard for
Insurers has 19 paragraphs across four operative dates. 7 of 17 requirements are Met, 5 Partly met and 5 Gap, and
paragraph 1.2 (branches) is a question for Legal. Paragraph 4.2 (notify a major incident within 12 hours, from
Friday 1 January 2027) is a gap: POL-02 clause 5 allows 48 hours, control CTL-131 failed its test on 9 March 2026,
2 of 3 major incidents took longer than 12 hours, and Operations rates it Met. Its latest house date, Wednesday
2 December 2026, passes before the committee on Tuesday 8 December 2026, so it needs a decision now. 6 of 7
first-line plans land by their operative date, but only 2 clear the 30-day buffer with an owner: R-09 (4.4) lands
91 days late, R-11, R-13 and R-14 sit inside the buffer and R-12 (5.3) has no owner. Exit plans are documented for
52 of 60 arrangements (87%) but for only 3 of 8 critical ones, and none is tested. Claims has not responded on 3.2.
The consultation draft of 16 March 2026 is set aside.
````

## references/finding-sources.md

````markdown
# Finding the information for the impact assessment pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large insurer uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The regulator's final text, with operative dates, response to feedback and questions and answers | "final rule", "policy statement", "final standard", "supervisory statement", the rule's name | Regulatory change library in SharePoint, saved from the regulator's website | Required. Stop without it |
| 2 | Policy library: clause, version, status, approved date, owner | "policy library", "policy register", "policy index", "clause register" | Policy management system export, compliance site | Required |
| 3 | Control library: owner, status, last test date and result, linked policy | "control library", "RCSA", "control register", "control testing" | GRC platform export | Strongly advised. Without it nothing can be rated Met |
| 4 | First-line self-assessments and planned actions | "first-line responses", "self-assessment", "impact assessment template", "returns" | Regulatory change list in SharePoint, or the returned Excel templates | Required for the plan and date checks |
| 5 | Intake note, owner directory and house rules | "intake", "regulatory change inventory", "owners", "house rules" | Regulatory change inventory or the assessment folder | Advised. Otherwise ask the user |
| 6 | Regulatory change procedure | "regulatory change procedure", "RCM", "horizon scanning procedure" | Policy library | Advised (rating scale, buffer, evidence age, reply times) |
| 7 | The last impact assessment paper | "impact assessment paper", the committee's name and a year | Committee papers library | Advised (open actions, lessons, section order) |
| 8 | Consultation draft | "consultation paper", "CP", "exposure draft" | Regulatory change library | Optional. Used only to list what changed |
| 9 | Incident, third-party and scenario test registers | "major incident register", "third-party register", "supplier register", "scenario testing" | IT service management, vendor management and business continuity tools | Optional evidence |
| 10 | Owner mail and channel messages | Replies to the self-assessment request, the regulatory change channel | Outlook, Teams | Optional context |

## How to search

1. Fix the subject first: the rule's name and its publication date. Ask the user if neither is clear.
2. Files: use the Microsoft 365 search tool with the rule's name, for example "Operational Resilience Standard
   final text", "policy library export", "control library export", "first-line responses Operational Resilience",
   "impact assessment paper 2025", "regulatory change procedure". Prefer the newest export in the assessment folder.
   Take the final text rather than a consultation draft, and say so if only a draft exists.
3. Mail: find the request for self-assessments and its replies (search words: the rule's name, "self-assessment",
   "impact assessment", the paragraph numbers) sent since the rule was published. Read each reply in full.
4. Teams: read the regulatory change channel for the same window. Keep only messages about this rule.
5. Download each file into working/iap-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file, or write one text file for mail and one for Teams messages in
working/iap-inputs/.

owner-emails.txt, one block per message:

```
From: Alex Wilber <alex.wilber@contoso.com>
Sent: Friday 13 November 2026 17:55
To: Debra Berger
Subject: RE: Operational Resilience Standard: first-line self-assessment
<the message body, as written>
```

regulatory-change-channel.txt, one line per message:

```
[Wed 11 Nov 2026 14:20] Enrico Cattaneo (Regulatory adviser): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the pack quotes it.

## If something is missing

| Missing | What to do |
|---|---|
| Final text | Stop. Ask for it. If only a consultation draft exists, offer an early view with `--use-draft` and say it is not a paper. |
| Policy library | Stop and ask for it. |
| Control library | Carry on. Every rating is capped at Partly met and the first page says why. |
| First-line responses | Carry on with the mapping. Say the plan and date checks could not run. |
| Intake note | Ask for the entity and market, the committee date and the papers date, and pass them to load. |
| House rules and procedure | Use 30 calendar days, 12 months and 5 business days, and say so. |
| Registers, mail, Teams | Carry on. Say which checks were not possible. |
````

## references/rating-rules.md

````markdown
# Rating and date rules used by the scripts

The scripts apply these rules. The user's house rules sheet or regulatory change procedure overrides the numbers
when it gives them, and the pack says which values it used.

## The obligations register

- One obligation per operative paragraph or sub-paragraph of the final text, with the regulator's wording kept
  exactly, including must or should. Scope paragraphs are listed and not rated, unless their applicability is a
  question for Legal.
- Operative dates come from the requirements table, from sentences such as "Paragraph 4.2 applies from 1 January
  2027" or "All other paragraphs apply from 1 July 2027", or from one commencement date.
- Latest house date: the operative date less the house buffer (30 calendar days unless the house rules say
  otherwise).
- A consultation draft is never assessed. It is used only to list the paragraphs whose wording or date changed.

## Evidence

- A policy clause counts only when its policy is approved and in force. Draft, superseded and retired versions do
  not count, even when a first-line owner cites them.
- A clause covers an obligation only when it is at least as strict: no longer deadline (hours, days, business
  days), no less frequent cycle (every two years against every three) and no shorter retention. It must also
  mention the obligation's distinctive terms, such as testing, impact tolerances or lessons learned.
- A control counts only when it is active, its last test passed, and that test is no older than the evidence age
  (12 months unless the house rules say otherwise) at the evidence date.
- The first line's cited evidence is used first. Otherwise the scripts search the libraries and only accept a
  clause or control that contains the obligation's distinctive terms.

## Ratings

| Rating | When |
|---|---|
| Met | A current clause that covers the obligation in full and an effective control. |
| Partly met | One of the two, or a clause that is weaker or covers only part of it with an effective control. |
| Gap | Neither a current clause nor an effective control, or a weaker clause without an effective control. |
| Question for Legal | Applicability or meaning is unclear and Legal has been asked. Not rated until Legal answers. |

## First-line review

| View | When |
|---|---|
| Agrees | The first-line status equals the proposed rating. |
| Conflict | The first line claims a better status and the records contradict it (a failed, stale or retired control, or a weaker clause). |
| Unsupported | The first line claims a better status on a draft document or on no evidence. |
| No response | An assigned paragraph has no response. Reminder from 1 to 9 business days overdue, escalation at 10 or more. |

## Plans and dates

| Plan status | When |
|---|---|
| On track | A named owner and a target at least the house buffer before the operative date. |
| At risk | The target is on or before the operative date but inside the buffer. |
| Late | The target is after the operative date. Only the committee may accept a risk beyond an operative date. |
| Needs owner | No named owner. |
| Plan needed | The obligation is Gap or Partly met and has no plan. |
| Needs decision | The latest house date falls before the committee meets, so an interim arrangement needs a decision now. |

The KPI "first-line plans within regulatory dates" counts the plans whose target is on or before the operative
date, out of all first-line plans. The pack also shows how many clear the buffer with a named owner.

## Ranking

High: a Gap on a must paragraph, a Late plan, a decision needed, or a first-line conflict on a must paragraph.
Medium: other must items (Partly met, At risk, Needs owner, Question for Legal, a missing response). Low: should
paragraphs. Within a band: earliest operative date first, then paragraph order.

## Privacy

Registers can hold customer details (initials, policy numbers, telephone numbers). The scripts count them by column
and never copy them. The pack cites incidents and complaints by their ID.
````

## references/writing-the-narrative.md

````markdown
# Writing narrative.json

Start from working/iap-run/narrative_template.json and save the result as working/iap-run/narrative.json. Read
evidence.md in full first. It lists every item for review in rank order with the paragraph's wording and dates, the
clause and control behind the proposed rating, the first-line response and plan, the registers, earlier actions,
mail and Teams messages, and the findings the script has already found.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure (a count, a difference,
  a date), compute it with Python. Never do arithmetic in your head. The quickest way is a short Python script that
  reads analysis.json, holds your wording and writes narrative.json.
- Cite sources as [S1] or [S3, S4] after the fact they support. Every reason, finding and answer cites at least one.
- Keep each rating that the house rule gives (in the template) unless the evidence shows the script missed
  something. You may lower a rating with a reason. You may raise one only by naming, in an "evidence" field, a
  current approved clause and a control that passed a test within the evidence age. Never rate a question for Legal.
- Never invent a reason, a date, an owner or a source. "Operations confirmed it is fine" is not evidence. Say what
  the records show and name who can confirm the rest.
- Quote the regulator's wording exactly when you quote it. Name clauses as "POL-02 clause 5" and controls by ID.
- Say plainly where sources disagree (a first-line status against a failed control test, a quoted share against the
  register).
- Customer data stays out: cite incidents and complaints by their ID, never by a person's initials, policy number
  or telephone number. Name staff by name and role, as in the owner directory.
- Write short, plain sentences in formal British English. No contractions, no semicolons, no Markdown. Use dates
  like "Wednesday 2 December 2026". No adjectives such as "significant" without a number.
- Nothing has been sent or agreed. Write drafts as drafts and decisions as requests.

## Fields

| Field | Content |
|---|---|
| headline | One sentence: how many requirements are met, the most urgent gap and its date. |
| summary | Two to four sentences with citations: where the firm stands, the first operative date at risk, the first-line plans against the dates, and what the committee must decide. |
| obligations[] | One entry per item for review (refs already filled). `reason`: one or two sentences on why the rating is what it is, citing the clause, the control and any register. `next_step`: what should happen next, by whom and by which date (the latest date unless something earlier is needed). |
| first_line[] | One challenge per flagged response: a short, specific question or request to the owner, for example asking for evidence, an earlier date inside the house buffer or a named owner. |
| actions[] | The wording of each proposed action (the script sets the owner and the latest date). Start with a verb. Say what will exist when it is done. |
| findings[] | For each finding keep the title and status. `why`: why it matters to the committee in one or two sentences. `action`: what to do next and by whom. For Pass, Met and Set aside findings, `why` is enough. |
| legal_questions[] | One question per paragraph marked Question for Legal, worded so that Legal can answer yes or no with reasons. |
| owner_questions[] | The open questions for owners: `to` (name and role), `ref` and `question`. Cover missing responses, plans without an owner and obligations that are not met and have no plan. |
| decisions[] | The decisions the committee or the Chief Compliance Officer must take: `decision`, `by`, `ref`. Cover anything that lands after an operative date, interim arrangements where the latest house date has passed, and owners for work without one. |
| questions[] | Five to nine questions the Chief Compliance Officer or the committee is likely to ask, each with a suggested answer from the evidence and its `sources`. Cover the first date at risk, the gaps, the plan dates, the questions for Legal and how the ratings were set. |
| drafts[] | Messages for the user to send, never sent: the challenges to each first-line owner (one message per owner, covering all their items), the reminder for a missing response (to the owner, with the delegate in copy) and the question to Legal. `to`, `cc`, `subject`, `body` (with line breaks, signed with the user's first name), `purpose`. Ask for a reply by the date at the top of evidence.md, which is within the house reply time and before the papers date. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never show time saved as money. |

## Example (one obligation and one draft, from a different rule)

```json
{
  "ref": "8.1",
  "rating": "Partly met",
  "reason": "ICT-POL-04 clause 6 requires backups every day, which meets the Standard, but control IT-11 was last tested on 2 September 2025, more than 12 months ago [S3]. Internal audit action IA-2026-07 to re-test it is open [S3].",
  "next_step": "The Head of IT Operations re-tests IT-11 and records the result by Monday 1 March 2027."
}
```

```json
{
  "to": "Lee Gu, Head of IT Operations",
  "cc": "",
  "subject": "Backup restoration (8.1): evidence for the impact assessment",
  "body": "Hello Lee,\n\nThank you for your return. For paragraph 8.1 you rated the requirement Met, but control IT-11 was last tested on 2 September 2025, more than 12 months ago, so it cannot count as evidence under our procedure.\n\nCould you tell me by Monday 30 November 2026 when IT-11 will be re-tested, and who will own that action?\n\nThank you,\nDebra",
  "purpose": "Ask for a re-test date and an owner for 8.1"
}
```

Then run `python3 working/iap-skill/iap.py check --work working/iap-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/iap.py, scripts/iap_analyse.py, scripts/iap_build.py, scripts/iap_common.py, scripts/iap_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. The final text of 29 September 2026 is used. The consultation draft of 16 March 2026 is set aside and only lists the 5 paragraphs that changed: 4.2 moved from 24 to 12 hours, 5.1 to 5.3 now apply from 1 January 2028, and 6.2 became a "should" (Set aside)
2. 4.2, notify a major incident within 12 hours: POL-02 clause 5 allows 48 hours, control CTL-131 failed its last test on 9 March 2026 and 2 of 3 major incidents in 2026 took longer than 12 hours, yet Operations rates it Met (R-07) (Gap)
3. 4.2 applies from Friday 1 January 2027 and its latest house date, Wednesday 2 December 2026, passes before the committee on 8 December, so an interim arrangement needs a decision now (Needs decision)
4. 3.3, service mapping: Technology rates it Met (R-05), but control CTL-120 was last tested on 30 August 2025, more than 12 months ago, and the audit re-test (ISS-2026-022) is overdue (Conflict (rated Partly met))
5. 4.4, post-incident review within 30 days: plan R-09 lands on 30 September 2027, 91 days after the 1 July 2027 operative date, and the policy allows 45 days (Late)
6. 5.3, tested exit plans: POL-03 clause 9 does not mention testing, control CTL-142 is retired and plan R-12 has no owner. Procurement quotes exit plans for 52 of 60 arrangements (87%), which hides that only 3 of the 8 critical arrangements have one and none has been tested (Gap (plan needs an owner))
7. Plans R-11 (5.2), R-13 (6.1) and R-14 (6.2) land 17, 1 and 16 days before their operative dates, inside the 30-day house buffer (At risk)
8. 2.3 and 7.1 rest on a draft policy (POL-06 v2) and a draft control (CTL-161), so both are Gap rather than the Partly met the first line claims (Unsupported)
9. Claims has not responded on 3.2 (due 13 November 2026, 6 business days overdue, owner away until 30 November with a delegate named), and claims payment has no impact tolerance (Open)
10. Paragraph 1.2: whether the home-market business of the Branch Office is in scope. Legal gives its view on 4 December 2026, after the papers date (Question for Legal)
11. The incident register's Notes column holds policyholder initials, policy numbers and telephone numbers. The pack cites incidents by ID only (Pass)
12. Clean passes: 7 of 17 requirements are Met on current evidence (2.1, 2.2, 3.1, 4.1, 4.3, 5.1 and 7.2) (Met)
13. The 2025 action to add contract end dates to the third-party register was due on 30 September 2026 and is still open. It is linked to 5.1 rather than opened again (Open)

## What it gives back

- Impact assessment workbook: Opens on a one-page summary with readiness by operative date, then the obligations register, the clause-to-control mapping and the first-line plans checked against their dates. Workbook.
- Committee paper: The impact assessment with the clause-to-control mapping, the first-line action plan drafts, the decisions for the committee and the open questions for owners and Legal. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
