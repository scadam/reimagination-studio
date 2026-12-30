---
name: lease-obligation-review
description: |
  Prepares the monthly lease obligation and expiration review for one asset area, for a land and lease analyst.
  Measures every obligation from the land-system export date, checks each date, amount and acreage against the lease
  abstracts and executed amendments, ties payments to the payment register and drilling commitments to the newest
  rig schedule, and flags each difference with its source, ranked by the date someone must act. Delivers an Excel
  obligations and expiry register that opens on a visual summary, a Word exceptions document with items for counsel,
  record corrections and unsent drafts, and a one-page web summary.
  Use when asked to "Help me review our lease obligations",
  "Build the obligation pack for the acreage-preservation meeting",
  "Complete the obligation tracker from the new land-system export",
  "Which leases need action before the acreage meeting?" or "List the items for counsel".
  Do NOT use for the daily watch on deadlines between reviews, for making or approving payments, or for deciding
  whether a lease has expired or is held.
metadata:
  category: legal
  icon: CalendarLtr
  version: "1.0.0"
---

# Lease obligation review

## Overview

This skill helps a land and lease analyst prepare the monthly lease obligation and expiration review for one asset
area, ahead of the acreage-preservation meeting. Cowork reads every agreement, compares the terms with the land
system and the payment and drilling records, flags each difference and drafts the corrections. The analyst stays in
charge: they choose the information, counsel answers the questions on clauses, and the land manager approves the
review. Scripts in `scripts/` do every date calculation and build every file, so no date or amount is typed by hand.
This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence
at each step, and keep messages short.

## When to use

- A new land-system export has arrived and the obligation review is due before the acreage-preservation meeting.
- An amendment was executed, or is still a draft, and its effect on dates has to be shown.
- The rig schedule changed and the drilling commitments tied to it have to be checked again.
- The land manager asks which leases need action, or which items go to counsel.
- Someone wants to try the scenario with the Contoso Energy sample files.

## When NOT to use

- Watching approaching deadlines day by day between monthly reviews.
- Making, requesting or approving payments. The skill drafts requests only.
- Deciding whether a lease has expired, is held or is in breach. Counsel and the land manager decide.
- More than one asset area in one review. Run it once per asset area.

## Quick start

```
User: "Help me review our lease obligations"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/lease-inputs/
3. Reads every agreement     lease.py load
4. Compares with billing     lease.py analyse
5. Flags each difference     read evidence.md, write narrative.json, lease.py check
6. Drafts corrections        lease.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/lease-obligation-review; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/lease-obligation-review 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name lease-obligation-review 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/lease-skill/`. The references are in `$D/references/`.
2. Check that `lease.py`, `lease_load.py`, `lease_analyse.py`, `lease_check.py`, `lease_build.py`,
   `lease_common.py`, `make_sample_files.py` and `cwkit.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads every
   agreement", "Compares with billing", "Flags each difference", "Drafts corrections". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Energy, Eastfield asset area, land-system export of 2 November
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the newest land-system export, the lease abstracts and amendments, the
     payment register, the rig schedule and the land emails and Teams messages since the last review, and show you
     what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/lease-inputs/

- Sample files: run `python3 working/lease-skill/lease.py sample --out working/lease-inputs`. Tell the user these are
  13 made-up sources that stand in for what a land analyst uses each month (land system, contract register, document
  management system, accounts payable, drilling, production and revenue accounting, the land procedure, last month's
  pack, Outlook and Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the
  guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/lease-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three files on the scenario page (the land-system export, the amendments, schedule and
  payments workbook and the lease abstracts) are enough on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every agreement (task "Reads every agreement")

1. Run `python3 working/lease-skill/lease.py load --in working/lease-inputs --work working/lease-run`.
2. Tell the user in three to five short lines what you found: the company, the asset area and the export date, which
   file plays which part, and what was set aside and why (an older export, an unsigned draft amendment, the guide).
   Say what is missing and what that means, as load prints it (for example no procedure, so the default rules apply).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Export date unclear: every status is measured from it, so ask, then re-run load with
     `--export-date YYYY-MM-DD`.
   - More than one asset area in the export: ask which, then re-run load with `--asset-area "<name>"`.
   - The land manager's name, only if no file names one. It goes in the approval block.
   The review date is today unless the guide or the user gives one (`--review-date YYYY-MM-DD`). If load ends with
   exit code 2, the land-system export is missing: stop and say what is needed.

## Step 4: Compare with billing (task "Compares with billing")

1. Run `python3 working/lease-skill/lease.py analyse --work working/lease-run`.
2. If it ends with exit code 2 the export date is unknown. Stop, ask for it and re-run load.
3. The analysis applies executed amendments only, recomputes every date and amount from the documents, codes each
   obligation A, W or N from the export date, and ties each payment to the payment register, each drilling date to
   the newest rig schedule, each lease held by production to production and each division order to the lease and the
   recorded assignments. Tell the user in one or two lines, for example: "32 obligations on 24 leases, 17 to act on
   within 90 days. 6 of 15 checks failed, and the export of 1 October was set aside."

## Step 5: Flag each difference (task "Flags each difference")

1. Read `working/lease-run/evidence.md` in full.
2. Write `working/lease-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-review.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never from mental
     arithmetic.
   - Keep every id, status, lease and act-by date as the template gives it. The scripts rank the findings by the
     date someone must act.
   - Every finding names the lease, the clause, the date and the amount and cites its sources (S1, S2 and so on).
   - Say where sources disagree and which one the review follows. A draft amendment is shown, never applied.
   - Each item for counsel gets one question with the facts and dates. Never state a legal effect anywhere else.
   - Close or carry forward each of last month's open items, with a note.
   - Write five to eight questions the land manager is likely to ask, with suggested answers and sources, the four
     drafts (routing note, accounts payable, drilling, record corrections) and the manager note.
   - Use `references/land-rules.md` to explain a rule or answer a question about it.
3. Run `python3 working/lease-skill/lease.py check --work working/lease-run` and fix everything it lists.

## Step 6: Draft the corrections and save (task "Drafts corrections")

1. Run:
   `python3 working/lease-skill/lease.py build --work working/lease-run --out working/lease-out --preparer "<user name and role>" --reviewer "<land manager, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Land and lease analyst"). The
   reviewer is the land manager named in the files or the user's answer, else leave it empty. Build runs the check
   again and stops if narrative.json still has problems.
2. Publish the three files in working/lease-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/lease-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the items that cannot wait for the
   meeting and who decides them, which file to open first (the workbook opens on its Summary sheet), and that the
   web page is the one to share with a manager. Offer one next step: when the user worked on their own data, to put
   the four drafts in their Outlook drafts folder (never sent), or to re-run after the land manager's decisions.

## Output

- **Obligations and expiry register (Excel).** Opens on a Summary sheet: key figures, the story, the obligations by
  month due with the exceptions in red, the items for review with their status, the checks, how to read the workbook
  and links to every sheet. Then the Obligations register (every obligation with what the document says, what the
  land system says, the code, the act-by date, the clause and the sources), Findings, Action list, Items for counsel,
  Records to correct, Lease check, Payments, Drilling commitments, Division orders, Checks, Questions and open items,
  Drafts (not sent) and Sources.
- **Exceptions for review (Word).** Key figures, the result in brief, the findings at a glance, then the sections of
  the land procedure's template: act this month, the tracker of A items, items for counsel, records to correct,
  routed requests, obligations to watch, leases with no exceptions and source notes and gaps. Then the findings in
  detail, questions to expect, open items, the drafts, how the review was prepared, sources and an approval block
  for counsel and the land manager.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the obligations by
  month, what Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a
  note the analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post, pay, request a payment, approve or submit anything, never change a record in the land
  system, the division order system or accounts payable, and never contact a lessor.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never use an older export when a newer one exists, never apply a draft amendment, and never copy a status from
  last month's pack. Say what was set aside and why.
- Never state that a lease has expired, terminated, is held or is in breach, or that rights are released. Set out
  the facts and dates and route one question to counsel.
- Never invent a number, a date, a reason or a source. Mark what the files do not support as "Evidence not
  supplied" or Unsupported and name who can confirm it.
- Privacy: individual lessors by first name and initial, as the land system holds them. Never copy bank details,
  account numbers or phone numbers into the review.
- The review is a draft until the land manager approves it. Say so. Drafts stay drafts.
- Numbers and dates come from the scripts. Do not copy figures from last month's pack.

## Example

**Request:** "Help me review our lease obligations" with the sample files.

**Result** (check values for the sample, never copy them into a review): 32 obligations on 24 leases from the
export of Monday 2 November 2026: 17 A, 8 W, 5 N and 2 met. Eleven exceptions, five to act on within two weeks, with
2,320 net acres on the 10 leases that carry an A exception. The EF-0111 shut-in royalty of US$4,000 (due 12
November) is past its request cut-off while the only well is shut in and the land system still shows Held by
production. The EF-0107 and EF-0119 rentals are marked Paid with no cleared payment (Unsupported). The EF-0101
option request is due on 6 November, before the meeting. EF-0109 #3 is planned two days after its development
deadline. The executed amendment AM-2026-03 moved the EF-0114 option to 30 November while the land system shows 15
March 2027 (Mismatch). The EF-0121 commitment stays 31 December because AM-2026-05 is unsigned. The EF-0120
commitment is missing from the land system, EF-0106 net acres conflict (240 against 200), and DO-2307 still names
Relecloud Minerals after a recorded assignment. Three items go to counsel, eight records are proposed for
correction, and the export of 1 October and the draft amendment are set aside.
