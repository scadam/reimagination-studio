---
name: tax-review-pack
description: |
  Puts together the manager-ready review pack for one client tax engagement. Reads the firm's review checklist and
  rules, picks the authoritative K-1 for each partnership by the form itself (the amended version where one exists),
  reconciles expected against received K-1s, ties every line of the draft return to the trial balance, its workpaper
  and outside evidence, and checks the review deadline, sign-offs, carryforwards and the engagement letter. Delivers
  a review pack with evidence per line (Word), a missing evidence list that opens on a visual summary (Excel), a
  one-page web summary and client request drafts that are never sent.
  Use when asked to "help me put together my tax review pack",
  "tie out the draft return to the workpapers for this engagement",
  "which K-1s are missing or amended for this client?", "get this engagement ready for manager review"
  or "list the missing evidence before the manager review". Do NOT use for preparing, filing or amending a return
  in the tax software, for tax advice or choosing a position, or for several engagements at once.
metadata:
  category: finance
  icon: ClipboardTask
  version: "1.0.0"
---

# Tax review pack

## Overview

This skill helps a tax senior put together the review pack for one client engagement before the manager review.
Cowork reads the rules, maps every return line to its evidence, checks the dates and gaps and drafts the pack. The
tax senior stays in charge: they choose the information and review the pack, the tax manager and the tax partner
decide positions, estimates and filing dates, and the tax partner approves. Scripts in `scripts/` do every
calculation and build every file, so no number is typed by hand. This may be the user's first time with Cowork, so
be welcoming, say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- A draft return is prepared and the engagement has to be made ready for the manager review.
- K-1s arrive late or are amended, and it is unclear which version the draft uses.
- The review deadline is close and the senior wants the list of what is still missing, with owners and dates.
- An engagement changed hands and the new senior needs to see where it stands.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Preparing, filing or amending a return in the tax software. This skill reads the draft and changes nothing.
- Deciding a tax position, an estimate or an extension. The pack lists the question for the manager and partner.
- Several engagements at once. Run it once for each engagement.

## Quick start

```
User: "Help me put together my tax review pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/trp-inputs/
3. Reads the rules            trp.py load, then ask only what the files do not settle
4. Maps to evidence           trp.py analyse
5. Checks dates and gaps      read evidence.md, say what the dates and gaps are
6. Drafts the pack            write narrative.json, trp.py check, trp.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/tax-review-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/tax-review-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name tax-review-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/trp-skill/`. The references are in `$D/references/`.
2. Check that `trp.py`, `trp_load.py`, `trp_analyse.py`, `trp_build.py`, `trp_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   rules", "Maps to evidence", "Checks dates and gaps", "Drafts the pack". Move each to in progress and completed
   as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged.
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the text of the last TextBlock (id `start`) to say so, for
   example "I will use the files you attached." or "I will use the sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": Made-up data for Contoso Advisory and its client Litware Investment Partners LP, tax
     year 2025. Your own files are not touched.
   - "Use files I choose": Attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the engagement's draft return, workpapers, trial balance, K-1s, register,
     checklist and client mail, and show you what I find before I use it.
   Add one line under the question: Everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/trp-inputs/

- Sample files: run `python3 working/trp-skill/trp.py sample --out working/trp-inputs`. Tell the user these are 11
  made-up sources that stand in for what a tax senior uses (tax compliance software and workpaper exports, the
  client's trial balance and K-1 folder, the firm's practice manual, the practice management system, a custodian's
  statement, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the
  guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/trp-inputs/. Zip
  files are fine, for example a zipped K-1 folder. For a named SharePoint or OneDrive folder, list it and download
  every file. Do not search beyond what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Reads the rules (task "Reads the rules")

1. Run `python3 working/trp-skill/trp.py load --in working/trp-inputs --work working/trp-run`. The date of the pack
   is the newest date in the files. For the user's own live files, add `--as-of` with today's date (YYYY-MM-DD).
2. If it ends with exit code 2, the draft return is missing. Stop and ask for the draft return export.
3. Tell the user in three to five short lines what you found: the client, the engagement and the tax year, the
   review deadline, which file plays which part, the firm rules found (the rounding tolerance, the rule that the
   form decides the K-1 version, the firm holidays), what is missing and what was set aside (a guide file, a form
   for another year).
4. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Two engagements or two tax years in the files: ask which one. Never mix them.
   - No review deadline: ask for it, then pass `--review-deadline YYYY-MM-DD` to analyse.
   - No rounding tolerance in the rules: offer the default of US$1.00 or their own, then pass `--tolerance`.
   - The tax manager or the tax partner, only if no file names them: pass `--manager "<name>"` and
     `--partner "<name>"` to analyse. They go in the approval block and the covering email.

## Step 4: Maps to evidence (task "Maps to evidence")

1. Run `python3 working/trp-skill/trp.py analyse --work working/trp-run` with any answers from Step 3.
2. If it ends with exit code 2, stop, show what it printed and wait for the user.
3. The analysis picks the authoritative K-1 for each partnership by the form itself: the amended indicator and the
   issue date, never the file name or the upload date. It sets aside superseded forms and copies, reconciles the
   register against the folder, and ties each return line to the trial balance, its workpaper and the outside
   evidence (K-1 totals, the custodian's statement, the book-to-tax adjustments, last year's return as filed).
4. Tell the user in one or two lines, for example: "11 of 12 expected K-1s are in, two of them amended. 9 of 12
   return lines are supported. Line L01 is US$48,200 above its evidence because the draft still carries
   Proseware's original K-1."

## Step 5: Checks dates and gaps (task "Checks dates and gaps")

1. Read `working/trp-run/evidence.md` in full: the findings, the return lines, the K-1s, the dates, the messages
   about open items, last year's review notes, the review checklist and the drafts to write.
2. Tell the user in two or three lines: the working days left before the review, the decision that is due first
   and why that date, and how many items are on the missing evidence list. For example: "6 working days remain
   before the review on Friday 4 December. The Relecloud decision is due Wednesday 25 November, because 26 and 27
   November are firm holidays. 9 items are on the missing evidence list."
3. Never decide an estimate, an extension or a position yourself. Name who decides and by when.

## Step 6: Drafts the pack (task "Drafts the pack")

1. Write `working/trp-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-pack.md`. In short:
   - Every number comes from evidence.md, analysis.json or a Python calculation, never from mental arithmetic.
   - Every statement cites its sources ([S1], [S2, S7]) and names the line, workpaper, register ID or message.
   - Keep each finding's title and status as the template gives them. Write what, why and the next action.
   - A client's figure without a written basis from the issuing partnership is not support. Say who can confirm it.
   - Write a note for each return line that is not Supported, and five to nine questions the manager or partner is
     likely to ask, each with a suggested answer, an owner and sources.
   - Write each draft in the template: the client request, the covering email to the manager and the note to the
     preparers. They are drafts. Never send them.
   - Never write a taxpayer identification number, a home address or a telephone number.
2. Run `python3 working/trp-skill/trp.py check --work working/trp-run` and fix everything it lists.
3. Run:
   `python3 working/trp-skill/trp.py build --work working/trp-run --out working/trp-out --preparer "<user name and role>" --reviewer "<tax manager, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Tax senior"). The reviewer is
   the tax manager named in the files or in the user's answer, else leave it empty.
4. Publish the three files in working/trp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/trp-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: whether the engagement is ready for the review in one sentence,
   the decision that is due first and who makes it, which file to open first (the workbook opens on its Summary
   sheet), and that the web page is the one to share with a manager. Offer one next step: when the user works on
   their own data, offer to put the drafts in their Outlook drafts folder (as drafts, never sent), or to run the
   pack again when a missing K-1 arrives.

## Output

- **Missing evidence list (Excel).** Opens on a Summary sheet: key figures (return lines supported, K-1s received,
  the amount to correct, working days to the review, decisions needed), the story, a chart of the amount at stake
  in each open item, the items for the review with status colours, the checks and how to read the workbook. Then
  Missing evidence (what closes each item, who provides it and by when), Findings, Evidence by line, K-1
  reconciliation, Evidence inventory, Review checklist, Dates and deadlines, Workpaper sign-offs, Checks,
  Questions and open items, Drafts (not sent) and Sources.
- **Review pack with evidence per line (Word).** Key figures, the result in brief, findings at a glance, the
  checklist result, evidence for every return line with a note on each line that is not supported, K-1s expected
  against received, the missing evidence list, what is already in order, dates, workpapers, last year's review
  points, findings in detail, questions to expect, the drafts, how the pack was prepared, sources and an approval
  block for the tax senior, the tax manager and the tax partner.
- **What Cowork did (web page).** One page with the result, the amount at stake, the four steps, the items for
  review, the KPI this work moves and a note the senior can send to their manager.
- **Client request drafts (unsent).** In the document and on the "Drafts (not sent)" sheet.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change the return, a workpaper, the register or any record, never file anything and never
  send, post or approve anything.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- The form decides which K-1 is authoritative, never the file name or the upload date. Never use a superseded form
  or a copy, and say which files were set aside and why.
- Never force a tie-out. Report every difference above the tolerance with both amounts and both sources.
- Never invent a number, a reason or a source. Mark what the files do not support and name who can confirm it.
- Never give tax advice. The tax manager and the tax partner decide positions, estimates and filing dates, and
  the tax partner approves the pack. Say that the pack is a draft until then.
- Keep taxpayer identification numbers (full or partial), home addresses and telephone numbers out of the pack,
  the drafts and the chat. Refer to an investor by the ID the files use.
- Drafts are drafts. Never send them. Numbers come from the scripts. Do not copy figures from last year's pack.

## Example

**Request:** "Help me put together my tax review pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): the Litware Investment Partners LP pack
(ENG-2025-0412, tax year 2025) is not ready for the review on Friday 4 December 2026. 9 of 12 return lines are
supported and 11 of 12 expected K-1s are in, two of them amended. Line L01 is US$48,200 above the trial balance
and WP-200 because the draft still carries Proseware's original K-1, and the file named FINAL is a copy of that
original, so it is set aside. Relecloud's K-1 is missing and now promised for Monday 7 December, its figure of
about 52,000 has no written basis, and the estimate or extension decision is due Wednesday 25 November because 26
and 27 November are firm holidays. The L12 carryforward is US$2,000 above last year's return as filed, WP-330 is
not signed and the engagement letter is not countersigned. Three drafts are written and none is sent.
