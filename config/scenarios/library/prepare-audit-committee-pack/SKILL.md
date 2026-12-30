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
