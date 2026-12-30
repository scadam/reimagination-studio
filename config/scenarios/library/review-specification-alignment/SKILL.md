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
