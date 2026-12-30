---
name: eight-d-response-review
description: |
  Prepares the review of a supplier's 8D corrective action response for a supplier quality engineer. Reads the
  history of the request, builds the evidence pack lot by lot, tests every claim of the 8D against the inspection
  records, the request register, the supplier's evidence and the supplier quality manual, checks containment,
  effectiveness and recurrence, and drafts the reply to the supplier and the notes for containment, escalation and
  purchasing, all unsent. Delivers an Excel recurrence risk list and case file that opens on a visual summary, a Word
  8D review with gaps and evidence and a one-page web summary. Use when asked to "help me drive a supplier corrective
  action (8D)", "review this 8D response", "build the case file and review this supplier response against our
  manual", "is the corrective action effective", "which open supplier corrective actions are likely to recur" or
  "draft the reply to the supplier". Do NOT use for checking whether the same failure has occurred at other plants or
  suppliers (use recurrence-deployment-check), supplier audits or scorecards, or closing the request in the quality
  system.
metadata:
  category: operations
  icon: ClipboardTask
  version: "1.0.0"
---

# Supplier 8D response review

## Overview

This skill helps a supplier quality engineer review a supplier's 8D response to a corrective action request. Cowork
reads the history of the request, builds the evidence pack, tests each claim of the 8D against Contoso's records and
the supplier quality manual, and drafts the reply. The engineer stays in charge: they choose the information, decide
whether the revision is accepted and send the reply themselves, and the Head of quality decides any escalation.
Scripts in `scripts/` do every calculation, test and file, so no date, lot, quantity or status is typed by hand. This
may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence at
each step, and keep messages short.

## When to use

- A supplier has sent an 8D response or a new revision of it.
- A defect came back after a corrective action was closed.
- The engineer wants to know whether the evidence supports the stated root cause and whether the action works.
- The Head of quality asks which open requests are likely to recur.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Checking whether the same failure has occurred at other plants or suppliers. Use recurrence-deployment-check.
- Supplier audits and scorecards, which follow their own procedures.
- Accepting, rejecting or closing a request, or charging back costs. People decide, and the skill never changes the
  quality system.

## Quick start

```
User: "Help me drive a supplier corrective action (8D)"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/8d-inputs/
3. Reads the history           eightd.py load
4. Builds the evidence pack    eightd.py analyse
5. Tests each claim            read evidence.md, write the claims part of narrative.json, eightd.py check --part claims
6. Drafts the reply            write the rest of narrative.json, eightd.py check, eightd.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/eight-d-response-review; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/eight-d-response-review 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name eight-d-response-review 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/8d-skill/`. The references are in `$D/references/`.
2. Check that `eightd.py`, `eightd_load.py`, `eightd_analyse.py`, `eightd_build.py`, `eightd_common.py`, `cwkit.py`
   and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the analysis.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   history", "Builds the evidence pack", "Tests each claim", "Drafts the reply". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Manufacturing, request SCAR-2026-0147, autumn 2026. Your own
     files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the request and its 8D, the inspection records, the request register,
     the supplier's evidence and the related mail and Teams messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/8d-inputs/

- Sample files: run `python3 working/8d-skill/eightd.py sample --out working/8d-inputs`. Tell the user these are 13
  made-up sources that stand in for what a supplier quality engineer uses (the quality system, the supplier's 8D and
  its earlier revision, the supplier quality library, the supplier's evidence, the supplier portal, the ERP, Outlook
  and Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork
  asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/8d-inputs/. Zip files
  and .eml files with attachments are fine. For a named SharePoint or OneDrive folder, list it and download every
  file. Do not search beyond what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the history (task "Reads the history")

1. Run `python3 working/8d-skill/eightd.py load --in working/8d-inputs --work working/8d-run`.
2. Tell the user in three to five short lines what you found: the request, part, supplier and plant, the 8D revision
   under review and its date, which file plays which part, the review cutoff, and anything set aside and why (an
   earlier revision, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - More than one request or revision: ask which, then re-run load with `--request SCAR-... --revision B`.
   - No review cutoff in the files: ask, then re-run load with `--cutoff YYYY-MM-DD`.
   - No supplier quality manual: offer the standard rules in `references/review-rules.md` or their own manual, and
     re-run load with `--default-rules` if they accept.
   - Permission to use the supplier's material, only when the user's own files do not settle it. If they say no,
     re-run load with `--supplier-material no` and stop.
   If load ends with exit code 2, a required source is missing (the 8D, the inspection lots or the rules): say which
   one and stop.

## Step 4: Build the evidence pack (task "Builds the evidence pack")

1. Run `python3 working/8d-skill/eightd.py analyse --work working/8d-run`.
2. Tell the user in one or two lines what the evidence pack shows, for example: "17 lots lined up: the containment
   window holds 7 lots and 3,100 pieces, the 8D lists 6, and 2 lots have been made since the change. 13 checks ran,
   2 failed." If it ends with exit code 2, show the reason and stop.

## Step 5: Test each claim (task "Tests each claim")

1. Read `working/8d-run/evidence.md` in full.
2. Start `working/8d-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-review.md`, and write now the claims, the disciplines and the findings. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every reason cites its sources (S1, S2 and so on) and names the lot, record, message or rule behind it.
   - Keep the statuses marked FIXED. For the other claims choose from the allowed statuses and say why. A
     supplier's statement is not evidence.
   - Every claim that is not Supported gets the evidence to request from the supplier.
   - Never state a root cause of your own. Count operators by shift and leave out personal details.
3. Run `python3 working/8d-skill/eightd.py check --work working/8d-run --part claims` and fix everything it lists.
4. Tell the user in one or two lines, for example: "9 of 21 claims are supported, 3 are unsupported and 3 conflict
   with the records. The failure repeats a request closed less than a year ago."

## Step 6: Draft the reply and save (task "Drafts the reply")

1. Add to narrative.json the headline, the summary, the recommendation, five to nine questions the engineer or the
   Head of quality is likely to ask, the body of every draft in the template (the reply to the supplier, and the
   containment, escalation and purchasing notes where the template has them) and the manager note. Drafts are
   never sent.
2. Run `python3 working/8d-skill/eightd.py check --work working/8d-run` and fix everything it lists.
3. Run:
   `python3 working/8d-skill/eightd.py build --work working/8d-run --out working/8d-out --preparer "<user name and role>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Supplier quality engineer").
4. Publish the three files in working/8d-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/8d-run/result-card.json` to render_ui unchanged. If it cannot be drawn, give
   the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the most urgent action (for example a
   lot outside containment), what needs a decision and who decides, which file to open first (the workbook opens on
   its Summary sheet), and that the web page is the one to share with a manager. Offer one next step, such as putting
   the drafts in the user's Outlook drafts folder (only when they work on their own data, and never sent) or
   re-running when the next revision arrives.

## Output

- **Recurrence risk list and case file (Excel).** Opens on a Summary sheet: key figures, the story, the largest
  measured value per lot against the limit, the recurrence risk of every open request, the checks, how to read the
  workbook and links to every sheet. Then Recurrence risk, Findings, Claims tested (with a chart by discipline), 8D
  disciplines, Manual rules, Lots and containment, Timeline, History, Cost recovery, Checks, Questions and open
  items, Drafts (not sent) and Sources.
- **8D review with gaps and evidence (Word).** Key figures and the result in brief, the findings at a glance, the
  proposed position on the revision, each discipline against the manual, the claims tested, containment,
  effectiveness, history and recurrence, deadlines, costs to recover, the evidence requested, findings in detail,
  questions to expect, open items, the drafts (not sent), how the review was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the picture of the
  defect by lot, what Cowork did step by step, the items for review, how to read the files, the KPI this work moves
  and a note the engineer can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send the reply, contact the supplier, accept, reject or close a request, raise a debit note or
  change any record or source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed, use the supplier's
  material for this review only, and never upload data to an outside service.
- Review the latest revision of the 8D only. Set aside earlier revisions and say so.
- Never count a lot produced before the implementation date as evidence that the action works.
- Never invent a number, a date, a reason or a source, and never state a root cause of your own. Mark what the
  records do not support and say what evidence to ask for.
- Count operators by shift or role. Never repeat operator identifiers, initials or health details.
- The review is a draft until the supplier quality engineer accepts it, and the Head of quality decides any
  escalation. Say so.

## Example

**Request:** "Help me drive a supplier corrective action (8D)" with the sample files.

**Result** (check values for the sample, never copy them into a pack): SCAR-2026-0147, bearing seat bore oversize on
motor flange CM-FL-260 from Adventure Works, revision B of 28 October 2026. 9 of 21 claims are supported, 6 partly
supported, 3 unsupported and 3 in conflict. The failure repeats SCAR-2025-0233, closed on 20 November 2025 with the
same cause, whose 200-part insert change was taken out of the control plan in March 2026, so it goes to the Head of
quality. Lot L-26-0771 (400 pieces) is inside the containment window but not in D3, with 180 flanges still in main
stores, although the 8D total of 2,700 matches Contoso's holds. 2 of 3 conforming lots have been made since the change
on 5 October 2026 (L-26-0790 was received after it but made before it). The full 8D arrived 8 days late with only a
phone extension. US$6,197.60 is claimable, with US$2,240.00 of line stoppage held and a US$464.00 duplicate excluded.
On the app's three files alone, the review still finds the containment gap, the recurrence, the late response and the
unchanged control plan, and lists what it could not test.
