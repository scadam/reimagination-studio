# Packaged skill: tax-review-pack

Scenario page: "Help me put together my tax review pack" (Professional services; Tax senior).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for the tax review pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move or send anything.

## What a large firm uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Draft return export (line, amount, workpaper reference) | "draft return", "return draft", "tax return v3", the client and tax year | Engagement binder or the client engagement site, exported from the tax compliance software | Required |
| 2 | Workpaper index with preparer, reviewer and sign-off dates | "workpaper index", "WP index", "binder index", "sign-offs" | Engagement binder, exported from the workpaper management system | Required |
| 3 | Client trial balance mapped to return lines | "trial balance", "TB", "tax grouping", "lead schedules" | Client engagement site, exported from the client's accounting system | Required |
| 4 | Expected-document register (status, version, amendment link) | "expected-document register", "PBC list", "request list", "document tracker" | Engagement binder or workpaper system, as a dated export | Required (else say so) |
| 5 | K-1 forms, or a K-1 file list with what each form shows | "K-1", "Schedule K-1", the partnership names, "amended", "corrected" | K-1 folder on the client engagement site | Required |
| 6 | Book-to-tax adjustments | "book-to-tax", "M-1", "tax adjustments" | Engagement binder | Strongly advised |
| 7 | Last year's return as filed | "filed return", the prior tax year, "as filed" | Tax compliance software or the prior-year binder | Strongly advised |
| 8 | K-1 amounts as keyed into the draft | "K-1 input", "partner input", "K-1 tracking" | Tax compliance software export or the binder | Advised |
| 9 | Review checklist and firm rules | "review checklist", "tax review standards", "firm rules", "quality manual" | Tax practice manual or policy library | Advised (else the defaults in review-rules.md) |
| 10 | Engagement record: team, deadlines, engagement letter, blockers | "engagement record", the engagement code | Practice management system export | Advised |
| 11 | Client correspondence about K-1s | Mail with the client's controller about missing, corrected or amended K-1s | Outlook | Advised |
| 12 | Custodian or administrator tax statement | "tax statement", "1099 summary", "custody statement", "income report" | Client engagement site | Optional (outside evidence) |
| 13 | Team channel | Messages about the engagement, handovers and open questions | Teams | Optional |
| 14 | Last year's manager review notes | "review notes", "review points", the prior tax year | Prior-year binder | Optional (points that repeat) |

## How to search

1. Fix the engagement first: the client, the tax year and, if there is one, the engagement code. Never mix two
   engagements. If two match, list them and ask.
2. Files: use the Microsoft 365 search tool with the client name and the tax year in the query, for example "Litware
   draft return 2025", "Litware workpaper index", "Litware trial balance 2025", "Litware expected-document register",
   "Litware K-1 2025", "tax review checklist". Prefer the newest export of each kind on the engagement site. Ignore
   personal copies unless nothing else exists, and then say so.
3. K-1s: download every K-1 file in the engagement's K-1 folder, including amended, corrected and renamed copies. The
   scripts decide which one is authoritative from the form itself, so do not choose yourself.
4. Mail: find the mail with the client about K-1s, the review deadline and the engagement letter for the tax year
   (search words: K-1, amended, corrected, missing, the partnership names, engagement letter). Read each message in
   full.
5. Teams: read the engagement channel for the same period. Keep only messages about this engagement.
6. Download each file into working/trp-inputs/ with the file tool. Keep the original file names.
7. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each mail as an .eml file when the tool allows it. Otherwise write one text file for mail and one for Teams
messages in working/trp-inputs/.

client-mail.txt, one block per message:

```
From: Taylor P., Controller <taylor.p@litwareinc.com>
To: Kayo Miwa <kayo.miwa@contoso.com>
Date: 23 November 2026
Subject: RE: Relecloud Energy K-1 timing
<the message body, as written>
```

team-channel.txt, one line per message:

```
[Mon 16 Nov 2026 14:22] Lee Gu (Tax manager): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it, because the pack quotes it. Never copy a taxpayer
identification number, a home address or a telephone number into these files: write "[removed]" instead.

## If something is missing

| Missing | What to do |
|---|---|
| Draft return | Stop. There is nothing to review. Ask for the export. |
| Trial balance | Carry on, tie lines to their workpapers only, and say so on the first page. |
| Workpaper index | Carry on, say that sign-offs could not be checked. |
| Register | Carry on with the K-1s on file, say that missing K-1s cannot be found, and ask for the register. |
| K-1 forms and list | Carry on, say that K-1 versions and amounts could not be checked. |
| Last year's return | Say that carryforwards could not be agreed. |
| Checklist and rules | Use the defaults in review-rules.md and say so. |
| Correspondence | Say that promised dates and client statements could not be checked. |
````

## references/review-rules.md

````markdown
# How the scripts judge the evidence

Read this when the user asks why an item has its status, or when their files carry no firm rules. The scripts apply
the firm's own rules when the checklist file has them. Otherwise they apply the defaults below and say so in the pack.

## Which K-1 is authoritative

- The form decides, never the file name or the upload date. For each partnership, among the forms for the engagement's
  tax year, the latest form marked as amended on the form itself wins. With no amended form, the original wins.
- A later upload with the same issue date and the same figures as another form is a copy. It is set aside, and a
  name that suggests a newer version ("FINAL", "latest", "corrected") is reported as a trap.
- A form for another tax year is set aside.
- Where the K-1 PDFs and a typed K-1 list both exist, the PDF wins and any difference is reported.

## Expected against received

| Status | Meaning |
|---|---|
| Received, final | The register expects it and the authoritative form is an original. |
| Received, amended | The register expects it and the authoritative form is amended. |
| Expected, not received | The register expects it and no form is on the site. |
| Received, not expected | A form is on the site and the register does not expect it. |

The register is also compared with the folder: an amended form recorded as an original, a K-1 recorded as received
with no file, or an expected K-1 that has arrived are all reported.

## Return lines

Each draft line is tied to the trial balance accounts mapped to it, its workpaper, and outside evidence where there is
some: the K-1 totals for ordinary income and guaranteed payments, the custodian's statement for portfolio income, the
book-to-tax adjustment for a tax-only line and last year's return as filed for a carryforward.

| Status | Meaning |
|---|---|
| Supported | Agrees with every piece of evidence within the tolerance, and its workpaper is signed. |
| Partly supported | The amount agrees, but the workpaper is not signed, or the line rests on the workpaper alone. |
| Conflict | Differs from the evidence by more than the tolerance. |
| Unsupported | No evidence at all. |

The default tolerance is 1.00 dollar. A difference on the K-1 line is explained by the K-1 input sheet when there is
one (which form was keyed). Without it, an amendment whose change equals the difference is named as the likely cause
and labelled as an inference.

## Findings

Conflict and Gap are red, Needs decision, Unsupported and Open are amber or red as the kit colours them, Set aside is
grey and Pass is green. High severity means the item changes a return amount or can stop the review or the filing.
The missing evidence list is ranked by severity, then by the date it is needed, then by amount.

## Dates

- The date of the pack is the newest date in the files (exports, mail and messages) unless the user gives one with
  `--as-of`. For the user's own live files, pass today's date.
- Working days leave out Saturdays, Sundays and the firm holidays named in the rules.
- A decision on a missing K-1 is due on the date in the firm's rule (for example five working days before the review),
  or on the date given to the client if that is earlier. A date that falls on a holiday moves to the working day
  before it.
- Open items are due two working days before the review, unless the rules say otherwise.

## Support and estimates

A client's figure without a written basis from the issuing partnership is not support, whoever repeats it. An estimate
needs that written basis and the manager's approval. The pack never chooses between an estimate and a later filing
date: the manager and the tax partner decide.

## Privacy

Taxpayer identification numbers (full or masked), home addresses and telephone numbers are removed from everything the
scripts keep. They never appear in the pack, the drafts or the chat. Investors are named by the ID the files use.
````

## references/writing-the-pack.md

````markdown
# Writing narrative.json for the tax review pack

Start from `working/trp-run/narrative_template.json` and save the result as `working/trp-run/narrative.json`.
Read `working/trp-run/evidence.md` in full first. It holds, for every finding and every return line, the facts, the
numbers, the source locators and a plain default text that is correct but flat. Your job is to make it read like a
careful tax senior wrote it for the manager.

## Rules

- Take every number from evidence.md or analysis.json. When you need a new figure (a sum, a difference), compute it
  with Python. Never do arithmetic in your head. The quickest way is a short Python script that reads analysis.json,
  holds your wording and writes narrative.json.
- Money as the files have it, in US dollars: "US$48,200", "US$0.40". Dates in full: "Wednesday 25 November 2026".
- Cite the sources behind each fact as [S1] or [S2, S7] at the end of the sentence. Name the line, workpaper, register
  ID, file or message that proves it ("WP-200", "DOC-105", "the mail of 22 October").
- Keep every finding's title and status exactly as in the template. The scripts set them from the evidence.
- Never give tax advice or choose a position. The manager and the tax partner decide positions, estimates and filing
  dates. Write what the files show, what is missing and the question to decide.
- Never invent a number, a reason or a source. A client's figure without a written basis is "not support". Say who
  can confirm it.
- Never write a taxpayer identification number, a home address or a telephone number, even a partial one. Refer to
  an investor by the ID the files use ("partner P-07").
- Never say anything was sent, filed, approved or changed. Drafts are drafts.
- Formal British English, short plain sentences, no contractions, no semicolons, no Markdown. No adjectives such as
  "significant" without a number.

## Fields

| Field | Content |
|---|---|
| headline | One sentence: whether the engagement is ready for the review and the one or two things that decide it. |
| summary | Two to four sentences: what changes the return, what is missing, the decision and its date, and what is clean (the "What is already in order" part of evidence.md). Cite sources. |
| findings[].what | What the files show, with the numbers and [S#] citations. Two to four sentences. |
| findings[].why | Why it matters for the return, the review or the filing date. One or two sentences. |
| findings[].action | Who does what by when, in one sentence. |
| lines[].note | For each line that is not Supported: what is not supported and what closes it, in one or two sentences. |
| questions[] | Five to nine questions the manager or the partner is likely to ask, each with a suggested answer from the evidence, an owner (name and role) and the sources. Cover every Conflict, Gap, Unsupported and Needs decision finding, the dates, and one clean area. |
| drafts[] | One per entry in the template, never sent (see below). |
| manager_note | Four or five sentences in the user's voice for their own manager: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity in the busy season. Never money for time saved. |
| next_steps | Two or three steps to run this on every engagement (the last one usually asks the Copilot administrator for capacity). |

## The drafts

Each draft has `to`, `cc`, `subject` and `body` (plain text with line breaks). They are drafts for the user to send.
Sign each one with the user's own name and role, from their profile.

- client_request: to the client contact. Ask only for what the client can provide: the missing K-1 or a written
  estimate from the issuing partnership (with the date you need it), and confirmation that a copy uploaded under a
  misleading name can be removed. Polite, specific, no internal matters, no taxpayer numbers.
- manager_cover: to the tax manager, copied to the tax partner. Two lines on where the pack stands, the decision
  needed and its date, then the open items with owners and dates. Say which file to open first.
- preparers_note: to the preparers. The corrections to make before the date open items must be cleared, with the
  file to use and the one never to use.

## Example (one finding and one draft, from a different engagement)

```json
{"id": "F1", "title": "Alpine amended K-1 is not in the draft return", "status": "Conflict",
 "what": "Alpine Ski House Partners issued an amended K-1 on Friday 14 August 2026 that lowers ordinary income by US$12,300, from US$90,100 to US$77,800 [S3]. Line L01 of the draft still carries the original, so it is US$12,300 above the trial balance and WP-200 [S1, S2].",
 "why": "Filed as it stands, the return would overstate ordinary income and would need to be amended.",
 "action": "Morgan T. runs the draft again from the amended K-1 by Wednesday 2 December 2026."}
```

```json
{"key": "client_request", "to": "Johanna Lorenz <johanna.lorenz@fabrikam.com>", "cc": "",
 "subject": "Tax year 2025 return: the Northwind K-1",
 "body": "Hello Johanna,\n\nWe still need the Northwind K-1 for tax year 2025. If it cannot be issued before Friday 4 December, could Northwind put its estimate of ordinary income in writing?\n\nThank you,\nKayo Miwa\nTax senior"}
```

Then run `python3 working/trp-skill/trp.py check --work working/trp-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/trp.py, scripts/trp_analyse.py, scripts/trp_build.py, scripts/trp_common.py, scripts/trp_load.py

## What a good run on its sample files finds

1. Proseware's amended K-1, issued on 27 August 2026, lowers ordinary income by US$48,200. Draft line L01 (US$1,554,900) still carries the original, so it is US$48,200 above trial balance account 4010 and WP-200 (US$1,506,700). The K-1 input sheet shows the original was keyed (Conflict)
2. The Proseware file named FINAL, uploaded on 22 October 2026, is the original form again: not marked as amended, issued on 18 March 2026, with the original figures. The form decides, so it is set aside (Set aside)
3. The register still records Proseware (DOC-105) as an original with no amendment link, while Trey Research (DOC-106) links its amendment (Conflict)
4. Relecloud Energy LP's K-1 (DOC-112) has not arrived. WP-200 agrees with the trial balance, but both leave Relecloud out, so the tie-out alone hides the gap. It was promised by 20 November and is now promised for Monday 7 December, after the review (Gap)
5. The figure of "about 52,000" for Relecloud comes from a capital statement, and Relecloud will not put an estimate in writing, so it is not support for the return (Unsupported)
6. Whether to file on an estimate or to extend: under firm rule R7 the decision is due on Wednesday 25 November 2026, because 26 and 27 November are firm holidays. The client was told 27 November (Needs decision)
7. The capital loss carryforward on line L12 (US$38,500, WP-230) is US$2,000 above last year's return as filed (US$36,500). Last year's review notes show US$38,500 was the draft figure (Conflict)
8. WP-330 (organization costs amortization, line L10, US$4,200, and its book-to-tax adjustment) has no reviewer sign-off. It has been ready since 16 September and was also unsigned at last year's review (Open)
9. Trey Research's amended K-1, issued on 9 July 2026 with US$2,800 more income, is used in the register, the trial balance, WP-200 and the draft (Pass)
10. The other nine lines tie within the US$1.00 tolerance: interest differs by US$0.40, guaranteed payments agree with five K-1s (US$96,000) and the custodian's statement agrees with five accounts (Pass)
11. Taxpayer identification numbers on the K-1 forms, and an investor's number, home address and telephone number in the client mail of 19 November, are kept out of the pack, the drafts and the chat (Pass (privacy guard))
12. The engagement letter for tax year 2025, sent on 2 March 2026, is not countersigned, and the letter on file covers tax year 2024 only. Firm rule R11 stops the review until it is (Gap)

## What it gives back

- Review pack with evidence per line: Every return line with its evidence, the K-1s expected against received, the dates, the questions to expect and an approval block. Document.
- Missing evidence list: Opens on a one-page summary with the amount at stake in each open item, then what is missing, who provides it and by when. Workbook.
- Client request drafts (unsent): A request to the client, a covering email to the manager and a note to the preparers, in the document and the workbook. None is sent. Email.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
