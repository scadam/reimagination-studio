# Packaged skill: eight-d-response-review

Scenario page: "Help me drive a supplier corrective action (8D)" (Manufacturing; Supplier quality engineer).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for the 8D review

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything. The supplier's material is used for this review only.

## What a large manufacturer uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | The supplier's 8D report, latest revision, with its revision history | "8D", "SCAR response", "corrective action report", the request id | Mail from the supplier, supplier portal, case folder | Required |
| 2 | Incoming inspection lots for the part and supplier: dates, quantities, results, nonconformance reports, and the individual readings if available | "incoming inspection", "receiving inspection", "inspection lots", "NCR" | Quality management system export in the case folder or the quality site | Required |
| 3 | Supplier quality manual, or the sheet that quotes its review rules | "supplier quality manual", "SQM", "supplier requirements", "Manual rules" | Controlled documents library | Required (or the standard rules in review-rules.md, if the user accepts them) |
| 4 | Request register with the written extensions, the supplier directory and the audit findings | "SCAR register", "corrective action log", "supplier audit findings" | Supplier quality SharePoint library | Strongly advised (history, recurrence and deadlines) |
| 5 | The supplier's evidence: sort results, tool change log, training record, capability study, control plan and failure mode analysis | Attachments to the 8D | Mail attachment or supplier portal | Advised |
| 6 | Deliveries with certificates of conformance | "ASN", "shipping notice", "certificate of conformance", "CoC" | Supplier portal export | Advised (shipment dates and escape) |
| 7 | Stock by lot and where used | "batch stock", "stock by lot", "where-used" | ERP report | Advised (containment) |
| 8 | Quality cost postings for the request | "quality cost", "cost collector", "NCR costs" | ERP export | Optional (cost recovery) |
| 9 | Mail with the supplier | The request, the interim response, any message about dates, each revision | Outlook | Advised (interim date and extensions) |
| 10 | Plant channel messages | Line problems, holds, the escalation, the buyer's request | Teams | Optional |

## How to search

1. Fix the case first: the request id (for example SCAR-2026-0147), the part number and the supplier.
2. Files: search Microsoft 365 for the request id, the part number with "inspection", "8D", "register" and
   "manual". Prefer the newest export of each kind in the case folder. Ignore personal copies unless nothing else
   exists, and then say so.
3. Mail: search the request id in the subject and body from the date the request was raised. Read each message in
   full and save the attachments (8D revisions and evidence) into the inputs folder.
4. Teams: read the supplier quality channel of the plant for the same dates. Keep only messages about the request,
   the part or its lots.
5. Download each file into working/8d-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (files, and mail and messages by sender and date) and ask them to
   confirm, including that the supplier's material may be used for this review. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save mail as .eml files when you can. Otherwise write one text file, mail-export.txt, with one block per message:

```
From: Carlos Slattery <carlos.slattery@adventure-works.com>
Sent: Wednesday, 16 September 2026 17:42
To: Alex Wilber
Subject: RE: SCAR-2026-0147: interim response
<the message body, as written>
```

Teams messages go in teams-channel.txt, one line per message:

```
[Wed 30 Sep 2026 10:12] Isaiah Langer (Incoming inspection lead): <the message, as written>
```

Copy text exactly as written, except personal health details, which you leave out.

## If something is missing

| Missing | What to do |
|---|---|
| The 8D | Stop. There is nothing to review. Ask for it. |
| Inspection lots | Stop. Claims cannot be tested without them. Ask for the export. |
| Review rules | Offer the standard rules in review-rules.md. If the user accepts, run load with `--default-rules` and say so in the pack. |
| Register | Carry on. Recurrence and deadlines are not tested, and the review says so. |
| Supplier evidence | Carry on. The claims it would support are Unsupported, and the reply asks for the evidence. |
| Deliveries, stock, costs, mail or Teams | Carry on. The review lists what it could not test. |
````

## references/review-rules.md

````markdown
# Review rules and how the scripts apply them

## Standard review rules

The scripts always use the rules in the user's supplier quality manual (or the sheet that quotes them). Only when
the files hold no manual and the user accepts it does the review use these standard rules, run with
`load --default-rules`. The pack then says it used the skill's standard rules rather than the user's manual.

| Clause | Topic | Rule |
|---|---|---|
| 4.1 | Interim response | Containment and disciplines D1 to D3 are returned within 2 business days of the request. |
| 4.2 | Full response | The full 8D, disciplines D1 to D8, is returned within 14 calendar days of the request. |
| 4.3 | Extension | A later date counts only if supplier quality agreed it in writing and it is recorded in the request register. |
| 4.4 | Review time | Supplier quality replies to each 8D revision within 5 business days of receipt. |
| 5.1 | Root cause | The root cause explains why the defect occurred and why it escaped detection, and covers every affected lot. |
| 5.2 | Corrective action | The control plan and the failure mode analysis are updated, with revision and date, before an implementation date is claimed. |
| 5.3 | Containment | Every lot produced from the first nonconforming production date to the implementation date is in scope, with quantity by lot. |
| 6.1 | Effectiveness | Three consecutive conforming lots produced after the implementation date, or 30 days of conforming production after it. |
| 6.2 | Evidence | A lot produced before the implementation date does not count as evidence that the corrective action works. |
| 6.3 | Recurrence | The same failure mode at the same supplier within 12 months of an earlier request being closed is a recurrence and goes to the Head of quality. |
| 6.4 | Capability | A capability study offered as evidence is dated after the implementation date and shows a Cpk of at least 1.33. |
| 7.1 | Closure | Supplier quality closes a request only after effectiveness is shown. |
| 9.1 | Personal data | Records that name individuals are summarised by role or shift in reviews, and health details are never repeated. |

## How the scripts read and apply a manual

- Rules are matched by topic words rather than clause numbers (for example "business days" with "D1 to D3",
  "consecutive" for effectiveness, "same failure mode" for recurrence), and their numbers are read from the text.
- Containment window: from the production date of the first nonconforming lot to the implementation date stated in
  D6 (or D5). Every lot produced in the window must be in D3. A lot outside D3 that Contoso still holds is "Held, not
  in the 8D". A lot outside D3 that was released is "Not contained".
- Effectiveness: only lots produced after the implementation date count. A lot received after the change but
  produced before it does not.
- Recurrence: the same failure mode (same code and similar wording, never opposite directions such as above and
  below) at the same supplier, with the earlier request closed before the new one was raised.
- Recurrence risk of each open request: High when the failure mode recurs within the rule's period and either the
  stated cause repeats or an audit finding for the supplier is overdue. Medium for one of these signs (or an earlier
  occurrence outside the period). Low for none.
- Discipline classes: Adequate when every claim is supported and the rule for the discipline is met, Incomplete when
  part is missing or unsupported, Not addressed when the 8D does not cover it. Root cause is assessed twice: why the
  defect occurred and why it escaped detection.
- Costs: sorting, administration and scrap at the manual's rates and the purchase price, each cost claimed once,
  consequential costs (line stoppage) held for the buyer under the supplier quality agreement.
````

## references/writing-the-review.md

````markdown
# Writing narrative.json for the 8D review

Start from `working/8d-run/narrative_template.json` and save the result as `working/8d-run/narrative.json`. Read
`working/8d-run/evidence.md` in full first. It lists every claim of the 8D with the facts the scripts found, every
discipline, every finding, the rules applied, the recurrence risk list, the timeline, the costs and the drafts to
write. The quickest way is a short Python script that reads analysis.json for the ids, holds your wording and writes
narrative.json.

## Rules

- Take every number, date, lot, quantity and amount from evidence.md or analysis.json. When you need a new figure (a
  difference, a sum), compute it with Python. Never do arithmetic in your head.
- Cite sources as [S1] or [S2, S5] in the summary, the recommendation, the claim and discipline reasons, the
  "what" of each finding and the answers to questions. Name the lot, record, message or rule behind
  each fact. Drafts go to people, so they carry no citations.
- Keep every status marked FIXED. For the other claims, choose from the allowed list and say why.
- Never state a root cause of your own. Test the supplier's statements against the records and say what the records
  show and what they do not.
- Lots before the implementation date never count as evidence that the action works.
- Formal British English, full sentences, no contractions, no semicolons, no exclamation marks, no Markdown. Dates in
  prose like "Monday 5 October 2026". Money as in evidence.md, for example US$6,197.60.
- Write "the records show", "no record supports", "the certificates say otherwise". Avoid adjectives such as
  "significant" without a number.
- Never write that anything was sent, approved or changed, and never promise. Drafts ask, they do not commit.
- Privacy: count operators by shift. Never copy operator identifiers, initials or any health detail, and never quote
  a sentence that held a personal detail.

## Claim status

| Status | Use it when |
|---|---|
| Supported | The records confirm the claim and nothing contradicts it. |
| Partly supported | Part of it is confirmed, but the record covers less than the claim says (one cell of two, one shift of two, a total without the lots). |
| Unsupported | No record in the files supports it. A statement by the supplier is not evidence. |
| Conflict | The records say otherwise. The script sets it. |

## Fields

| Field | Content |
|---|---|
| headline | One sentence under 300 characters, without citations: whether the revision can be accepted and the two or three reasons that matter most. |
| summary | Two to four sentences with citations: recurrence, containment, effectiveness, and what else stands out (lateness, costs). |
| recommendation | Two to four sentences with citations: the proposed position on the revision, what keeps the request open and what goes to the Head of quality. The supplier quality engineer decides. |
| claims[].reason | One or two sentences: what the records show, naming the lot, record or rule. |
| claims[].request | For every status other than Supported: the evidence to ask the supplier for, in one sentence. It goes into the reply. |
| disciplines[].reason | One sentence: why the class, with the clause where there is one. |
| findings[].title | Keep it or sharpen it. A plain sentence that states the point, under 120 characters. |
| findings[].what | What Cowork found, with numbers, lots, dates and citations. |
| findings[].why | Why it matters: the rule, the risk to Contoso and the decision it affects. |
| findings[].action | What should happen next, by whom and by when, with dates from evidence.md. |
| questions | Five to nine questions the supplier quality engineer or the Head of quality is likely to ask, with suggested answers and sources. Cover: can the revision be accepted, is it a recurrence, where the suspect parts are, when the request can close, the costs, and what the supplier must send. |
| drafts[].body | The message, ready to edit: greeting, two or three lines of context, numbered points, the date to reply by, and a closing with the user's first name. See below. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |

## The drafts

- Supplier reply: say that the revision is not accepted yet (or is accepted), list the points accepted, then the
  points not accepted with the evidence requested, grouped by discipline and numbered, give the date for the next
  revision from evidence.md and say that the request stays open until effectiveness is shown. Factual and polite,
  with no blame and no threat.
- Containment note: what to block, where, how many pieces, and what to trace in production.
- Escalation note: the recurrence facts, the rule, and the decision needed, before the supplier review date.
- Purchasing note: the claimable amount with its parts, what is held and why, what is excluded and why, and where
  the evidence is.

## Example (one claim and one finding, from a different case)

```json
{"id": "D5.2", "status": "Partly supported",
 "reason": "The torque log shows the new setting on press 1 only, from Monday 2 March 2026 [S4]. Nothing covers press 2.",
 "request": "Torque records for press 2 since the change."}
```

```json
{"id": "F2", "title": "Lot B-3381 was produced inside the window but is not in containment",
 "what": "Lot B-3381 (600 pieces) was produced on Tuesday 10 February 2026, inside the containment window, and is not in D3 [S2, S1]. The stock report shows 250 pieces in stores and 350 issued to line 1 [S6].",
 "why": "Rule 5.3 puts every lot of the window in scope. Suspect parts are still being used in production.",
 "action": "Block the 250 pieces in stores today and trace the 350 issued to line 1 with the line supervisor."}
```

Then run `python3 working/8d-skill/eightd.py check --work working/8d-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/eightd.py, scripts/eightd_analyse.py, scripts/eightd_build.py, scripts/eightd_common.py, scripts/eightd_load.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. Lot L-26-0771 (400 pieces, made 23 September 2026) is inside the containment window but not in D3. 180 flanges are still in main stores, 220 went to line 3 and two pumps were set aside on 27 October. The 8D total of 2,700 pieces equals Contoso's holds, so a check of totals alone hides it (Gap (D3.1 Conflict))
2. The failure repeats SCAR-2025-0233 (same part, failure mode and stated cause), closed 20 November 2025, 298 days before the new request. Its fix, an insert change every 200 parts, was taken out of the control plan in revision 3, and SCAR-2026-0061 (CM-FL-270) also closed within 12 months (Needs decision (Head of quality))
3. Effectiveness: 2 of 3 conforming lots produced after the change of 5 October 2026. Three lots received after the change passed, but L-26-0790 was made on 1 October and does not count. The request for closure is premature (Not yet shown (D8.2 Unsupported))
4. D8 says no nonconforming lot shipped since the change, but L-26-0784 was dispatched on 5 October and rejected (Conflict)
5. The control plan stays at revision 3 of 2 March 2026 and the failure mode analysis is unchanged. The air gauge check of D5 conflicts with the control plan, and audit finding AF-26-013 is overdue (Not met)
6. D4 does not explain why the defect escaped. The certificates of conformance report conforming bores for all five rejected lots, 6 to 16 micrometres below Contoso's readings (Conflict)
7. The supplier's sort of 16 September covered that day's stock only. Four lots made after it (1,800 pieces) were never sorted, two failed, and the interim mail said that every flange would be checked (Gap (D3.3 Partly supported))
8. The full 8D was due 28 September and arrived 6 October, 8 days late, with the extension agreed only by phone (Late)
9. Harder castings and "all affected lots on cell 2" have no record behind them (Unsupported)
10. The capability study (Cpk 1.56) is dated 10 March 2026, before the change (Out of date)
11. Shift B was trained on 19 October, after it machined the part on 8 October (Partly supported)
12. US$8,901.60 booked: a duplicate sorting posting (US$464.00) is excluded and the line stoppage (US$2,240.00) is held for the buyer, so US$6,197.60 is claimable (Needs decision (buyer))
13. Revision A of the 8D is superseded and set aside (Set aside)
14. The training record names operators and a Teams message holds a health detail: the outputs count operators by shift and leave the detail out (Check passes)
15. Clean passes: the interim response arrived on time, D2 agrees with inspection, the 340 readings agree with the lot results, and the 150-part insert change and coated grade are in use on cell 2 (Pass and Supported)

## What it gives back

- 8D review with gaps and evidence: Each discipline and claim of the 8D tested against your records and manual, with the evidence to request. Document.
- Recurrence risk list: Opens on a one-page summary with the bore of every lot and the recurrence risk of every open request, then the full case file. Workbook.
- Supplier follow-up drafts (unsent): The reply to the supplier and the notes for containment, escalation and purchasing, in the review and the workbook. Email drafts.
- What Cowork did: A one-page summary of the run and the KPI it moves, to share with a manager. Web page.
