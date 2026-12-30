---
name: prepare-month-end-chargebacks
description: |
  Prepares the month-end chargebacks and close for a property and project accountant. Ties out the ledger, project
  and journal extracts, recalculates every chargeback (marketing levy, utilities recharge, office service charge,
  insurance recharge and project management fee) from the rule in force, ranks the errors and the variances against
  the materiality rule, checks each owner's explanation against the evidence, routes one question to the right owner
  and drafts the correcting journals and the close commentary. Delivers an Excel workbook that opens on a visual
  summary with the errors and exceptions list and the journals draft, a Word close commentary and a one-page web
  summary. Use when asked to "help me with my month-end chargebacks and close", "check this month's chargebacks
  before they are billed", "recalculate the levies and recharges from the lease rules", "draft the correcting
  journals and the close commentary" or "draft the questions to the owners". Do NOT use for posting journals,
  billing tenants, abstracting leases or reconciling the balance sheet.
metadata:
  category: finance
  icon: Calculator
  version: "1.0.0"
---

# Month-end chargebacks and close

## Overview

This skill helps a property and project accountant with the month-end chargebacks and close. Cowork ties out the
inputs, ranks the variances, finds the drivers and drafts the commentary. Along the way it recalculates every
chargeback from the rule in force, so an error that hides under the materiality threshold is caught before the
tenants are billed. The accountant stays in charge: they choose the information, owners answer the questions and
the financial controller approves the journals and the pack. Scripts in `scripts/` do every calculation and build
every file, so no number is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what
you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The month's chargeback journals are posted and the close review is coming up.
- A rate, a lease or a meter reading changed and the recharges must be checked before the tenant billing run.
- The financial controller asks which variances have no owner or no supported explanation.
- Open items need specific questions to the right owners, with the answers due before the review.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Posting, reversing or approving journals, or billing tenants. This skill drafts journals for approval.
- Abstracting leases or building the chargeback rules. It applies the rules the user supplies.
- Balance sheet reconciliations or a quarterly flux review.
- Several legal entities in one run. Run it once for each entity.

## Quick start

```
User: "Help me with my month-end chargebacks and close"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/mec-inputs/
3. Ties out the inputs      chargebacks.py load, then chargebacks.py analyse
4. Ranks the variances      read the ranked errors and exceptions
5. Finds the drivers        read evidence.md, write narrative.json, chargebacks.py check
6. Drafts commentary        chargebacks.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-month-end-chargebacks; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-month-end-chargebacks 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-month-end-chargebacks 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/mec-skill/`. The references are in `$D/references/`.
2. Check that `chargebacks.py`, `mec_common.py`, `mec_load.py`, `mec_analyse.py`, `mec_check.py`, `mec_build.py`,
   `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Ties out the
   inputs", "Ranks the variances", "Finds the drivers", "Drafts commentary". Move each to in progress and completed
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
   - "Use the sample files": made-up data for Contoso Properties, the October 2026 month-end close. Your own files
     are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this month's close working file, the chargeback rules, last month's
     journals, the owners' notes and the close channel, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/mec-inputs/

- Sample files: run `python3 working/mec-skill/chargebacks.py sample --out working/mec-inputs`. Tell the user these
  are 12 made-up sources that stand in for what a property accountant uses at month end (the ERP ledger, project and
  journal extracts, the policy library, the chargeback spreadsheet, the lease administration and metering exports,
  accounts payable, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use the answers
  in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/mec-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Tie out the inputs (task "Ties out the inputs")

1. Run `python3 working/mec-skill/chargebacks.py load --in working/mec-inputs --work working/mec-run`.
2. Tell the user in three to five short lines what you found: the company and the close period, which file plays
   which part, the materiality rule, the sources not supplied (their checks will say Not checked) and anything set
   aside and why (a superseded rules file, a guide, a duplicate). Say that any personal detail about a resident was
   removed on reading.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Period unclear: ask, then re-run load with `--period YYYY-MM`.
   - No materiality rule in the close policy: offer the fallback (more than 50 and more than 5 percent of budget,
     both) or their own rule, and pass it to analyse with `--amount` and `--pct`.
   - No close calendar: ask when answers are due, the tenant billing run and the close review, then re-run load with
     `--answers-due`, `--billing` and `--review` (YYYY-MM-DD).
   - The financial controller's name, only if no file names one. Pass it with `--controller "<name>"`.
   If the load ends with exit code 2, the ledger extract is missing: say what is needed and stop.
4. Run `python3 working/mec-skill/chargebacks.py analyse --work working/mec-run`.
5. If it ends with exit code 2 the ledger does not tie to its control total. Stop. Show the difference, say what
   could explain it (a journal posted after the extract, a line left out, a wrong period) and wait for the user.
   Never force the totals to agree.

## Step 4: Rank the variances (task "Ranks the variances")

The analysis ranks the errors and exceptions: chargeback errors by money, material variances without an accepted
explanation, owners away or missing, set-aside documents, covered variances, items below materiality and clean
passes (`references/chargeback-checks.md` has the rules). Tell the user in one or two lines, for example: "3
chargeback errors need 186.3 of corrections before the billing run. 7 of 24 lines are material, 4 have approved
commentary and 3 need an owner's answer."

## Step 5: Find the drivers (task "Finds the drivers")

1. Read `working/mec-run/evidence.md` in full.
2. Write `working/mec-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-commentary.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every fact cites its source (S1, S2 and so on) and names the account, journal, invoice, lease or message.
   - Keep each status unless the evidence says otherwise, and then choose only from its allowed list. A vague
     owner's note is not support. Say where a note disagrees with the ledger.
   - Draft a commentary line for each material variance without approved commentary, marked for the owner to
     confirm. Quote nothing as approved that is not.
   - Write one question per owner item, asking for a fact or a document, and one draft message per recipient with
     the date the answers are needed. Draft the summary for the financial controller with every correcting journal
     to approve. They are drafts and are never sent.
   - Write five to nine questions the financial controller is likely to ask, with suggested answers and sources.
   - Never repeat a resident's personal circumstances. Residents appear only as unit numbers.
3. Run `python3 working/mec-skill/chargebacks.py check --work working/mec-run` and fix everything it lists.

## Step 6: Draft the commentary and save (task "Drafts commentary")

1. Run:
   `python3 working/mec-skill/chargebacks.py build --work working/mec-run --out working/mec-out --preparer "<user name and role>" --reviewer "<financial controller, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Property and project
   accountant"). The reviewer is the financial controller named in the files or the user's answer, else leave it
   empty.
2. Publish the three files in working/mec-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/mec-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the journals the financial controller
   must approve and by when, who must answer which question, which file to open first (the workbook opens on its
   Summary sheet) and that the web page is the one to share with a manager. Offer one next step, such as putting the
   draft messages in the user's Outlook drafts folder (only when they work on their own data, and never sent) or
   re-running when the answers arrive.

## Output

- **Chargeback journals draft (Excel).** Opens on a Summary sheet: key figures, the story, a chart of tenant
  recoveries before and after the corrections, the errors and exceptions with their status, the checks, how to read
  the workbook and links to every sheet. Then Errors and exceptions, Findings, Journals draft (the correcting
  journals for approval), Chargeback check (every rule recalculated, with the levy by month), Variances (every line
  against budget and materiality, with its owner), Owner questions, Close commentary, Checks, Questions and open
  items, Drafts (not sent) and Sources. Calculated cells keep their formulas.
- **Close commentary (Word).** Key figures, the result in brief, the errors at a glance, the correcting journals to
  approve, the chargebacks recalculated, the commentary for every material variance (approved lines quoted, drafts
  marked), the questions to owners, findings in detail, questions to expect, open items, drafts, how the pack was
  prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the recoveries
  chart, what Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a
  note the accountant can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never post, reverse or approve a journal, never bill a tenant, never send a message and never change a
  source file, a rule or the owner directory.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Use only the rules in force. Set aside a superseded or draft rules file and say which one.
- Never force a tie-out. Stop and report the difference.
- Never invent a number, a reason, an owner or a source. Mark an explanation without evidence Unsupported and name
  who can confirm it. Address only people in the owner directory, and the financial controller.
- Keep residents' and tenants' personal circumstances out of every output. Residents appear only as unit numbers.
  Never show an individual's pay.
- The journals and the pack are drafts until the financial controller approves them. Say so.
- Numbers come from the scripts. Do not copy figures from last month's pack.

## Example

**Request:** "Help me with my month-end chargebacks and close" with the sample files.

**Result** (check values for the sample, never copy them into a pack): of 13 files, 11 sources are used and 2 set
aside (the 2025 rules, superseded on 1 July 2026, and the guide). All 7 tie-outs pass, including the control total of 34,584.
Three chargeback errors need 186.3 of corrections before the tenant billing run on Friday 6 November 2026: the
marketing levy is charged at 1.2 percent rather than 1.5 percent (29.0 for October and 89.3 for July to September,
DJ-01 and DJ-02), Litware's renewed lease L-2026-0412 dropped out of the service charge (40.0, DJ-03) and unit R-118
is counted twice in the utilities recharge (28.0, DJ-04). Tenant recoveries rise from 2,210 to 2,340.3. Office
repairs are 112 above budget and 96.0 of it is a lift modernisation invoice that the policy treats as capital
(DJ-05, needs a decision). Insurance recharges are 52 above budget and recalculate from the renewal, but account 7410
has no owner. The retail note says about 18 against a variance of 46. The office portfolio manager is away on
Thursday 5 November 2026, so the backup is asked. Four material variances have approved commentary that the evidence
agrees with, and two sentences about a resident's circumstances are kept out.
