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
