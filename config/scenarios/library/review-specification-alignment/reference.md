# Packaged skill: review-specification-alignment

Scenario page: "Help me check that delivery matches the specification" (Technology and IT services; Delivery and solution architect).

## SKILL.md

````markdown
---
name: review-specification-alignment
description: |
  Reviews whether a change's design and configuration match its specification and the rules it must follow, for a
  delivery and solution architect at a design stage gate. Traces every requirement to the policy clause and country
  addendum, the design, the configuration objects and the tests, shows each conflict with both sources, sizes the
  change impact before and after the build, and drafts the questions for the client. Delivers an Excel change impact
  list that opens on a visual summary, a Word alignment review with gaps and sources, and a one-page web summary.
  Use when asked to "help me check that delivery matches the specification", "review this design against the
  specification", "trace each requirement to the design and the configuration", "list the gaps before the design
  stage gate", "draft the questions for the client on this change" or "size the change impact before the build".
  Do NOT use for writing or approving the design, HR system release checks and test checklists (use
  hr-system-change-impact-and-design-pack), or making any configuration change.
metadata:
  category: delivery
  icon: DocumentCheckmark
  version: "1.0.0"
---

# Specification alignment review

## Overview

This skill helps a delivery and solution architect check, at a design stage gate, that what the team will deliver
matches what the client asked for. Cowork reads the request, reads the configuration, traces the impact of every
requirement and drafts the pack: an alignment review with gaps and sources, a change impact list and the questions for
the client. The architect stays in charge: they choose the information and check the questions, the client answers
them, and the Head of delivery decides the gate. Scripts in `scripts/` do every comparison, count and date and build
every file, so no status, figure or date is typed by hand. This may be the user's first time with Cowork, so be
welcoming, say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- A design has been submitted for a stage gate and the architect must confirm it matches the specification.
- A client or business owner asks which requirements the design does not yet meet, and why.
- Country, site or contract variants may differ from the request and must be traced before the build.
- The team needs the change impact sized before the build starts, rather than found in testing.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Writing the design itself, or approving it. The review checks a design and the decider approves the gate.
- HR system release checks, test checklists and release notes for an HR systems analyst. Use
  hr-system-change-impact-and-design-pack.
- Making, moving or testing a configuration change in any system.
- Deciding a policy question. The review shows where a request departs from a rule and who decides.

## Quick start

```
User: "Help me check that delivery matches the specification"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/rsa-inputs/
3. Reads the request            rsa.py load
4. Reads the configuration      rsa.py analyse
5. Traces the impact            read evidence.md, write narrative.json, rsa.py check
6. Drafts the pack              rsa.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/review-specification-alignment; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/review-specification-alignment 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name review-specification-alignment 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/rsa-skill/`. The references are in `$D/references/`.
2. Check that `rsa.py`, `rsa_common.py`, `rsa_load.py`, `rsa_analyse.py`, `rsa_evidence.py`, `rsa_build.py`,
   `cwkit.py` and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the analysis.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   request", "Reads the configuration", "Traces the impact", "Drafts the pack". Move each to in progress and completed
   as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso IT Services, change request CR-2641 of November 2026. Your own
     files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the change request, the policy and its addenda, the design, the
     configuration export, the test library and the related mail and Teams messages, and show you what I find before
     I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/rsa-inputs/

- Sample files: run `python3 working/rsa-skill/rsa.py sample --out working/rsa-inputs`. Tell the user these are 12
  made-up sources that stand in for what an architect reads before a stage gate (the change request, the policy and
  country addenda, the configuration export, the regression library, the design submitted for the gate and a later
  working draft, the delivery assurance standard, four Outlook messages and the delivery team's Teams channel), plus a
  guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/rsa-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the request (task "Reads the request")

1. Run `python3 working/rsa-skill/rsa.py load --in working/rsa-inputs --work working/rsa-run`.
2. Tell the user in three to five short lines what you found: the change request and how many requirements it holds,
   the policy version and the country addenda, the design version under review, the date of the configuration
   export, and anything set aside and why (a working draft of the design, a guide, a duplicate). Say that personal
   details in a message were left out, if the load says so, without repeating them.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Several change requests: ask which, then re-run load with `--cr "<number>"`.
   - No design marked as submitted for review: ask which version to review, then re-run load with
     `--design "<version or file name>"`.
   - No design review date: ask for it, then re-run load with `--gate-date YYYY-MM-DD`.
   - The Head of delivery's name, only if no file names one. It goes in the approval block.
   If the load ends with exit code 2, a required source is missing (the change request, the policy or the
   configuration export): say which one and stop.

## Step 4: Read the configuration (task "Reads the configuration")

1. Run `python3 working/rsa-skill/rsa.py analyse --work working/rsa-run`.
2. Tell the user in one or two lines what the configuration and the tests show, for example: "20 objects and 21 tests
   read. 11 objects need work, and 2 tests are not evidence: RT-116 passed before the code it reads was retired and
   RT-109 has never run."
3. If it ends with exit code 2, no requirement could be read from the change request. Stop and ask for the request
   with its requirements.

## Step 5: Trace the impact (task "Traces the impact")

1. Tell the user in one or two lines how the requirements trace, for example: "3 of 8 requirements are aligned.
   Poland's night hours, Ireland's start date and standby pay conflict with the rules, and the payroll cost report is
   missing from the design."
2. Read `working/rsa-run/evidence.md` in full.
3. Write `working/rsa-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-review.md`. In short:
   - Every number, date and id comes from evidence.md, analysis.json or a Python calculation, never mental
     arithmetic.
   - Every finding shows both sources with citations (S1, S2 and so on) and names the clause, object, test or message.
   - Keep the proposed statuses. Change one only with a status_reason and a source. `references/alignment-rules.md`
     explains how the scripts set them.
   - Never settle a conflict. Write the question for the client or the rule owner, with the fact behind it.
   - Write one question for the client per open conflict or decision, the email's opening and closing (asking for the
     answers by the reply-by date), a note to the design author, five to nine questions the Head of delivery is likely
     to ask with answers, the section headings and paragraphs, and the manager note.
   - Never repeat personal details that the load left out.
4. Run `python3 working/rsa-skill/rsa.py check --work working/rsa-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/rsa-skill/rsa.py build --work working/rsa-run --out working/rsa-out --preparer "<user name and role>" --reviewer "<Head of delivery, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Delivery and solution
   architect"). The reviewer is the Head of delivery named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/rsa-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/rsa-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the most urgent date, the questions the
   client must answer and who decides the gate, which file to open first (the workbook opens on its Summary sheet),
   and that the web page is the one to share with a manager. Offer one next step, such as putting the client email in
   the user's Outlook drafts folder (only when they work on their own data, and never sent) or re-running when the
   answers arrive.

## Output

- **Change impact list (Excel).** Opens on a Summary sheet: key figures, the story, the effort to settle each gap
  before the build against after it, the items for review with their status, the checks, how to read the workbook and
  links to every sheet. Then Change impact list (every object, the change needed, whether the design has it, days now
  and after the build, who settles it), Findings, Requirement trace, Country rules (with night-roster employees by
  site), Test evidence, Dates, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Alignment review (Word).** Key figures, the result in brief, what was compared, the requirement trace, the
  country conflicts, what the design leaves out, the dates, the change impact, the questions for the client, findings
  in detail with evidence, questions to expect, open items, the client email and the note to the design author as
  drafts, how the review was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the effort chart,
  what Cowork did step by step, the items for review, how to read the files, the KPI this can move and a note the
  architect can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change a configuration, a design, a test or a source file, and never send, post or submit
  anything. Drafts stay drafts.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service, and never read a live system without the user's approval.
- Review only the design submitted for the gate. Set aside working drafts and superseded versions and say why.
- Never settle a conflict or a policy question. Show both sources and name the client or rule owner who decides.
- Never invent a requirement, a value, a date, an owner, an effort or a source. Mark what is not supported and name
  who can confirm it.
- Keep people out of it: counts by site only, no employee IDs, pay, grievances or health details. Describe test data
  by role and condition.
- The review is a draft until the Head of delivery decides the gate. Say so.
- Numbers and dates come from the scripts. Do not copy figures from an earlier pack.

## Example

**Request:** "Help me check that delivery matches the specification" with the sample files.

**Result** (check values for the sample, never copy them into a pack): change request CR-2641 raises the night-shift
allowance from 12 to 15 percent at six sites from 1 January 2027. Design version 0.3 matches 3 of 8 requirements:
part-time proration, contractors, and the allowance code with its payroll and finance feeds. Three requirements
conflict. Addendum A-PL 1.1 sets night hours of 21:00 to 07:00 in Poland, against 22:00 to 06:00 in the request, the
design and TR-ROSTER-01 (240 employees in Krakow). Addendum A-IE 1.3 starts rate changes on 1 February 2027 in Ireland
(95 in Dublin). Clause 3.5 pays one premium per hour, but PR-OC-ALL has no exclusion, the design puts standby out of
scope and RT-109 has never run. The payroll cost report RPT-PAYCOST-01 still reads the retired code ALW-NIGHT and the
design says reports need no change (Gap). The 15 percent rate needs the policy owner's approval by Wednesday 2 December
2026, but the Reward committee meets on Thursday 3 December, which would move the start to 1 February 2027 (At risk).
Settling the four gaps before the build takes 10 person-days against 30 after it, and the build would need 16
person-days against 10 booked. The design's "20 of 21 tests passed" hides a stale RT-116 and an RT-109 that never ran
(Unsupported). Design version 0.4, a working draft, is set aside, and one Teams message about one employee is left out.
````

## references/alignment-rules.md

````markdown
# Alignment rules the scripts apply

These are the rules `rsa.py analyse` follows. Read them when a user asks why an item got its status, or when you need
to explain a figure. A delivery assurance standard in the user's files overrides the defaults marked below.

## What is compared

| Layer | Source | What the scripts read |
|---|---|---|
| Specification | The change request | Each requirement as written, numbered R1, R2 and so on in the order of the request, plus the owners, the target date, the design review date, the sites, the headcount and the sign-off. |
| Rules | The policy and its country addenda | Numbered clauses, and each addendum's version, approval date, night hours and start date. An addendum prevails where the policy says so. |
| Design | The solution design submitted for the gate | The trace table, the proposed configuration, the decisions, the estimate and any claims such as "no disagreements were found". Working drafts and superseded versions are set aside. |
| Configuration | The read-only export | Each object, what it does, who uses it, its status and the date it last changed. Codes, time windows and percentages are read from the text. |
| Tests | The regression library | Each test's object, scenario, expected result, last run and result. |

## Values compared for each requirement

| Topic | Found by | Compared |
|---|---|---|
| Rate | a percentage | request against the policy clause, the pay rules and the design's proposed change |
| Hours | a time window such as 22:00 to 06:00 | request against the policy clause, each country addendum, the time rules and pay rules for that country, the design and the tests |
| Start date | a date with "from", "applies" or "take effect" | request against each addendum's start date, the design's effective dates and the approval-timing clause |
| Part-time | "part-time", "proportion", "prorate" | policy clause, proration rule, design trace and tests |
| Standby or overlap | "standby", "on-call", "overlap" | one-premium clause, the standby pay rule's exclusions, the design's scope, the overlap test, earlier packs |
| Eligibility | "contractor", "eligible" | policy clause, eligibility group, design trace and tests |
| Codes | a code such as ALW-NS-02 | policy clause, the object that holds the code and every object that reads it |
| Reports and feeds | "report", "feed", "ledger" | the named objects, any object that still reads a retired code, the design's claims and the tests |
| Payslip timing | "payslip", "roster", "cut-off" | deployment slot, freeze, cut-off, approval timing and build capacity |

## Status rule

Each observation gets Aligned, Conflict, Gap, Needs decision or At risk. A requirement takes the most serious one, in
this order: Conflict, Gap, Needs decision, At risk, Aligned. Findings group the observations by subject (one country's
hours, one country's start date, standby, one report, the rate, the dates, the design's claims) and add Unsupported for
a design claim the evidence contradicts. Requirements that are aligned in every layer are listed as Aligned findings so
the reader sees what was checked and found sound.

Findings are ranked by severity (High for pay, eligibility and the target date, Medium for reports, tests and design
claims, Low for aligned items), then by status, then by the effort to settle them.

## Test evidence (default 12 months)

A pass counts as evidence only when the test ran after the last change to its object and to every object or code that
object reads, and within the last 12 months. A test that is not defined or not run is never evidence. The design
standard's own evidence age replaces the 12 months when it states one.

## Sizing the change impact (defaults)

Used only when no estimating guide or delivery standard is supplied, and then flagged as a Warning check.

| Change type | Person-days |
|---|---|
| Rate or date change to an existing rule | 0.5 per rule |
| New country variant of a time rule | 2 |
| Exclusion between two pay rules | 3 |
| Report mapping change | 1 |
| Integration mapping change | 2 |
| New test scenario | 0.5 |
| Update or rerun of a regression test | 0.5 |

A gap found after the build is re-planned at three times its design-stage effort (rework factor 3). A date change to a
rule that the design already changes adds no rule effort, only the test that proves it. Objects that read a changed
object get a regression rerun.

## Dates

- Latest approval date: when a clause says a change takes effect in the first payroll month that starts at least N days
  after approval, the latest approval for a target date T is T minus N days. Approval after that moves the start to the
  first month that begins at least N days later.
- Pack due date: the date in the change calendar, else three working days before the gate (or the standard's figure).
- Build capacity: the people booked in the calendar note times the working days of the build window, compared with
  the effort in the design plus the gaps.

## Gate recommendation

The Head of delivery decides. The review recommends "hold" when a conflict or gap changes the build and the client
has not answered, and "pass with conditions" when every open point has an owner and a date before the build starts.
It never recommends a pass while a conflict with a policy or an addendum is open.
````

## references/finding-sources.md

````markdown
# Finding the information for a specification alignment review

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move or send anything.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The change request: what is asked for, the owners, the dates and the requirements as written | "change request", "CR-", "service request", "requirements", "user stories", "statement of work" | Service request or ITSM record, exported to the project site | Required |
| 2 | The rules the change must follow: policy clauses, country or site addenda, standards, contract schedules | "policy", "addendum", "addenda", "standard", "schedule", "terms" | Policy library or the client's document library | Required |
| 3 | The configuration as it stands: a read-only export of the objects the change touches, with who uses each one and when it last changed | "configuration export", "configuration report", "tenant report", "object list", "setup export" | The system's reporting tool, saved to the project site | Required |
| 4 | The regression test library: tests by object, last run and result | "regression library", "test library", "test cases", "test evidence" | Test tool export | Strongly advised |
| 5 | The design submitted for the stage gate, and any later drafts | "solution design", "technical design", "design document", "HLD", "LLD" | Delivery document library | Strongly advised (without it the review compares the request, the rules and the configuration) |
| 6 | The delivery or quality standard: gate rules, evidence rules, sizing and rework factor | "delivery assurance", "quality standard", "stage gate", "estimating guide" | Quality management system | Advised (else the skill's defaults are used and flagged) |
| 7 | Mail about the request: owners, local partners, payroll, finance | Replies about the request number, the countries, the dates or the reports | Outlook | Advised |
| 8 | The delivery team's channel or chat about the change | Messages that mention the request number, the design or the tests | Teams | Advised |
| 9 | Earlier packs and their open items, the change calendar and the directory | "prior pack", "lessons", "change calendar", "freeze", "directory" | Project site, often sheets of the configuration export | Optional |

## How to search

1. Start from the request number or title the user gives, for example "CR-2641" or "night-shift allowance".
2. Files: use the Microsoft 365 search tool with that number and each source type, for example "CR-2641 solution
   design", "CR-2641 configuration export", "shift allowance policy addendum", "regression library", "delivery
   assurance standard". Prefer the newest file of each kind in the project site. Note each design version and its
   status. Never review a working draft when a version was submitted for the gate.
3. Mail: search for the request number and the subject words, from the date the request was raised. Read each message
   in full.
4. Teams: read the delivery channel or chat for the same window. Keep only messages about the request.
5. Download each file into working/rsa-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask them
   to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file when the mail tool allows it. Otherwise write one text file for mail and one for
Teams messages in working/rsa-inputs/.

request-mail.txt, one block per message:

```
From: Noor B. <noor.b@contoso.com>
Sent: Wednesday, 18 November 2026 10:42
To: Mona K.
Subject: RE: CR-2641 night-shift allowance: Ireland start date
<the message body, as written>
```

delivery-channel.txt, one line per message:

```
[Wed 18 Nov 2026 11:20] Ivo S. (Local HR partner, Poland): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the review quotes it. The scripts leave out messages that
describe one employee (an employee ID, a grievance, health or pay), so do not remove them by hand.

## If something is missing

| Missing | What to do |
|---|---|
| Change request or requirements | Stop. There is nothing to trace. Ask for it. |
| Policy or rules | Stop and ask. The review cannot say what the requirements must follow. |
| Configuration export | Stop and ask for a read-only export. Never read the live system without the user's approval. |
| Design | Carry on, say the review compares the request, the rules and the configuration, and leave the design column empty. |
| Test library | Carry on, mark every requirement's test layer as a gap, and name the test lead to confirm. |
| Delivery standard | Use the default sizes and the rework factor of three, and say so in the checks. |
````

## references/writing-the-review.md

````markdown
# Writing narrative.json

Start from working/rsa-run/narrative_template.json and save the result as working/rsa-run/narrative.json. Read
evidence.md in full first. It lists, for every requirement, what the rules, the design, the configuration and the tests
show, then the findings the scripts propose, the change impact list, the dates, the countries, the test evidence, the
checks, the mail and Teams context and the candidate questions for the client.

## Rules

- Take every number, date and id from evidence.md or analysis.json. When you need a new figure (a sum, a share, a
  difference), compute it with Python. Never do arithmetic in your head. The quickest way is a short Python script that
  reads analysis.json, holds your wording and writes narrative.json.
- Cite sources as [S1] or [S2, S5] after each fact in prose. Use the ids in evidence.md. Never cite a set-aside file
  as evidence. It may be named only to say why it was set aside.
- Show both sides of every disagreement: what the request says and what the rule, the design or the configuration
  says, each with its source.
- Never settle a conflict yourself. The client (the business owner who raised the request) and the owner of the rule
  decide. Write what each option would mean and leave the choice to them.
- Never invent a reason, a date, an owner or an effort. If the files do not say, write that they do not say and who
  can confirm it.
- Never repeat personal details. evidence.md says when a message was left out for privacy. Refer only to what the
  team can act on (for example "staff at the Krakow site have asked about the 21:00 to 22:00 hour").
- Never say that anything was sent, approved or changed. Drafts are drafts. Write "would", "needs" and "asks".
- Formal British English, full sentences, no contractions, no semicolons, no Markdown or HTML. Dates in prose as
  "Wednesday 2 December 2026". Headings state the point ("Two country addenda conflict with the request").
- Keep the proposed statuses unless the evidence shows otherwise. If you change one, give status_reason in one
  sentence with a source.

## Statuses

| Status | Use it when |
|---|---|
| Aligned | The request, the rules, the design and the configuration agree, and a current test covers the requirement. |
| Conflict | Two sources disagree on a value: night hours, a rate, a start date, a code, an eligibility rule. |
| Gap | Something the request or a rule needs is missing from the design, the configuration or the tests. |
| Needs decision | The request departs from a rule that only its owner can change, and the owner has not decided. |
| At risk | A date or a capacity limit threatens the target date. |
| Unsupported | A claim in the design is not borne out by the evidence (findings only). |

A requirement takes the most serious status found in any layer (Conflict, then Gap, Needs decision, At risk).

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most 300 characters: how many requirements match, the most serious conflicts, and the date that matters most. |
| summary | Two to four short sentences with citations: what was compared, what does not match, the effort now against after the build, what the client must answer. |
| gate_recommendation | One sentence for the decider: hold the gate, or pass it with named conditions. It is a recommendation, never a decision. |
| requirements[].finding | One or two sentences: what matches and what does not, with citations. For an aligned requirement, say what proves it. |
| findings[].title | Keep the proposed title or make it plainer. It states the point. |
| findings[].what | What was found, with both sources and citations. Name the clause, the object, the test or the message. |
| findings[].why | Why it matters: who is affected (counts only), what goes wrong if it reaches the build, the effort now against after the build. |
| findings[].action | What should happen next and who does it. Say what the client or the rule owner must decide. |
| client_questions[] | One question per open conflict or decision, addressed to the person who can answer it. The question ends with a question mark. why is one sentence with the fact behind it, so the reader needs no other document. Keep sources. |
| client_email | to and cc as proposed (the client, with the policy owner in copy), a subject that names the request and the gate, an opening of one or two sentences, and a closing that asks for the answers by the reply_by date written as "Friday 27 November 2026". The build numbers the questions and signs the email with the user's first name. |
| other_drafts[] | A note to the design author, copying the design owner and the test lead: the design sections to update and the tests to define, rerun or add. Plain text with line breaks, signed with the user's first name. |
| questions[] | Five to nine questions the decider is likely to ask at the gate, each with a suggested answer and its sources. Cover the target date, the effort and schedule, why the design missed the gaps, people affected, test evidence, and what the gate should decide. |
| open_items[] | Keep the candidates, reword them if needed, and keep owners, due dates and statuses. |
| sections.<key> | A heading that states the point and one to three short paragraphs. The build adds the tables and charts. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |
| next_steps | Two or three steps to run the review at every stage gate. The last one usually asks the Copilot administrator for capacity. |

## Example (one finding, from a different change)

```json
{
  "id": "F2",
  "title": "Germany's addendum pays the premium from 20:00, two hours earlier than the design",
  "status": "Conflict",
  "what": "Addendum A-DE version 2.0 sets night hours of 20:00 to 06:00 [S2]. The request and design version 1.2 use 22:00 to 06:00 at every site [S1, S5], and TR-NIGHT-02 classifies 22:00 to 06:00 [S3].",
  "why": "310 employees work night rosters in Munich. If the gap reaches the build, it costs 6 person-days to fix rather than 2.",
  "action": "Ask the policy owner whether the Munich hours follow the addendum. If they do, add a Germany variant to TR-NIGHT-02 and a test for a 20:00 start.",
  "owner": "Policy owner",
  "confirm_with": "Local HR partner, Germany"
}
```

Then run `python3 working/rsa-skill/rsa.py check --work working/rsa-run` and fix everything it lists.
````

## Its scripts (8): scripts/cwkit.py, scripts/make_sample_files.py, scripts/rsa.py, scripts/rsa_analyse.py, scripts/rsa_build.py, scripts/rsa_common.py, scripts/rsa_evidence.py, scripts/rsa_load.py

## What a good run on its sample files finds

1. Addendum A-PL 1.1, approved on 20 January 2026, sets night hours of 21:00 to 07:00 for Poland, while the request, design version 0.3, TR-ROSTER-01 and PR-NS-PL use 22:00 to 06:00. 240 employees are on night rosters in Krakow (Conflict)
2. Addendum A-IE 1.3 starts rate changes on 1 February 2027 with the collective agreement, while the request and the design start all six sites on 1 January 2027. 95 employees are on night rosters in Dublin (Conflict)
3. Clause 3.5 pays one premium per hour, but the business owner asks for both, PR-OC-ALL has no exclusion, the design puts standby out of scope and RT-109 has never run. Open item OI-3 of CR-2519 has been overdue since 30 June 2026 (Conflict)
4. The payroll cost report RPT-PAYCOST-01 still reads ALW-NIGHT, retired on 30 June 2025, while the design says reports need no change. CR-2290 missed the report in the same way (Gap)
5. The 15 percent rate changes clause 3.1 of policy 4.2 (12 percent), and the policy owner has not signed the request (Needs decision)
6. A start on 1 January 2027 needs approval by Wednesday 2 December 2026 under clause 3.6, but the Reward committee meets on Thursday 3 December, which would move the start to 1 February 2027. The build needs 16 person-days against 10 booked, and the slot on 18 December is the last before the freeze (At risk)
7. The design says no disagreements were found and regression risk is low because 20 of 21 tests passed, but RT-116 passed before ALW-NIGHT was retired and RT-109 has never run (Unsupported)
8. Design version 0.4 is a working draft that has not been submitted for review, and it marks the Poland hours as agreed although the client has not answered. It is set aside and version 0.3 is reviewed (Set aside (check))
9. One Teams message names an employee with a grievance, pay and health details. It is left out of every output (Check passes)
10. Part-time proration matches clause 3.4, TR-PARTTIME-01 and a current pass of RT-111 (Aligned)
11. Contractors are excluded by clause 3.3, EG-NS-01 and RT-120, which covers the United States only (Aligned)
12. Allowance code ALW-NS-02 matches clause 3.7, AP-NS-02, the three payroll feeds (earnings code E410) and the finance feed, all with current tests (Aligned)

## What it gives back

- Alignment review with gaps and sources: Every requirement traced to the policy, the design, the configuration and the tests, each gap with both sources, the dates that matter and an approval block. Document.
- Questions for the client (unsent): One email to the business owner, with the policy owner in copy, holding five numbered questions and the fact behind each, as a draft. Email, in the document and the workbook.
- Change impact list: Opens on a one-page summary with the effort chart, then every object the change touches, with the change needed and the effort now and after the build. Workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
