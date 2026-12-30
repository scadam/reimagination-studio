# Packaged skill: prepare-audit-committee-pack

Scenario page: "Help me with my audit committee deliverables" (Professional services; Audit senior).

## SKILL.md

````markdown
---
name: prepare-audit-committee-pack
description: |
  Prepares the audit committee deliverables for an audit senior on a client's annual compliance review. Reads the
  approval conditions, the firm's committee reporting standard and last year's report, re-performs every condition
  from the client's exports, ties each statement in the results summary to its workpaper and to the source data,
  checks notice clocks, export coverage, ratings, management responses, last year's actions and the committee
  timetable, and ranks the review notes to clear before the engagement partner's review. Delivers an Excel review
  notes workbook that opens on a visual summary, a Word draft of the report to the audit committee with a source for
  every statement, a one-page web summary and unsent drafts of the open items for the client. Use when asked to
  "help me with my audit committee deliverables", "draft the audit committee pack from the workpapers and
  findings", "tie each statement in the committee pack to its workpaper", "which review notes must I clear before
  the committee papers go out" or "list the open items for the client before the audit committee". Do NOT use for
  the condition-by-condition evidence map an approval holder prepares for its regulator (conditions-evidence-map),
  forming an audit opinion or deciding a rating, or sending anything to the client, the committee or the regulator.
metadata:
  category: audit
  icon: ShieldCheckmark
  version: "1.0.0"
---

# Audit committee pack

## Overview

This skill helps an audit senior prepare the deliverables for a client's audit committee: the report to the
committee with its findings and management responses, the review notes to clear before the engagement partner's
review, and the open items for the client. Cowork reads the rules, maps every statement to evidence, checks the dates
and gaps, and drafts the pack. The audit senior stays in charge: they confirm the scope and the sources, the client's
accountable executive approves management's responses, and the engagement partner decides every rating and approves
the pack. Scripts in `scripts/` do every calculation and build every file, so no figure, date or status is typed by
hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one
sentence at each step, and keep messages short.

## When to use

- Fieldwork is complete and the report to the audit committee is due with the committee papers.
- The engagement partner wants the review notes found and cleared before the review rather than after it.
- New evidence or a management response has arrived and the pack has to be tied out again.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- The approval holder's own condition-by-condition evidence map for its regulator. Use conditions-evidence-map.
- Forming the audit opinion, deciding a rating or accepting a management response. The skill proposes, and the
  engagement partner and the client decide.
- Planning the engagement or choosing samples. The skill works from the evidence already gathered.
- Several clients or approvals in one run. Run the pack once for each engagement.

## Quick start

```
User: "Help me with my audit committee deliverables"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/acp-inputs/
3. Reads the rules            acp.py load
4. Maps to evidence           acp.py analyse
5. Checks dates and gaps      read evidence.md, write narrative.json, acp.py check
6. Drafts the pack            acp.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-audit-committee-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-audit-committee-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-audit-committee-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/acp-skill/`. The references are in `$D/references/`.
2. Check that `acp.py`, `acp_load.py`, `acp_analyse.py`, `acp_build.py`, `acp_common.py`, `cwkit.py` and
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
   - "Use the sample files": made-up data for Contoso Advisory and its client Alpine Ski House, year to
     30 September 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the engagement's workpapers and findings, last year's committee report,
     the management responses, the committee papers date and the team's messages, and show you what I find before
     I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/acp-inputs/

- Sample files: run `python3 working/acp-skill/acp.py sample --out working/acp-inputs`. Tell the user these are 11
  made-up sources that stand in for what an audit senior uses before a committee (the client's approvals register
  and environmental data exports, the firm's audit management system export, last year's committee report,
  management responses, the firm's reporting standard, the company secretary's mail, the engagement team's Teams
  channel and the laboratory's receipt log), plus a guide that answers anything you would otherwise ask. Use the
  answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/acp-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the rules (task "Reads the rules")

1. Run `python3 working/acp-skill/acp.py load --in working/acp-inputs --work working/acp-run`.
2. Tell the user in three to five short lines what you found: the client, the approval and the period, which file
   plays which part (criteria, client exports, workpapers, last year's report, responses, standard, committee
   timetable), the committee date and the papers deadline, and anything set aside and why (an earlier export, draft
   responses the accountable executive has not approved, a guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions. The load
   prints "Ask the user:" lines for these:
   - No committee date or papers deadline: ask, then re-run load with
     `--committee-date YYYY-MM-DD --papers-due YYYY-MM-DD`. If the user does not know, go on: the pack lists the
     dates as a review note to confirm with the company secretary.
   - No engagement partner: ask, then re-run load with `--partner "<name>"`. The name goes in the approval block.
   - Period unclear: ask, then re-run load with `--period-start YYYY-MM-DD --period-end YYYY-MM-DD`.
   The run date is today unless the guide gives one (`--as-of YYYY-MM-DD` sets another). If the load ends with exit code 2, neither the conditions register nor a findings log was
   found: say what is needed and stop.

## Step 4: Map to evidence (task "Maps to evidence")

1. Run `python3 working/acp-skill/acp.py analyse --work working/acp-run`. It re-performs every condition on every row,
   ties each statement to its workpaper and the source data, rates the findings by the standard and ranks the review
   notes.
2. Tell the user in one or two lines how the statements map, for example: "9 of 18 conditions are supported on the
   evidence against 11 last year, and 8 of the 18 statements in the results summary tie. Four findings go to the
   committee and one rating needs the engagement partner's decision."
3. If it ends with exit code 2, a required source is missing. Say which one and stop.

## Step 5: Check dates and gaps (task "Checks dates and gaps")

1. Tell the user in one or two lines what the date checks found: the papers deadline, the latest date for the
   partner's review, the date the client must reply by, any review booked too late, any late notice or report, and
   any export that stops before the year end.
2. Read `working/acp-run/evidence.md` in full.
3. Write `working/acp-run/narrative.json` from `narrative_template.json`, following `references/writing-the-pack.md`.
   In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every paragraph, finding and answer cites its sources (S1, S2 and so on). Never cite a file that was set aside.
   - Keep the ids, ratings and statuses the scripts give. Where a rating needs a decision, say what the standard
     gives and why, and leave the choice to the engagement partner. `references/review-rules.md` has the rules.
   - A management assertion is not evidence: write "management says" and what the records show.
   - Write the headline, the summary, what the committee is asked to do, the results and prior-year commentary, why
     each finding matters, the decisions for the engagement partner, and five to nine questions the committee is
     likely to ask, with suggested answers and sources.
   - Draft one message per recipient in the template (the client's data owners and the engagement partner),
     covering every item listed and asking for a reply by the date given. Items for someone who is away go to the
     person covering. They are drafts and are never sent. Nothing goes to the regulator.
   - Never give a reason for anyone's absence, and never mention health, family or home circumstances.
4. Run `python3 working/acp-skill/acp.py check --work working/acp-run` and fix everything it lists.

## Step 6: Draft the pack and save (task "Drafts the pack")

1. Run:
   `python3 working/acp-skill/acp.py build --work working/acp-run --out working/acp-out --preparer "<user name and role>" --reviewer "<engagement partner, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Audit senior"). The reviewer is
   the engagement partner named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/acp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/acp-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the most urgent date, what the engagement
   partner must decide, which file to open first (the workbook opens on its Summary sheet), and that the web page is
   the one to share with a manager. Offer one next step: the open items for the client listed by owner with the
   reply date (from the "Questions and open items" sheet), the drafts placed in the user's Outlook drafts folder (only
   on their own data, and never sent), or a re-run when the client's replies arrive. If the request asked for
   the open items for the client, lead with them.

## Output

- **Review notes workbook (Excel).** Opens on a Summary sheet: key figures, the story, conditions by status this year
  against last year, the review notes with their status and who clears each, the checks, how to read the workbook
  and links to every sheet. Then Review notes, Findings, Tie-out, Condition results, Prior-year findings,
  Timetable, the monthly results the committee asked for, Records checked, Workpapers, Checks, Questions and open
  items, Drafts (not sent) and Sources.
- **Audit committee pack draft (Word).** The report to the audit committee: key figures and the result in brief,
  findings at a glance, what the committee is asked to do, scope and the period each source covers, results by
  condition group against last year, exceedances and notices, findings and management responses, last year's
  findings and whether the actions worked, decisions needed, the timetable to lodgement, the points to clear before
  issue, findings in detail, questions to expect, open items, drafts (not sent), how the pack was prepared, sources
  and an approval block. Every statement cites its source.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, conditions by
  status, what Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a
  note the audit senior can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or submit anything, never contact the client, the committee or the regulator, and
  never change a workpaper, a register or a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never use an earlier export of the same records or a draft response. Set it aside and say why.
- Never force a tie-out. Report a figure that differs from the evidence as Does not tie, with both figures.
- Never invent a figure, a date, a reason or a source. Mark what is not supported (Unsupported, Conflict, Outside
  period) and name who can confirm it.
- The engagement partner decides every rating and approves the pack. The client's accountable executive approves
  management's responses. The skill proposes and never decides.
- Keep personal details out of every output. Name client staff as the client's records do, give no reason for any
  absence and no health, family or home detail.
- The pack is a draft until the engagement partner approves it. Say so.
- Numbers come from the scripts. Do not copy figures from last year's report or from the results summary.

## Example

**Request:** "Help me with my audit committee deliverables" with the sample files.

**Result** (check values for the sample, never copy them into a pack): Alpine Ski House, approval AR-2024-031, year
to 30 September 2026. Re-performed on every row, 9 of 18 conditions are supported against 11 last year, with 2 not
met, 2 without evidence, 3 outside the period and 2 not yet due. Only 8 of the 18 statements in the results summary
tie. Workpaper N-1 was built on the interim noise export of 6 July 2026, so it reports one night noise exceedance
where the final export shows two (46.0 dB(A) on Wednesday 11 March and 45.4 dB(A) on Tuesday 14 July 2026), and
workpaper I-1 counted working days, while the INC-2603 written report took 9 calendar days against the 7 allowed.
Four findings go to the committee. F-2026-01 is High under clause 4.2 and repeats F-2025-01, while the findings log
says Medium, so the engagement partner decides. F-2026-03 (the BH-2 result for May: management says it was sampled,
the laboratory never received the sample) and F-2026-04 (a plan review reported as lodged, with no receipt) have
only drafts that Rowan D. has not approved, so both show Response awaited. "3 of 3 prior-year findings closed" does not
tie: two recurred and only F-2025-03 is closed and verified. The clearing log stops at Friday 31 July 2026. The
partner review is booked for Friday 4 December 2026, after the papers deadline of Thursday 3 December 2026 at 17:00,
so the 11 open review notes must be cleared by Tuesday 1 December 2026. An absence reason in the team channel stays
out of every output.
````

## references/finding-sources.md

````markdown
# Finding the information for the audit committee pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What an assurance engagement uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The criteria: approval conditions register with plan revisions, status terms, sign-off checklist and owners | "conditions register", "approval conditions", "compliance obligations", "AR-" plus the approval number | Client approvals folder in SharePoint, exported from the client's compliance system | Required |
| 2 | The client's data: monitoring, incident, clearing and offset exports, with the date each was taken and the period it covers | "monitoring export", "incident log", "clearing log", "offset records" | Engagement folder or audit file | Required to re-perform the conditions |
| 3 | The engagement's workpaper index, conclusions by condition, results summary, findings log and review notes | "workpaper index", "results summary", "summary schedule", "findings log", "review notes" | The firm's audit management system, exported to Excel | Strongly advised (without it each statement is tied to the source files) |
| 4 | Last year's report to the audit committee, with its findings, actions and the committee's requests | "audit committee report", "committee pack", "report to the audit committee" and the previous year | Firm document management system | Advised (last year's findings) |
| 5 | Management responses approved by the accountable executive, replies to queries and notices to the regulator | "management responses", "management comments", "responses to findings" | Client document in the audit file, or mail from the client | Advised (else every finding shows Response awaited) |
| 6 | The firm's committee reporting standard | "committee reporting standard", "reporting to those charged with governance", "methodology" | Firm methodology library | Advised (else the default rules in review-rules.md) |
| 7 | The committee date and the papers deadline | Mail from the company secretary, "audit committee", "papers", "deadline" | Outlook | Advised (else ask) |
| 8 | Engagement team messages | Review dates, client availability, late evidence | Teams channel of the engagement | Optional |
| 9 | Third-party evidence such as laboratory sample receipts | "sample receipt", "chain of custody", "laboratory report" | Laboratory portal download, Outlook | Optional |

## How to search

1. Fix the window first: the reporting period, and from its last day to today for replies and messages.
2. Files: use the Microsoft 365 search tool with the client and the period in the query, for example "Alpine Ski
   House conditions register", "monitoring export 2026", "workpaper index FY2026", "results summary committee pack",
   "audit committee report FY2025", "management responses 2026", "committee reporting standard". Prefer the newest
   export of each kind. Keep earlier exports only to show which one a workpaper used, and say so.
3. Mail: find the company secretary's message about the committee and the papers deadline, management's replies and
   any laboratory or third-party mail sent after the period ended. Read each one in full.
4. Teams: read the engagement team's channel for the same window. Keep only messages about the engagement.
5. Download each file into working/acp-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each message as an .eml file, or write the messages into one Word document per mailbox folder, one block per
message:

```
From: Company Secretariat <company.secretariat@alpineskihouse.com>
Sent: Wednesday, 18 November 2026 10:12
To: Elliot Woodward
Subject: Audit committee, Thursday 10 December 2026: papers deadline
<the message body, as written>
```

Teams messages go into one Word document named with "channel" in the file name, one line per message:

```
[Mon 16 Nov 2026 17:40] Jamie S. (Engagement partner): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it.

## If something is missing

| Missing | What to do |
|---|---|
| Conditions register and findings log | Stop. There is nothing to tie. Ask for them. |
| Monitoring exports | Carry on with the workpapers, say that no condition could be re-performed, and show it on the first page. |
| Workpaper index or results summary | Carry on. Tie each statement to the source files and add a review note to add workpaper references. |
| Last year's report | Carry on without the follow-up section and say so. |
| Management responses | Show every finding as Response awaited and name the accountable executive. |
| Reporting standard | Use the default rules in review-rules.md and mark every rating as a proposal. |
| Committee date | Ask once. Without it the timetable check is not run. |
````

## references/review-rules.md

````markdown
# Review rules the scripts apply

These are the rules `acp_analyse.py` applies. When the firm's own committee reporting standard is among the files,
its clause numbers are quoted and its working-day figures are used. When it is not, these defaults apply and every
rating is marked as a proposal for the engagement partner.

## Statement support

| Rule | What the script does |
|---|---|
| Every statement cites a workpaper | Each line of the results summary is matched to its workpaper in the index, with the workpaper's review status. Without an index, each statement cites the file, sheet and row. |
| The workpaper is reviewed before issue | A workpaper with no review date is Not reviewed, one with a reviewer and no date is In review. Both become a review note for the engagement partner. |
| Figures agree to the source for the whole period | Each figure is re-performed from the exports. Ties, Does not tie, Outside period (the export stops before the year end) or Unsupported (the figure rests on an assertion). |
| A workpaper uses the final export | A workpaper whose source stops before the period end, while a later export covers the year, is stale. The earlier export is set aside as superseded. |
| Carried-forward figures are re-tied | A figure from last year's report (such as clearing at the year end) is recomputed from this year's records. |
| An assertion is not evidence | A management reply that says something was done, with no document, leaves the condition at No evidence and the statement Unsupported. |
| Day counts follow the criterion | Notices run in hours from awareness. Written reports run in calendar days from the event unless the condition says working days. |

## Conditions

Status terms come from the approvals register when it has them: Evidence supports compliance, Evidence indicates
non-compliance, No evidence supplied, Evidence outside period, Not triggered, Not yet due. A limit is compared in its
own unit on every row. A monitoring series is counted per location against its frequency. A plan condition is checked
against the revision in force on each reading date, by effective date. A lodgement is checked against its due date and
the period. A condition due after the period end is Not yet due.

## Ratings (default, the same as the sample firm's standard)

| Rating | When |
|---|---|
| High | A limit exceeded more than once in the period, or a notice to the regulator that was late or not given. |
| Medium | A limit exceeded once, a report, plan or review lodged late or without evidence of lodgement, or two or more required monitoring results missing. |
| Low | One required monitoring result missing, or a record or receipt not filed. |
| Repeat | A finding on the same condition as a finding in last year's report is one level higher, unless the engagement partner records a reason. High stays High. |

Where the findings log gives a different rating, the finding is Needs decision. The engagement partner decides every
rating. The skill never changes one.

## Management responses

A response counts only when the accountable executive the client names has approved it, with an action, an owner and
a due date. A draft from another manager is set aside and the finding shows Response awaited.

## Last year's findings

| Status | When |
|---|---|
| Closed and verified | The action is done and this year's evidence shows the condition met, or a document proves the action. |
| Recurred | The action is reported done, but the same condition failed again this year. |
| Closed, not verified | The action is reported done, with no document and no test this year. |
| Open | The action is not done. |
| Overdue | The action is open after its due date. |

## Timetable

The papers deadline comes from the company secretariat (default five working days before the meeting). The
engagement partner's review ends two working days before the papers deadline, and the client is asked to reply two
working days before that. If that date has passed, the reply date is three working days after the run date. A partner
review booked after the latest date is At risk, and after the papers deadline it is Late.

## Privacy

A sentence in a message that gives a health, family or home reason for an absence is withheld on reading. Only the
dates of the absence and the name of the person covering are used, and items for the absent owner go to the person
covering.
````

## references/writing-the-pack.md

````markdown
# Writing narrative.json for the audit committee pack

Start from working/acp-run/narrative_template.json and save the result as working/acp-run/narrative.json. Read
evidence.md in full first. It gives the dates to use, every source, each condition re-performed on every row, the
findings with their proposed ratings and responses, last year's findings, the tie-out of every statement, the review
notes in rank order, the timetable, who is away and who covers, and the drafts to write.

The scripts have already written every figure, status, table and review note. You write only the words that need
judgement: the headline, the story, what the committee is asked to do, the commentary, why each finding matters,
the decisions, the questions to expect, the drafts and the note for the manager.

## Rules

- Take every number and date from evidence.md or analysis.json. If you need a new figure, compute it with Python.
  Never do arithmetic in your head. The quickest way is a short Python script that reads analysis.json, holds your
  wording and writes narrative.json.
- Cite sources as [S1] or [S2, S5] after the fact they support. Every paragraph, finding and answer cites at least
  one source. Use only the ids in evidence.md. Never cite a source that was set aside.
- Keep ids, titles, ratings and statuses exactly as the template gives them. The engagement partner decides every
  rating. Where a rating needs a decision, say what the standard gives and why, and leave the choice to the partner.
- A management assertion is not evidence. Write "management says" for a claim without a document, and say what the
  records show.
- Say plainly where sources disagree (the workpaper and the export, management and the laboratory, the checklist and
  the papers deadline).
- Name client staff exactly as the client's records do (Sam T., Rowan D.). Never give a reason for anyone's absence,
  and never mention health, family or home circumstances. Say only that the person is away until a date and who
  covers.
- Nothing goes to the regulator. Drafts go to the client's data owners and the engagement partner. They are drafts:
  nothing has been sent, agreed or approved by Cowork.
- Formal British English, short plain sentences, no contractions, no semicolons, no Markdown, no bold-lead lists.
  Dates like "Friday 27 November 2026". Use "rather than" over "not X, Y". No adjectives such as "significant"
  without a number.

## Fields

| Field | Content |
|---|---|
| headline | One sentence of at most 300 characters: how many statements tie, the main reasons the pack cannot go yet, and the date at risk. |
| summary | Two to four sentences with citations: the condition results against last year, the findings and responses, what does not tie and why, and the timetable. |
| purpose | One paragraph for the committee: what the report covers and what the committee is asked to do (note the results, consider the findings and responses, and agree that the annual compliance report can be lodged by the statutory deadline once the open items are cleared). Cite sources. |
| results_commentary | Two to four sentences on the results by condition group against last year, with the reasons for the changes. Cite sources. |
| prior_year_commentary | Two or three sentences on whether last year's actions worked, naming the findings that recurred and the one closed and verified. Cite sources. |
| findings[].why | One or two sentences on why the finding matters to the committee: the condition, the risk of regulatory action, a repeat, or a deadline. Cite sources. |
| decisions[].decision | One sentence per decision for the engagement partner, worded as a request: what must be decided, by when and the options. |
| questions | Five to nine questions the audit committee or the engagement partner is likely to ask, each with a suggested answer from the evidence and its `sources`. Cover the exceedances, the repeat findings, the missing result, the unsupported lodgement, the clearing headroom, the responses awaited and whether the report can be lodged on time. |
| drafts | One message per recipient in the template, never sent: `to` (keep the template's), `cc`, `subject`, `body` and `purpose`. Cover every item listed for that recipient. Ask for a reply by the date in `_reply_by`, written as "Friday 27 November 2026". Sign with your first name on its own line. Keep `_items` and `_reply_by` as they are. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never show time saved as money. |

## Example (one finding and one draft, from a different engagement)

```json
{
  "id": "F-2026-02",
  "title": "Dust deposition above the limit at monitor D3",
  "severity": "Medium",
  "status": "Agreed",
  "why": "The limit was exceeded once and the notice reached the regulator in time [S2]. The committee will want to see that the new wheel wash, due by Friday 26 February 2027, keeps the April results below the limit [S5]."
}
```

```json
{
  "to": "Nestor Wilke, Operations manager",
  "cc": "",
  "subject": "Dust monitor D3: two records for the committee pack",
  "purpose": "Ask for the April results and the wheel wash order before the partner's review",
  "body": "Hello Nestor,\n\nThe committee pack reports one dust result above the limit at monitor D3 in March. To show the committee that the action is under way, could you send me the April results and the purchase order for the wheel wash by Friday 27 November 2026?\n\nThank you,\nDebra",
  "_items": ["Send the April results for monitor D3", "Send the wheel wash purchase order"],
  "_reply_by": "2026-11-27"
}
```

Then run `python3 working/acp-skill/acp.py check --work working/acp-run` and fix everything it lists.
````

## Its scripts (7): scripts/acp.py, scripts/acp_analyse.py, scripts/acp_build.py, scripts/acp_common.py, scripts/acp_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Night noise was above the 45 dB(A) limit twice (46.0 on Wednesday 11 March and 45.4 on Tuesday 14 July 2026). Workpaper N-1 and results summary line 7 say once, because N-1 was built on the interim export of 6 July 2026, which is set aside (Does not tie (stale workpaper))
2. F-2026-01 is Medium in the findings log, but clause 4.2 of the standard gives High for two exceedances in one year, and it repeats F-2025-01 (Needs decision (engagement partner))
3. The INC-2603 written report was lodged 9 calendar days after the event against the 7 allowed. Workpaper I-1 counted 7 working days, so line 9 shows 4 of 4 on time (Does not tie, condition I2 Not met)
4. The BH-2 result for 13 May 2026 is missing. Management says it was sampled and the report is awaited, but the laboratory's receipt log shows the bottle never arrived (Conflict, condition G1 No evidence)
5. The Water Management Plan review is reported as lodged in June 2026, with no receipt, and the plans register still shows 27 June 2025 (Unsupported, condition G3 No evidence)
6. Line 16 says "3 of 3" prior-year findings are closed, but two problems recurred after the actions (Does not tie (1 of 3 closed and verified))
7. The clearing log, taken on 4 August 2026, stops at 31 July: 7.2 ha of the 8.0 ha allowed, with two months missing (Outside period (C1 to C3), open item for Mika L.)
8. F-2026-03 and F-2026-04 have only the environment manager's draft responses, which Rowan D. has not approved (Drafts set aside, Response awaited)
9. The partner review is booked for Friday 4 December 2026, after the papers deadline of 17:00 on Thursday 3 December, while the standard asks for it by Tuesday 1 December (At risk (first review note), check failed)
10. A team channel message gives a personal reason for a client employee's absence (Withheld from every output, items go to Rowan D. as cover (Pass))
11. Clean passes: plan revisions B then C applied by effective date, 4 of 4 notices within 24 hours, 16.0 ha planted by 18 June 2026 and the survey lodged on 26 August 2026, last year's 2.4 ha of clearing, and the receipt REC-0019 that closes F-2025-03 (Ties, Supported, Closed and verified)

## What it gives back

- Audit committee pack draft with sources: The report to the audit committee with the findings, ratings, management responses, last year's actions and the timetable, and a source for every statement. Document.
- Review notes list: Opens on a one-page summary with the review notes to clear before the partner's review, the tie-out of every statement and the checks. Workbook.
- Open items for the client: Each open item with its owner and reply date, with drafts to the client that are never sent. Ask Cowork.
- What Cowork did: A one-page summary of the run and the KPI it moves, to share with a manager. Web page.
