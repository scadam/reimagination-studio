# Packaged skill: supplier-due-diligence

Scenario page: "Help me run supplier onboarding and assurance checks" (Financial services; Third-party risk analyst).

## SKILL.md

````markdown
---
name: supplier-due-diligence
description: |
  Prepares the supplier onboarding pack for a third-party risk analyst. Reads the supplier request and what the firm
  already knows about the supplier group, builds the evidence pack, tests every policy requirement, risk standard,
  contract term and questionnaire answer against dated evidence, routes the exceptions to the ABC/ATE specialist,
  proposes the inherent risk rating and drafts the evidence requests and replies, never sent. Delivers an Excel
  evidence workbook that opens on a visual summary, a Word onboarding pack with the risk summary for approval and a
  one-page web summary. Use when asked to "help me run supplier onboarding and assurance checks", "prepare the ABC
  and ATEF assessment for this supplier", "test this supplier's evidence against our requirements", "what is missing
  for this supplier's onboarding" or "draft the evidence requests for this supplier". Do NOT use for choosing a
  sourcing route at intake, reviewing a supplier's performance or prices, or approving or contracting a supplier.
metadata:
  category: risk
  icon: ShieldCheckmark
  version: "1.0.0"
---

# Supplier onboarding and assurance checks

## Overview

This skill helps a third-party risk analyst run the onboarding and assurance checks for a new supplier or a
renewal. Cowork reads the history, builds the evidence pack, tests each claim and drafts the reply. The analyst
stays in charge: they choose the information, the ABC/ATE specialist reviews the exceptions and the proposed rating,
and the Chief Procurement Officer decides. Scripts in `scripts/` do every test, count and date calculation and build
every file, so no result is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what
you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- A business unit asks for a new supplier, or a renewal changes the service, the countries or the ownership.
- Questionnaires, contracts and supplier documents have arrived piecemeal and need testing against the policy.
- The analyst needs one set of evidence requests to the supplier, rather than chasing documents one at a time.
- The committee date is close and someone asks what is missing and whether the decision date holds.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Choosing the sourcing route at intake, before a supplier is chosen.
- Reviewing a supplier's performance, a price change or a corrective action.
- Approving, contracting or paying a supplier. The Chief Procurement Officer decides, and nothing is sent.
- A sanctions match or a suspicion of bribery. Stop and refer it to the ABC/ATE specialist at once.

## Quick start

```
User: "Help me run supplier onboarding and assurance checks"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/sdd-inputs/
3. Reads the history           sdd.py load, ask only what the files do not settle
4. Builds the evidence pack    sdd.py analyse
5. Tests each claim            read evidence.md, write the findings in narrative.json, sdd.py check --stage tests
6. Drafts the reply            write the approval, questions and drafts, sdd.py check, sdd.py build, publish
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/supplier-due-diligence; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/supplier-due-diligence 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name supplier-due-diligence 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/sdd-skill/`. The references are in `$D/references/`.
2. Check that `sdd.py`, `sdd_load.py`, `sdd_analyse.py`, `sdd_evidence.py`, `sdd_build.py`, `sdd_rules.py`,
   `cwkit.py` and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the tests.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   history", "Builds the evidence pack", "Tests each claim", "Drafts the reply". Move each to in progress and
   completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock to "I will use the files you
   attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information"):
   - "Use the sample files": made-up data for Contoso Financial Services and a new contact centre supplier, autumn
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the supplier request, questionnaire, contract, supplier folder, policy,
     mail and Teams messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/sdd-inputs/

- Sample files: run `python3 working/sdd-skill/sdd.py sample --out working/sdd-inputs`. Tell the user these are 13
  made-up sources that stand in for what a third-party risk analyst uses (the source-to-pay request and the
  questionnaires, Legal's draft contract, the supplier folder and the screening export, the policy and its reference
  data, an earlier assessment of the group, supplier documents, Outlook and Teams), plus a guide that answers
  anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/sdd-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the history (task "Reads the history")

1. Run `python3 working/sdd-skill/sdd.py load --in working/sdd-inputs --work working/sdd-run`.
2. Tell the user in three to five short lines what you found: the supplier, the service, the countries, the value
   and the proposed route, which file plays which part, related companies and earlier assessments of the group, and
   anything set aside and why (a guide file, a duplicate, an older contract draft). Say how many personal identifiers
   were withheld, never what they are.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The assessment date, when the summary says "ASK the user to confirm it". Re-run load with `--as-of YYYY-MM-DD`.
   - The contracting company, when the request, the questionnaire and the contract name different companies or none
     names one. Re-run load with `--entity "<legal name>"`.
   - The proposed route, when no file states it. Re-run load with `--route "<route>"`.
   - Who reviews the assessment, only if the summary says "Reviewer: not named in the files". Pass it later to build
     with `--reviewer "<name, role>"`.
   If load ends with exit code 2, a required source is missing (the request or questionnaire, or the supplier
   evidence). Stop and say what is needed.

## Step 4: Build the evidence pack (task "Builds the evidence pack")

1. Run `python3 working/sdd-skill/sdd.py analyse --work working/sdd-run`.
2. If it ends with exit code 2, screening shows a sanctions match or adverse media about bribery, fraud or tax.
   Stop at once. Tell the user which party and which result, say that the ABC/ATE specialist must be told today, and
   do not continue or draft anything to the supplier.
3. Tell the user in one or two lines what the evidence pack holds, for example: "15 documents in the evidence pack.
   I set aside 2: a draft failover test report and an insurance certificate that cannot be read. Two documents name
   another company of the group."

## Step 5: Test each claim (task "Tests each claim")

1. Read `working/sdd-run/evidence.md` in full. It lists every finding with its requirement results, questionnaire
   answers, exceptions, mail and Teams messages and the location of every fact.
2. Tell the user in one or two lines what the tests found, for example: "13 of 30 checks are met and 15 of 24 answers
   are supported. Three exceptions go to the ABC/ATE specialist, and the proposed rating is Medium."
3. Copy `narrative_template.json` to `narrative.json` and write the headline, the summary and each finding's what,
   why and action, following `references/writing-the-pack.md`. In short:
   - Every number and date comes from evidence.md or analysis.json, never from mental arithmetic.
   - Every fact carries its source, such as [S3] or [S2, S7], and names the document, sheet row, clause or message.
   - Statuses, titles and ids stay as the scripts set them. Report evidence against requirements and never write
     that the supplier complies with the law or that its procedures are adequate.
   - A questionnaire answer is a claim. Say plainly when a document contradicts it or nothing supports it.
   - An earlier assessment is a lead to confirm, never evidence for today. Do not resolve an exception.
4. Run `python3 working/sdd-skill/sdd.py check --work working/sdd-run --stage tests` and fix everything it lists.
   If the user asks how a status, the rating or a date was worked out, answer from `references/assessment-rules.md`.

## Step 6: Draft the reply and save (task "Drafts the reply")

1. In narrative.json, write the approval (recommendation, decision asked and conditions, keeping the verdict),
   five to nine questions the Chief Procurement Officer or the specialist is likely to ask, with suggested answers and
   sources, every draft body and the manager note. The supplier draft asks for every item listed for it in
   evidence.md in one message, with both dates. Drafts go to people, so they carry no [S#] tags.
2. Run `python3 working/sdd-skill/sdd.py check --work working/sdd-run` and fix everything it lists.
3. Run:
   `python3 working/sdd-skill/sdd.py build --work working/sdd-run --out working/sdd-out --preparer "<user name and role>" --reviewer "<reviewer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Third-party risk analyst"). The
   reviewer is the ABC/ATE specialist named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/sdd-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/sdd-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the exceptions for the specialist and
   the decision at risk, which file to open first (the workbook opens on its Summary sheet), and that the onboarding
   pack holds the risk summary for approval and the drafts. Offer one next step: when the user works on their own
   data, putting the drafts in their Outlook drafts folder (never sent), or running the checks again when the
   supplier replies.

## Output

- **Evidence workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the evidence status by
  risk area, the items for review with their status, the checks and how to read the workbook. Then Evidence status
  (every requirement, risk standard and contract term), Findings, Claims tested, Evidence pack, Exceptions, Risk
  rating, Value and route, Timeline, History, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Onboarding pack (Word).** Key figures, the result in brief, the findings at a glance, the risk summary for
  approval with its conditions, the evidence status by area, the exceptions for the ABC/ATE specialist, the rating,
  the value and route, the decision timeline, what is already in order, questions to expect, the drafts (not sent),
  how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the evidence status
  chart, the four steps, the items for review, how to read the files, the KPI this work moves and a note the analyst
  can send to their manager.
- **Drafts, never sent.** The evidence requests to the supplier, the referral to the ABC/ATE specialist, the reply to
  the requester on route and timing, and the contract points for Legal, in the pack and on the Drafts sheet.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never contact the supplier, send or post a message, submit a request, approve a supplier or change a
  source file or system record.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service and never search the open web for named directors or owners. Use only the screening results in
  the files.
- A sanctions match or adverse media about bribery, fraud or tax stops the run. Refer it to the ABC/ATE specialist.
- Never count a draft, an unsigned or unreadable document, or a document issued to another company as evidence.
  Say which document was set aside and why.
- Never invent a document, a date, an owner or a percentage. Mark what is not evidenced and name who can confirm it.
- Never state that the supplier complies with the law or that its procedures are adequate. Report evidence against
  requirements. The ABC/ATE specialist confirms the rating and resolves the exceptions.
- Privacy: dates of birth, identity document numbers and bank account details are withheld by the scripts. Never
  write them in the chat, the pack or a draft. Directors and owners who are private individuals appear as initials.
- The pack is a draft until the specialist has reviewed it and the Chief Procurement Officer has decided. Say so.

## Example

**Request:** "Help me run supplier onboarding and assurance checks" with the sample files.

**Result** (check values for the sample, never copy them into a pack): Tailspin Contact Services Ltd, request
SR-2026-0147, assessed on Monday 23 November 2026. 13 of 30 checks are met and 15 of 24 questionnaire answers are
supported. Three exceptions go to the ABC/ATE specialist: the bank letter names Tailspin Contact Solutions Ltd, an
inactive group company, Litware places the outbound calls from Manila but was not disclosed, and ownership stops at
Tailspin Group Holdings Ltd with 60 percent. The draft contract allows 72 hours for incident notice where the policy
needs 24. The tax evasion policy and the risk assessment are claimed but not supplied, the registry extract is 132
days old and the training records 444 days old. The direct award counts US$3,960,000 over the full term, so the Chief
Procurement Officer must decide on a single-source justification. Evidence due under the policy on Monday 7 December
puts the decision at risk of moving from 3 to 17 December, 10 business days. The draft Manila test report and the
unreadable insurance scan are set aside. Proposed inherent rating: Medium. On the app's four sample files alone, 8 of
23 checks are met and the same three exceptions are found, and the delay at risk is not counted because those files
hold no committee calendar.
````

## references/assessment-rules.md

````markdown
# The rules the scripts apply

Read this when the user asks how a status, the rating or a date was worked out. The scripts apply the user's own
policy files first. The baseline below is used only for what the files do not hold, and the pack then says so.

## Evidence

- A document counts as evidence only when it is final, signed where a signature is expected, readable and in date
  on the assessment date, and when it names the contracting company.
- A draft, an unsigned report or a scan that cannot be read is set aside and named on the Evidence pack sheet.
- A document issued to another company of the group covers only that company, so the requirement is Partly met.
- Age limits come from the requirements checklist. Baseline: registry extract 90 days, screening 30 days,
  questionnaire, ownership, training, gifts register, risk assessment and bank letter 365 days, policies and the
  whistleblowing procedure 730 days.

## Status of each requirement, risk standard and contract term

| Status | When |
|---|---|
| Met | The evidence is final, in date, names the contracting company and covers the whole requirement. |
| Partly met | Evidence exists but covers another group company, only some sites or only part of the requirement. |
| Expired | The only evidence is past its age limit or validity on the assessment date. |
| Missing | Nothing usable: not supplied, a draft, or unreadable. |
| Conflict | Two sources disagree, or the draft contract falls short of the policy. |
| Needs decision | The facts are clear, but the policy asks a named person to decide. |
| At risk | A date that the decision depends on is unlikely to be met. |

Questionnaire answers are claims: Supported (a document proves it), Partly supported (proves part of it, or for
another company or site), Unsupported (nothing proves it) or Conflict (a document says otherwise).

## Exceptions for the ABC/ATE specialist

The routing rules send these to the specialist, who resolves them: a legal name that differs between the
certificate, questionnaire, contract or bank letter, ownership that stops at a holding company, trust or nominee
before the natural persons with 25 percent or more, a connected public official, commission or success fees,
payment to another country, and an undisclosed subcontractor that acts for the firm. A sanctions match or adverse
media about bribery, fraud or tax stops the run at once.

## Inherent rating

Six factors are rated Low, Medium or High: the country band of every country where the supplier is established,
works or is paid, the sector, the associated-person role, public official contact, the fee basis and the value over
the full term. Overall: High with two or more factors High, Medium with one factor High or two or more Medium,
otherwise Low. The specialist confirms the rating.

## Value and route

The value counted is the annual value over the full term including extensions, plus spend with the same supplier
group for the same service in the last 12 months. The value rules give the route for that value. A direct award at
or above the threshold needs a single-source justification that the Chief Procurement Officer approves.

## Dates

- Business days are Monday to Friday, without public holidays when the policy names a calendar.
- Evidence requests are due 10 business days after the assessment date, unless the policy says otherwise.
- Committee papers are due on the date in the calendar, else 3 business days before the meeting.
- The earliest decision is the first committee whose papers are due on or after the response date. The delay is
  counted in business days from the target committee.

## Order of the findings

Exceptions first, then Conflict, Missing, Expired, Needs decision, At risk and Partly met, then by risk area:
identity and payment, ownership and screening, anti-bribery and tax evasion controls, subcontracting, information
security, data privacy, operational resilience, outsourcing, financial health and insurance, and the sourcing route.

## Ready or not

The pack is not ready for a decision while an exception is open or a check is in Conflict or Missing. It is ready
with conditions when only Expired, Partly met or Needs decision remain, and ready when every check is met.
````

## references/finding-sources.md

````markdown
# Finding the information for the supplier onboarding pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything. Never search the open web, and never look up the supplier's
directors or owners by name anywhere. Use only the screening results that are in the files.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Engagement request: supplier, service, countries, value, term, route and dates | "supplier request", "engagement request", the request ID (for example "SR-2026-0147"), "new supplier intake" | Source-to-pay intake module export, or the procurement site | Required (or the questionnaire) |
| 2 | Supplier questionnaire with the director's attestation, and the assurance answers | "due diligence questionnaire", "DDQ", "attestation", "assurance questionnaire", "security questionnaire" | Third-party risk management system export, or the supplier folder | Required (or the request) |
| 3 | Supplier evidence: an inventory of the supplier folder, the screening results, the ownership declaration and the supplier's documents (certificates, bank letter, test reports, accounts) | "supplier folder", "evidence", "screening", "ownership chart", "bank letter", "certificate", "continuity test" | Supplier folder in SharePoint or the document management system, screening tool export | Required |
| 4 | Requirements checklist, rating criteria, country bands, exception routing, value rules, risk standards and the committee calendar | "third-party risk taxonomy", "TPRM requirements", "rating criteria", "country risk bands", "value rules", "committee calendar" | Third-party risk team site, exported from the risk system | Strongly advised (else the skill's baseline checklist is used and the pack says so) |
| 5 | Draft contract and service description | "services agreement", "MSA", "statement of work", "draft contract" | Contract lifecycle management system or Legal's site | Strongly advised, needed for the contract terms |
| 6 | Vendor master and contract register extracts | "vendor master", "supplier master", "contract register" | ERP export, procurement site | Advised, for the history and the value counted for the route |
| 7 | Third-party risk policy | "third-party risk management policy", "TPRM policy", "supplier risk policy" | Policy library | Advised, for the response time, the papers deadline and business days |
| 8 | Earlier assessments of the supplier or its group | "third-party assessment", "due diligence report", the group's name | Third-party risk library | Advised, for ownership records and open conditions |
| 9 | Mail with the supplier, the requester and the risk owners | Messages that name the request ID or the supplier since the request date | Outlook | Advised |
| 10 | Onboarding channel or chat messages: committee dates and the risk owners' views | The supplier onboarding or third-party risk channel | Teams | Advised |

## How to search

1. Fix the window first: from the request date (or 90 days back when it is not known) to today. Use the request ID
   and the supplier's legal name as the main search words.
2. Files: use the Microsoft 365 search tool with the request ID and the supplier's name, for example
   "SR-2026-0147", "Tailspin Contact Services questionnaire", "Tailspin bank letter", "third-party risk policy",
   "rating criteria", "committee calendar". Prefer the newest file of each kind in the supplier folder. Take drafts
   only when nothing else exists, and say so: the scripts set aside drafts and unreadable scans themselves.
3. Mail: find the messages that name the request ID or the supplier since the request date, from the supplier
   contact, the requester and the risk owners. Read each message in full.
4. Teams: read the onboarding or third-party risk channel and chats for the same window. Keep only messages about
   this supplier or the committee dates.
5. Download each file into working/sdd-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each mail as an .eml file, or write one text file for mail and one for Teams messages in working/sdd-inputs/.

supplier-emails.txt, one block per message, each header on its own line:

```
From: Carlos Slattery <carlos.slattery@tailspintoys.com>
Sent: Friday, 6 November 2026 09:12
To: Christie Cline
Subject: SR-2026-0147: Tailspin evidence pack for your due diligence
<the message body, as written>
```

teams-messages.txt, one line per message:

```
[Fri 20 Nov 2026 08:50] Lidia Holloway (ABC/ATE specialist): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it, because the pack quotes it. If a message holds a date
of birth, an identity document number or bank account details, keep the message as it is: the scripts withhold
those details. Never repeat them in the chat.

## If something is missing

| Missing | What to do |
|---|---|
| Request and questionnaire | Stop. The scope cannot be set without them. Ask for them. |
| Supplier evidence | Stop and ask for the supplier folder or an inventory of it. |
| Requirements, rating criteria, routing rules or risk standards | Carry on with the skill's baseline checklist and say so. The pack names it on its Checks and Sources sheets. |
| Draft contract | Carry on, say that the contract terms could not be tested, and ask Legal for the draft. |
| Screening results | Carry on. Screening shows as Missing, and the third-party risk team is asked to run it. Never screen anyone yourself. |
| Committee calendar or policy | Carry on. The timeline shows the request, the assessment, the response date (10 business days) and the start, without a committee date. |
| Assessment date | Ask the user, then run load again with `--as-of YYYY-MM-DD`. |
````

## references/writing-the-pack.md

````markdown
# Writing narrative.json for the supplier onboarding pack

Start from `working/sdd-run/narrative_template.json` and save the result as `working/sdd-run/narrative.json`.
Read `evidence.md` in full first. It lists, for every finding, the requirement results, the questionnaire answers,
the exceptions, the mail and Teams messages that bear on it, and the source of every fact.

Write it in two passes. In "Tests each claim", write the headline, the summary and each finding's what, why and
action, then run `sdd.py check --stage tests`. In "Drafts the reply", write the approval, the questions, the drafts
and the manager note, then run `sdd.py check` without the stage.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure (a difference, a share),
  compute it with Python. Never do arithmetic in your head. The quickest way is a short Python script that reads
  analysis.json, holds your wording and writes narrative.json.
- Cite sources as [S1] or [S2, S5] after the fact they support, in the summary, each finding's "what", the
  approval recommendation and the answers to questions. The headline carries no tags, because it is shown large and
  the summary under it cites the sources. Drafts go to people, so they carry no [S#] tags either.
- Statuses are set by the scripts. Keep every id, title, status, recipient and subject as it is in the template.
- Report evidence against requirements. Never write that the supplier complies with the law, that its procedures
  are adequate or that it is safe to onboard. The ABC/ATE specialist and the Chief Procurement Officer decide.
- Do not resolve an exception. Say what the files show, why the rule routes it and who decides.
- A questionnaire answer is a claim. Say plainly when a document contradicts it, when nothing supports it, or when
  the supplier's own mail says something else (for example "refreshed every year" against training records that are
  444 days old).
- A draft, an unsigned document or an unreadable scan is not evidence. Name it, say why it was set aside and what
  would replace it.
- An earlier assessment is history. Use it as a lead to confirm (for example an owner recorded in 2025), never as
  evidence for today.
- Never write a date of birth, an identity document number or a bank account number, even if you saw one.
  Directors and owners who are private individuals appear as initials, as in the files.
- Formal British English, short plain sentences, full stops rather than semicolons, no contractions, no Markdown.
  Dates as "Monday 7 December 2026". Money as US$3,960,000. No adjectives such as "significant" without a number.

## Status words

| Requirement status | Meaning |
|---|---|
| Met | Final, in date, names the contracting company and covers the whole requirement |
| Partly met | Evidence exists but covers another group company, only some sites or only part of the requirement |
| Expired | The only evidence is past its age limit or validity on the assessment date |
| Missing | Nothing usable: not supplied, a draft, or unreadable |
| Conflict | Two sources disagree, or the contract falls short of the policy |
| Needs decision | The facts are clear but the policy asks a named person to decide |
| At risk | A date that the decision depends on is unlikely to be met |

Answers are Supported, Partly supported, Unsupported or Conflict.

## Fields

| Field | Content |
|---|---|
| headline | One sentence of at most about 300 characters, without [S#] tags: whether the pack is ready for a decision, the checks met, the exceptions and the date at risk. |
| summary | Two to four sentences: what is being bought from whom, the main problems with their sources, what is in order, and the timing. |
| findings[].what | One to three sentences: what the files show, with numbers, dates and [S#] after each fact. |
| findings[].why | One sentence: why it matters for this decision (the rule, the risk or the date). |
| findings[].action | One sentence: who does what, by when. Use the dates in evidence.md. |
| approval.recommendation | Two or three sentences for the Chief Procurement Officer: the proposed rating, whether the pack is ready, and what must happen first. Follow the verdict in the template. |
| approval.decision_asked | One sentence: the decision asked now (for example the route, or a later committee date). |
| approval.conditions | Three to six conditions to clear before or at approval, each one sentence. |
| questions | Five to nine questions the Chief Procurement Officer or the specialist is likely to ask, each with a suggested answer from the evidence and its sources. Cover the route and the value, the exceptions, the rating, the timing, anything unsupported and what is already in order. |
| drafts[].body | The message, ready to edit: greeting, why you are writing, the numbered items or points, the dates, a thank you and the user's first name as the signature. Never sent. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |

## The four drafts

1. To the supplier contact: every item in "Must cover" for the supplier, numbered, each with the document that
   would satisfy it, then the two dates (everything by the target date if the committee is to be met, and no later
   than the policy date). Polite, specific, one message.
2. To the ABC/ATE specialist: each exception with what the files show, the proposed rating and its factors, and the
   date by which you need the review. Ask, do not conclude.
3. To the requester, copying the category manager: the route rule and the value counted, why the reason given does
   not settle it, who decides, and what the dates mean for the start.
4. To Legal: each contract point (clause, what it says, what the policy needs).

When the files hold no draft contract or no Legal contact, the template has three drafts. Write what it holds.

## Example (one finding, from a different supplier)

```json
{
  "id": "F2",
  "title": "Fabrikam Field Services places part of the service but is not disclosed",
  "status": "Conflict",
  "what": "Clause 1.1 of the draft contract says that Fabrikam Field Services runs the night shift in Krakow [S6], while questionnaire answer Q11 says there are no subcontractors [S7]. No due diligence on Fabrikam Field Services was supplied [S5].",
  "why": "The routing rules send an undisclosed subcontractor that acts for the firm to the ABC/ATE specialist, and the policy needs written consent before it starts.",
  "action": "Refer it to the ABC/ATE specialist by Wednesday 25 November and ask the supplier for its role, sites and due diligence in the evidence request.",
  "confirm_with": "Lidia Holloway, ABC/ATE specialist"
}
```

Then run `python3 working/sdd-skill/sdd.py check --work working/sdd-run` and fix everything it lists.
````

## Its scripts (8): scripts/cwkit.py, scripts/make_sample_files.py, scripts/sdd.py, scripts/sdd_analyse.py, scripts/sdd_build.py, scripts/sdd_evidence.py, scripts/sdd_load.py, scripts/sdd_rules.py

## What a good run on its sample files finds

1. The bank letter names Tailspin Contact Solutions Ltd, an inactive group company (supplier S-10477), while the certificate, the questionnaire and the contract name Tailspin Contact Services Ltd, and the contract pays "the account in the bank letter" (Conflict, exception for the ABC/ATE specialist)
2. Litware places the outbound calls from Manila (contract clause 1.1), but questionnaire answer Q11 and the request say there are no subcontractors (Conflict, exception)
3. Ownership stops at Tailspin Group Holdings Ltd with 60 percent. The April 2025 assessment of the sister company recorded Morgan L. with 45 percent of the holding company, about 27 percent of the supplier, which is a lead to confirm (Partly met, exception)
4. Clause 5.2 of the draft contract allows 72 hours for incident notice, while the policy and the supplier's own answer say 24 hours (Conflict)
5. A tax evasion facilitation policy and a bribery and tax evasion risk assessment are claimed (Q13, Q14) but not supplied. The supplier's mail says only that its code of conduct covers tax (Missing)
6. The registry extract is 132 days old (limit 90) and the training records 444 days old (limit 365), although the supplier says training is refreshed every year (Expired)
7. Screening reports no matches, but Sam T. and the holding company had no adverse media check, and the bank letter's company, Litware and the owners behind the holding company were not screened (Partly met)
8. The information security certificate is issued to Tailspin Group Services Ltd and covers the United Kingdom only (Partly met)
9. The Leeds failover passed (3 hours 20 minutes against 4 hours), but the Manila test report is a draft and is set aside (Partly met, draft set aside)
10. The direct award counts US$3,960,000 over the full term with extensions, in the full tender band, so it needs a single-source justification from the Chief Procurement Officer. The reason given is a software contract in another lot (Needs decision)
11. Evidence due under the policy on Monday 7 December misses the papers for the committee on 3 December, so the decision is at risk of moving to 17 December (10 business days), after the signature date of 11 December (At risk)
12. Dates of birth, passport numbers and bank account details are withheld from every output, while incorporation, the attestation, the anti-bribery policy, the gifts register, whistleblowing, the contract's bribery terms and financial standing are in order (Pass (privacy check) and Met)

## What it gives back

- Onboarding pack with evidence status: Opens with the risk summary for approval, then every finding with its source, the exceptions for the ABC/ATE specialist, the rating, the route, the timeline and an approval block. Document.
- Gaps and follow-up drafts (unsent): One request to the supplier for every missing or out-of-date document, and notes to the specialist, the requester and Legal. Email drafts, never sent.
- Evidence workbook: Opens on a one-page summary with the evidence status by risk area and the items for review, then every requirement, answer, document and date tested. Workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
