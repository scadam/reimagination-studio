# Packaged skill: hr-system-change-impact-and-design-pack

Scenario page: "Help me with HR system change intake and release checks" (Healthcare and life sciences; HR systems analyst).

## SKILL.md

````markdown
---
name: hr-system-change-impact-and-design-pack
description: |
  Prepares the design review pack for one HR system change request for an HR systems analyst. Traces each
  numbered requirement to the approved pay policy and country addenda, reads a dated read-only configuration export,
  follows every code the change creates, retires or excludes to the pay rules, mappings and reports that use it,
  checks the regression evidence and the release calendar, and drafts the owner notes and the release note.
  Delivers an Excel test checklist and evidence log that opens on a visual summary, a Word change impact assessment
  and a one-page web summary. Use when asked to "help me with HR system change intake and release checks",
  "prepare the design review pack for this HR system change request", "check this change request against the pay
  policy and the configuration", "show the disagreements first, with both sources", "which pay rules, mappings and
  reports does this change touch" or "build the test checklist for this change". Do NOT use for Microsoft 365 or
  other IT changes, for making or moving configuration in the HR system, or for deciding pay policy.
metadata:
  category: hr
  icon: ClipboardTask
  version: "1.0.0"
---

# HR system change impact and design pack

## Overview

This skill helps an HR systems analyst take one change request, such as a new allowance or an eligibility rule, to
the design review. Cowork reads the request, reads the configuration, traces the impact and drafts the pack. The
analyst stays in charge: they choose the information, policy owners settle policy questions and the HR systems lead
approves the design. Scripts in `scripts/` do every check and build every file, so no number or status is typed by
hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one
sentence at each step, and keep messages short.

## When to use

- A change request to the HR system has been approved for design and the design review pack is due.
- The request must be checked against the approved pay policy and each country addendum before anything is built.
- A pay, time or allowance change must be traced to every rule, mapping and report it touches, with the tests that
  prove it.
- Someone wants to try the scenario with the Contoso Health Services sample files.

## When NOT to use

- Changes to Microsoft 365 services or other IT systems.
- Building, moving or switching on configuration in the HR system. This skill reads a dated export only.
- Deciding pay policy. The pack shows where the request departs from policy and names who decides.
- Reading individual employee records. Aggregated counts are enough.

## Quick start

```
User: "Help me with HR system change intake and release checks"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/hrc-inputs/
3. Reads the request          hrc.py load
4. Reads the configuration    hrc.py analyse
5. Traces the impact          read evidence.md, write narrative.json, hrc.py check
6. Drafts the pack            hrc.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/hr-system-change-impact-and-design-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/hr-system-change-impact-and-design-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name hr-system-change-impact-and-design-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/hrc-skill/`. The references are in `$D/references/`.
2. Check that `hrc.py`, `hrc_load.py`, `hrc_analyse.py`, `hrc_build.py`, `hrc_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the checks.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   request", "Reads the configuration", "Traces the impact", "Drafts the pack". Move each to in progress and
   completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Health Services, a fictional hospital group, for a pay change
     due in December 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the change request, the configuration export, the test evidence, the
     release notes and the messages about the request, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/hrc-inputs/

- Sample files: run `python3 working/hrc-skill/hrc.py sample --out working/hrc-inputs`. Tell the user these are 12
  made-up sources that stand in for what an HR systems analyst uses before a design review (the service request,
  the HR system configuration export, the test tool, the release folder, the policy library, HR analytics, Outlook
  and Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork
  asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/hrc-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the request (task "Reads the request")

1. Run `python3 working/hrc-skill/hrc.py load --in working/hrc-inputs --work working/hrc-run`.
2. Tell the user in three to five short lines what you found: the change request and its number of requirements,
   the countries, the target release with the design review and freeze dates, which file plays which part, and
   anything set aside and why (a draft policy version, an employee-level list, a guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - More than one change request: ask which, then re-run load with `--cr "<ID>"`.
   - No change calendar: ask for the freeze date of the target release, then re-run load with
     `--freeze YYYY-MM-DD`.
   - No countries in the request: ask, then re-run load with `--countries UK,IE`.
   - The HR systems lead's name, only if no file names one. It goes in the approval block.
   If load ends with exit code 2, the change request or the configuration export is missing. Stop and say which,
   and what it should contain.

## Step 4: Read the configuration (task "Reads the configuration")

1. Run `python3 working/hrc-skill/hrc.py analyse --work working/hrc-run`.
2. Tell the user in one or two lines what the configuration shows, for example: "The export of 17 November 2026
   holds 10 pay rules, 8 mappings and 4 reports. The change touches 23 of them, and 13 have an open finding."
   Mention any check that is a Warning or a Fail in one more line.

## Step 5: Trace the impact (task "Traces the impact")

1. Read `working/hrc-run/evidence.md` in full.
2. Write `working/hrc-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-pack.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every fact cites its source (S1, S2 and so on). A Conflict shows both sources side by side.
   - Keep every finding's id, status and severity. Never decide a policy question: give the options and name the
     owner.
   - Describe test data by role and condition. Never copy an employee identifier or an individual's pay.
   - Write five to eight questions the HR systems lead is likely to ask, with suggested answers and sources.
   - Write the owner notes the template lists and the release note draft. They are drafts and are never sent.
3. Run `python3 working/hrc-skill/hrc.py check --work working/hrc-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/hrc-skill/hrc.py build --work working/hrc-run --out working/hrc-out --preparer "<user name and role>" --reviewer "<HR systems lead, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "HR systems analyst"). The
   reviewer is the HR systems lead named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/hrc-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/hrc-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the decisions needed and who takes
   them, which file to open first (the workbook opens on its Summary sheet, the change impact assessment is for the
   design review) and that the web page is the one to share with a manager. Offer one next step, such as putting
   the owner notes into the user's Outlook drafts when they worked on their own data (as drafts only, never sent),
   or re-running after a decision is recorded.

## Output

- **Test checklist and evidence log (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the
  objects the change touches and which have an open finding, the items for review with their status, the checks
  and how to read the workbook. Then the Impact matrix (disagreements first), Findings, Test checklist (new tests
  and the regression selection), Evidence log, Requirements trace, Decision log, Workforce in scope, Checks,
  Questions and open items, Drafts (not sent) and Sources.
- **Change impact assessment (Word).** Key figures, the result in brief, findings at a glance, who is affected by
  country, requirements against policy, the impact matrix, tests and evidence, release dates, the decision log, the
  release note draft, findings in detail, questions to expect, drafts, how the pack was prepared, sources and an
  approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the picture of
  the impact, the steps, the items for review, how to read them, the KPI this work moves and a note the analyst can
  send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never open, change, move or switch on anything in the HR system, never send a message and never
  change a source file. The configuration comes from a dated export.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never use a draft or consultation version of a policy as policy. Name the version that was set aside.
- Never decide policy or resolve a disagreement between the request, the policy and the configuration. Show both
  sources and name who decides.
- Never invent a number, a date, a reason or a source. Mark what the files do not support and name who can
  confirm it.
- Keep people out of the pack: aggregated counts only, test data by role and condition, never an employee
  identifier or an individual's pay.
- Owner notes and the release note are drafts until the user sends them. Nothing is sent by Cowork.
- The pack is a draft until the HR systems lead approves the design. Say so.

## Example

**Request:** "Help me with HR system change intake and release checks" with the sample files.

**Result** (check values for the sample, never copy them into a pack): CR-2026-118 has 9 requirements and touches
23 configuration objects, 13 of them with an open finding. 11 findings: 5 conflicts or gaps, 6 decisions. The
request starts the allowance in Ireland on 1 January 2027 but the approved addendum starts it on 1 February 2027,
and retiring ALW-WKD-OLD on 1 January would leave the 410 Irish ward nurses with no weekend pay for 5 weekends.
PAY-040 would prorate the hourly allowance again for 520 part-time staff, EARN-0215 takes a flat amount, no test
covers weekend on-call hours, RPT-044 still reads the retired code, and night hours (35,050 of 116,450 weekend hours
in October) need a policy decision. 28 tests are needed (14 new, 14 regression), and 10 of the 14 regression results
are current. Only 5 working days lie between the design review and the freeze. The draft Ireland addendum and an
employee-level list were set aside.
````

## references/finding-sources.md

````markdown
# Finding the information for an HR system change pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything. The HR system itself is never opened or changed: use the
dated export the analyst saved.

## What a large organisation uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The change request with numbered requirements, scope, countries, target release and dates | "CR-", "change request", "HR change form", "service request" | Service management tool export, or the HR systems SharePoint site | Required |
| 2 | Read-only configuration export: pay rules, allowance codes, integration mappings to payroll and finance, reports, eligibility groups | "configuration export", "config report", "pay rules export", "integration mappings", "report catalogue" | HR systems site, exported from the HR system (cloud HCM) on a stated date | Required |
| 3 | Regression library and evidence log | "regression library", "test evidence", "test results", "evidence log" | Test management tool export or the release folder | Strongly advised |
| 4 | Release notes and change calendar | "release notes", "change calendar", "release schedule", "change freeze" | HR systems release folder | Advised (else ask for the freeze date) |
| 5 | Global pay policy and the country addenda, with version and status | "pay policy", "allowances policy", "addendum", "country supplement" | Policy library | Advised (else the policy sheet of the export is used) |
| 6 | HR system change and release standard | "change standard", "release procedure", "design review checklist" | HR systems process library | Optional (the fallback rules in release-check-rules.md apply) |
| 7 | Aggregated workforce counts and hours | "headcount by site", "workforce summary", "weekend hours" | HR analytics site | Optional (sizes who is affected) |
| 8 | Mail about the request | Replies from the requester, policy owners, payroll and finance | Outlook | Optional |
| 9 | Release channel messages | Freeze dates, capacity, known gaps in evidence | Teams | Optional |
| 10 | The last approved design review pack | "design review pack", "impact assessment" | HR systems site | Optional (open items carry forward) |

## How to search

1. Start from the change request. Find its ID (for example "CR-2026-118") and search for it in files, mail and Teams.
2. Files: search with the ID and the words above, for example "CR-2026-118", "configuration export November 2026",
   "regression library", "release notes", "pay policy addendum". Prefer the newest dated export. Ignore personal
   copies and drafts unless nothing else exists, and then say so.
3. Mail: read the messages that name the change request or the codes it touches, from the date it was raised.
4. Teams: read the HR systems release channel for the same window. Keep only messages about the release or the
   request.
5. Download each file into working/hrc-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Write one text file for mail and one for Teams messages in working/hrc-inputs/.

change-request-mail.txt, one block per message:

```
From: Grady Archie <grady.archie@contoso.com>
Sent: Wednesday, 18 November 2026 14:55
To: Ashley McCarthy
Subject: ALW-WKD and earning code EARN-0215
<the message body, as written>
```

release-channel-messages.txt, one line per message:

```
[Mon 16 Nov 2026 09:05] Adele Vance (HR systems release manager): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the findings quote it.

## What never to bring in

- Employee-level extracts (names, employee IDs, individual pay). If one arrives, the scripts set it aside. Do not
  copy rows from it into any text.
- Drafts or consultation versions of a policy as if they were policy. Bring them in only so that they can be named
  and set aside.

## If something is missing

| Missing | What to do |
|---|---|
| Change request | Stop. There is nothing to trace. Ask for it. |
| Configuration export | Stop. The impact cannot be traced without it. Ask for a dated, read-only export. |
| Regression library | Carry on. Every test is new, and say that no evidence could be checked. |
| Change calendar | Carry on and ask for the freeze date of the target release, then re-run load with `--freeze`. |
| Policy library copy | Carry on with the policy sheet of the export and say so. |
| Workforce counts | Carry on without counts of staff affected and say so. |
````

## references/release-check-rules.md

````markdown
# The checks the scripts run, and the rules behind them

The scripts use the organisation's own change and release standard when one is supplied (its clause numbers are
cited), and these fallback rules when it is not. Nothing here changes the HR system or decides policy.

## Fallback rules

| Rule | Fallback | Taken from the standard when it says |
|---|---|---|
| Working days between the design review and the change freeze for a pay change | at least 10 | "at least N working days between the design review and the change freeze" |
| Age of regression evidence | at most 90 days, and run after the last change to its object | "within the last N days" |
| Age of the configuration export | at most 14 days on the run date | (fallback only) |
| Handover of the pack | at least one working day before the design review | "at least one working day before the design review" |
| Evidence that counts | expected and actual results (payslip preview, file comparison, report tie-out). A run log alone does not count | "A run log alone is not evidence" |
| Test data | roles and conditions only, never employee-level data | "Test data is described by role and condition" |

## What each check looks for

| Check | How |
|---|---|
| Dates by country | Each country's start date in the request against the approved addendum for the same clause. A draft or consultation version is set aside and named when the request follows it. |
| Coverage gap | A code retired before the new allowance starts in a country leaves staff with no payment between the two dates. |
| Rate | The requested percentage or amount against each approved addendum. |
| New code | The code the request creates must not be used by any rule, mapping or report. |
| Retirement | Every active rule, mapping and report that uses the retired code must be covered by a requirement (the policy rule that a pay element is retired only when nothing uses it). |
| Overlaps | Each hourly or percentage allowance paid to the same staff group: an hour that qualifies for two allowances is paid once. An overlap the request names needs an exclusion and a test, one it does not name needs a policy decision. |
| Proration | A proration rule for part-time staff must not prorate an allowance that is already paid per hour worked. |
| Payroll earning type | A mapping reused for an allowance paid per hour must accept hours and a rate. |
| Excluded groups | A group the request excludes must be identifiable in the configuration. |
| Test evidence | Each selected regression test: run after its object's last change, within the age limit, with real evidence, and a pass result. |
| Claims in the request | "Only this report", "same mappings" and "no new tests" are tested against the trace. |
| Calendar | Working days to the freeze, decisions dated after the freeze, and the next release against the effective date. |
| Privacy | Employee-level files are set aside and no identifier reaches the pack. |

## Statuses

| Status | Meaning |
|---|---|
| Conflict | The request, the policy or the configuration disagree. Both sources are shown. |
| Gap | Something the change needs is missing from the request, the configuration or the tests. |
| Needs decision | A person must decide before the rule can be built. The owner is named. |
| Recheck | A test passed, but its evidence does not prove the current configuration. |
| At risk | A date cannot be met under the rules. |
| Unsupported | A claim in the request is not supported by the trace. |
| Supported | The files agree and nothing needs doing. |

Objects in the impact matrix also show Ready to build (no finding stands in the way) and No change, checked.
Tests show Blocked by a decision, Recheck, Update expected result, Ready to write or Re-run.

## Severity and order

High when an error would reach pay or stop go-live, Medium when a decision, a recheck or a date stands in the way,
Low for clean results. Findings are ranked by severity, then by status in the order above, then by the order of
the requirements in the request. The impact matrix shows the object behind each finding first, then the other
objects with a finding, then those ready to build, then those checked with no change.
````

## references/writing-the-pack.md

````markdown
# Writing narrative.json

Start from working/hrc-run/narrative_template.json and save the result as working/hrc-run/narrative.json. Read
evidence.md in full first. It lists, for every finding, the facts with their sources, where the evidence sits, the
owner, the basis for why it matters and for what to do, and the decision needed. The scripts have already decided
every number, every status and every owner. You write the words around them.

## Rules

- Take every number from evidence.md or analysis.json. When you need a new figure, compute it with Python. Never do
  arithmetic in your head. The quickest way is a short Python script that reads analysis.json, holds your wording
  and writes narrative.json.
- Cite sources as [S1] or [S2, S5] after each fact in the summary, findings, sections and answers. Use only the
  ids in the sources list. The headline, the drafts and the release note carry no citations.
- Keep each finding's id, status and severity exactly as in the template. A finding's title may be shortened, never
  softened. A Conflict shows both sources, side by side, in its "what".
- Name codes, rules, reports and tests exactly as the configuration export writes them (ALW-WKD-OLD, PAY-040,
  RPT-044, RT-110). Name people with their role the first time ("Isaiah Langer, Reward manager, Ireland").
- Never invent a reason, a date, a number or a decision. If the files do not say why, say what is known and who can
  confirm it. Never decide a policy question. Present the options and name the policy owner.
- Describe test data by role and condition ("a part-time nurse who works a Saturday night shift"). Never name an
  employee, an employee ID or an individual's pay, even if a file you were given contains them.
- Never say anything was sent, approved, released or changed. Drafts are drafts. The HR systems lead approves the
  design.
- Formal British English, full sentences, no contractions, no semicolons, no Markdown. Plain words: say "the HR
  system", never a product name. Dates in prose as "Monday 30 November 2026". No adjectives such as "significant"
  without a number.

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most 300 characters: whether the request can go to design sign-off as written, and the two or three things that stop it. No citations here, because the summary carries them. |
| summary | Two to four sentences: the conflicts with policy, the hidden dependencies, the state of the test evidence and the dates. Each sentence cites its sources. |
| findings[].title | Keep the template's title unless it is unclear. |
| findings[].what | Two to four sentences: what the files show, with both sources for a conflict and the counts from evidence.md. |
| findings[].why | One or two sentences: what would go wrong in pay or records if it were built as requested, and for whom. |
| findings[].action | One or two sentences: what to do, who does it and by when, from the "What to do (basis)" line and the decision log. |
| sections.scope | Three or four sentences for the section on what changes and who is affected: the change, the countries and staff in scope, and the dates by country. |
| sections.design | Three or four sentences on the proposed design: the new rules and code, what retires and when, the exclusions and the proration change, and what waits for a decision. |
| sections.tests | Three or four sentences on the tests: the new tests, the regression selection, what the evidence shows and what must be rerun before the freeze. |
| sections.release | Two or three sentences on the dates: the design review, the freeze, the build window, the decisions that land late and the fallback. |
| questions | Five to eight questions the HR systems lead or a policy owner is likely to ask at the design review, each with a suggested answer from the evidence and its sources. Cover the start dates, overlaps, the retirement, the test evidence, the release slot and who is affected. |
| drafts[] | One short note per recipient in the template (to and purpose are filled in). Write subject and body: greeting, the one decision or fact you need with the date it is needed, why in one sentence, and a sign-off with the preparer's first name. No [S1] citations in a message: name the file or message instead. Under 1,200 characters each. |
| release_note.body | The draft entry for the release notes, for HR, payroll and finance readers: what changes and from when in each country, who is affected (staff groups, not people), what payroll and finance will see, what is still to be decided, and how to roll back. Six to ten short lines, each a full sentence. Name the change request. No citations. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity for the HR systems team. Never money for time saved. |

## Example (one finding, from a different change)

```json
{
  "id": "F2",
  "status": "Conflict",
  "title": "PAY-510 would prorate the hourly night allowance a second time for part-time staff",
  "what": "R4 pays the night allowance on each hour worked [S1]. PAY-510 prorates every allowance for part-time staff by their FTE and excludes nothing [S2]. Policy 3.6 says an hourly allowance is not prorated again [S5]. 340 part-time staff are in scope [S7].",
  "why": "A part-time nurse on 0.5 FTE would receive half of the allowance for each night hour she works.",
  "action": "Exclude the night allowance from PAY-510 in the design and change the expected result of RT-212. Owner: the HR systems analyst, before the design review."
}
```

Then run `python3 working/hrc-skill/hrc.py check --work working/hrc-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/hrc.py, scripts/hrc_analyse.py, scripts/hrc_build.py, scripts/hrc_common.py, scripts/hrc_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. The request starts the allowance in Ireland on 1 January 2027, but the approved Ireland addendum (version 2) starts it on 1 February 2027. Retiring ALW-WKD-OLD on 1 January would leave the 410 Irish ward nurses without weekend pay for 5 weekends (Conflict)
2. The earlier Irish date comes from version 3 of the addendum, a consultation draft, which is set aside and not used (Set aside (check))
3. PAY-040 prorates every allowance for part-time staff, so it would prorate the new hourly allowance a second time for 520 part-time nurses (policy 4.4) (Conflict)
4. EARN-0215 takes a flat amount, so "the same mappings" cannot carry hours and a rate. Payroll proposes EARN-0216 and needs the request by Friday 27 November 2026 (Conflict)
5. Weekend hours paid as on-call (5,050 in October) have no exclusion and no test. RT-125 covers night hours only (Gap)
6. RPT-044 still reads ALW-WKD-OLD and is not in the request, which says RPT-031 is the only report, so policy 7.3 blocks the retirement. Nursing finance asks to keep the code until January (Gap)
7. Weekend night hours (35,050 of 116,450 in October, 30.1%) qualify for both the night premium and the new allowance, and the request does not say which pays (Needs decision)
8. 76 staff on fixed monthly pay (R9) cannot be identified in the configuration. Their contracts are flagged in another system (Needs decision)
9. All 14 selected regression tests show Pass, but RT-110 and RT-111 ran before PAY-014 changed on 9 October 2026 and RT-140 and RT-141 rest on a run log only. Open item OI-1 of the last pack is carried forward (Recheck)
10. Only 5 working days lie between the design review and the change freeze, against at least 10, and the Ireland pay committee meets after the freeze (At risk)
11. The request says no new tests are needed, but the change needs 14 new tests and 14 regression tests (Unsupported)
12. An employee-level list with hourly pay, sent for testing, is set aside. Test data is described by role and condition (Set aside (check))
13. The 25 percent rate and the start dates for the United Kingdom and Germany agree with the approved policy, and the German works council has agreed (Supported)

## What it gives back

- Change impact assessment: Every finding with its sources, who is affected in each country, the decisions needed and an approval block. Document.
- Test checklist and evidence log: Opens on a one-page summary with the impact picture, then the impact matrix, the tests, the evidence and the decision log. Workbook.
- Release note draft: The release note for the December release and four notes to the owners who must decide, all as drafts. In the document and the workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
