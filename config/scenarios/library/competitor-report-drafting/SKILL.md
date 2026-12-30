---
name: competitor-report-drafting
description: |
  Prepares the weekly competitor and market intelligence brief for a strategy and market analyst. Sweeps the news
  and filings export, the regulatory register extract, last week's brief and any bought-in report, resolves company
  names against the approved watch list, grades every finding by the source hierarchy, flags what is new, changed or
  withdrawn since the last released brief, checks the bought-in report's claims against the register and drafts the
  brief and its implications with a source for every finding. Delivers an Excel change log that opens on a visual
  summary, a Word competitor brief and a one-page web summary. Use when asked to "help me write a competitor and
  market intelligence brief", "prepare the competitor intelligence report for this period", "collect everything on
  the watch list since the last update", "compare this update with the external report" or "what changed at our
  competitors this week". Do NOT use for a board or committee paper on the findings, research on individuals,
  forecasting a competitor's intentions or any non-public competitor information.
metadata:
  category: analysis
  icon: Search
  version: "1.0.0"
---

# Competitor and market brief

## Overview

This skill helps a strategy and market analyst write the weekly competitor and market intelligence brief. Cowork
sweeps the sources, grades the evidence, flags what changed and drafts the brief. The analyst stays in charge: they
choose the information and review the exclusions, the names to check and the changes, and the head of strategy
decides what the findings mean and releases the brief. Scripts in `scripts/` do every grading, comparison and count
and build every file, so no grade or number is typed by hand. This may be the user's first time with Cowork, so be
welcoming, say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The weekly competitor brief is due, or a strategy review or pricing committee needs a sweep since the last brief.
- A bought-in report has arrived and its claims need checking against the team's own evidence.
- The head of strategy asks what changed at the competitors on the watch list.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Turning the findings into a board or committee paper. The brief informs that paper.
- Sources that are not public, or a competitor's price, quote or plan passed on by a customer or a colleague.
- Research on individuals beyond their announced role, or forecasting a competitor's intentions.
- Several watch lists or markets in one run. Run the brief once for each approved watch list.

## Quick start

```
User: "Help me write a competitor and market intelligence brief"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/cmi-inputs/
3. Sweeps the sources       cmi.py load
4. Grades the evidence      cmi.py analyse
5. Flags what changed       read evidence.md, write narrative.json, cmi.py check
6. Drafts the brief         cmi.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/competitor-report-drafting; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/competitor-report-drafting 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name competitor-report-drafting 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/cmi-skill/`. The references are in `$D/references/`.
2. Check that `cmi.py`, `cmi_load.py`, `cmi_analyse.py`, `cmi_build.py`, `cmi_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the grading.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Sweeps the
   sources", "Grades the evidence", "Flags what changed", "Drafts the brief". Move each to in progress and completed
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
   - "Use the sample files": made-up data for Contoso Utilities, the competitor brief for 9 to 15 November 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this week's news and filings export, your watch list and source
     hierarchy, last week's brief, any bought-in report and the related mail and Teams messages, and show you what I
     find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/cmi-inputs/

- Sample files: run `python3 working/cmi-skill/cmi.py sample --out working/cmi-inputs`. Tell the user these are 13
  made-up sources that stand in for what a strategy analyst uses each week (the media monitoring export with the
  watch list and source hierarchy, the regulatory register extract, the pricing team's tariff tracker, last week's
  brief and an unreleased draft of it, a bought-in industry outlook, internal market notes, the switching report, the
  market intelligence procedure, three Outlook messages and the strategy team's Teams channel), plus a guide that
  answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table. Never search the
  web for the sample companies: they are made up.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/cmi-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose. The four sample files on the scenario page (export, industry report, internal notes and previous
  brief) work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it. Sweep public web sources only when the user asks and tenant settings allow it, and only the source types
  and outlets in their hierarchy, as `references/finding-sources.md` describes.

## Step 3: Sweep the sources (task "Sweeps the sources")

1. Run `python3 working/cmi-skill/cmi.py load --in working/cmi-inputs --work working/cmi-run`.
2. Tell the user in three to five short lines what you found: the company and period, the watch list and source
   hierarchy, which file plays which part, the previous brief used as the baseline, and anything set aside and why
   (an unreleased draft, a forwarded competitor quote, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No period: ask, then re-run load with `--period "9 to 15 November 2026"`.
   - No decider named: the head of strategy's name for the approval block, then re-run load with
     `--reader "Head of strategy, <name>"`.
   - Files older than the period the user wants: confirm the period before going on. Never take the period from the
     last brief.
   If load ends with exit code 2, the monitoring export or the watch list is missing: say which and stop. Never
   sweep from an improvised watch list. If no source hierarchy is found, the procedure's default grades are used and
   the brief says so.

## Step 4: Grade the evidence (task "Grades the evidence")

1. Run `python3 working/cmi-skill/cmi.py analyse --work working/cmi-run`.
2. Tell the user in one or two lines how the evidence grades, for example: "13 findings: 10 Confirmed, 1 Reported
   and 2 Single source. One business press figure disagrees with the company's own release and is kept as a
   contradiction."
3. Names that could be more than one company stay out of the findings and become items for review, and so do
   organisations that are not on the watch list. Do not ask about them here: the analyst settles them before
   release. If the user has already said how to treat one (for example "I-07 is Litware Power"), re-run analyse with
   the option in `references/grading-rules.md`.

## Step 5: Flag what changed (task "Flags what changed")

1. Tell the user in one or two lines what changed, for example: "Against last week's released brief: 5 changed, 1
   withdrawn and 7 new. 6 of the bought-in report's 9 claims are already in the register and 1 has no public
   source."
2. Read `working/cmi-run/evidence.md` in full.
3. Write `working/cmi-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Each finding gets a short line of what moved, a statement in your own words with its own sources, why it
     matters for the company and an impact (High, Medium or Low).
   - Match the words to the grade. Never call a Reported or Single source finding confirmed.
   - Internal notes, Teams and mail are context: cite them in why it matters, implications, answers and drafts,
     never in a finding statement.
   - Summarise each bought-in report claim in your own words. Never copy passages from the report.
   - Write what, why and action for every item for review, keeping its title and status.
   - Close or carry forward each of last week's questions.
   - Write two to five implications as options for the head of strategy, and four to nine questions they are likely
     to ask, with suggested answers and sources.
   - Draft a cover note to the head of strategy and the notes the items for review call for. They are drafts and
     are never sent. Never repeat a customer's account number or initials.
4. Run `python3 working/cmi-skill/cmi.py check --work working/cmi-run` and fix everything it lists.

## Step 6: Draft the brief and save (task "Drafts the brief")

1. Run:
   `python3 working/cmi-skill/cmi.py build --work working/cmi-run --out working/cmi-out --preparer "<user name and role>" --reviewer "<head of strategy, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Strategy and market analyst").
   The reviewer is the head of strategy named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/cmi-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/cmi-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the decision that is due and who makes
   it, which file to open first (the workbook opens on its Summary sheet), and that the web page is the one to share
   with a manager. Offer one next step, such as putting the drafts in the user's Outlook drafts folder (only when
   they work on their own data, and never sent) or running the sweep again when the articles read only as summaries
   can be read in full.

## Output

- **Change log workbook (Excel).** Opens on a Summary sheet: key figures, the story, findings by competitor and
  grade, the change log's top moves with grade, change and impact, the checks, how to read the workbook and links to
  every sheet. Then Change log, Findings (the items for review), Evidence register (every item with its source,
  dates, grade and treatment), Since last brief, Report claims, Switching, Tariffs, Watch list, Source hierarchy,
  Checks, Questions and open items, Drafts (not sent) and Sources. Sheets for optional sources appear only when the
  source was supplied.
- **Competitor brief (Word).** Key figures and the result in brief, the items for review at a glance, what changed
  since the last brief, findings by competitor with their evidence, how the bought-in report compares, the market
  signals behind the moves, implications for the business, what was left out before release, last week's questions,
  the items in detail, questions to expect, open items, drafts (not sent), how the brief was prepared, sources and an
  approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, findings by
  competitor and grade, what Cowork did step by step, the items for review, how to read the files, the KPI this can
  move and a note the analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or publish anything, never contact a competitor and never change a source file, a
  register or a tracker.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Public sources only. A competitor's non-public price, quote or plan passed on by a customer or a colleague is set
  aside, never read into the brief or the register, and referred to the competition law adviser.
- Never state a finding without a source in the register. Never present a Reported or Single source finding as
  confirmed. A claim with no public source and an ambiguous name never become findings.
- Compare with the last released brief only, never a draft, and say which draft was set aside.
- Never copy passages from a source. The bought-in report is licensed for internal reading.
- Say when a source could only be read as a summary. Never go around a paywall or use a personal or trial account.
- Keep customers anonymous and never repeat an account number. Never research individuals beyond their announced
  role, and never guess a competitor's intentions.
- The brief is a draft until the head of strategy approves it. Say so.
- Numbers, grades and counts come from the scripts. Do not copy figures from an earlier brief.

## Example

**Request:** "Help me write a competitor and market intelligence brief" with the sample files.

**Result** (check values for the sample, never copy them into a brief): 28 items from 11 sources give 13 findings
for 9 to 15 November 2026: 10 Confirmed, 1 Reported and 2 Single source. Against last week's released brief, 5
findings changed, 1 is withdrawn (Relecloud Renewables denies the Northfield bid) and 7 are new. Fabrikam Energy
cuts its standard residential tariffs by 3.5% from 1 January 2027, and a business press report of 5% is kept as a
contradiction. Net switching moved only from -150 to -165, but losses to Fabrikam Energy rose from 310 to 1,120,
hidden by a one-off transfer of 825 accounts. Two Wingtip Storage filings, a 150 MW battery at Northfield and the
Eastgate tender registration, are only in the register extract. Of the bought-in report's 9 claims, 6 match, C8 is
out of date, C7 is older than the period and C9 has no public source. 'Litware' in a blog post is held as ambiguous,
City Power & Light is a watch-list candidate, and the forwarded VanArsdel quote and the unreleased draft of last
week's brief are set aside. The head of strategy decides on Wednesday 18 November what goes to the pricing
committee.
