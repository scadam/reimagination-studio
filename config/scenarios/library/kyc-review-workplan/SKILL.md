---
name: kyc-review-workplan
description: |
  Plans the KYC periodic reviews falling due in a date range and builds the evidenced due-diligence file for the
  client whose documents are supplied. Applies the procedure's document age limits today and on each due date,
  puts overdue reviews first, finds the reviews at risk of going overdue, marks complexity candidates, maps every
  checklist item to dated evidence, compares ownership across sources, tests twelve months of payments against the
  expected profile and drafts the outreach requests, with the risk rating left blank for the analyst. Delivers an
  Excel workbook that opens on a visual summary, a Word review file and a one-page web summary. Use when asked to
  "help me refresh KYC and build the client due-diligence file", "list the corporate periodic reviews due between
  November 1, 2026 and January 31, 2027", "build the KYC workplan sorted by due date", "which documents will be out
  of date for the upcoming reviews", "which periodic reviews are at risk of going overdue" or "build the periodic
  review file for this client". Do NOT use for onboarding new clients, investigating transaction monitoring alerts,
  setting a risk rating or changing anything in the client lifecycle system.
metadata:
  category: risk
  icon: ShieldCheckmark
  version: "1.0.0"
---

# KYC review workplan and client due-diligence file

## Overview

This skill helps a KYC and AML analyst refresh KYC for the corporate periodic reviews falling due. Cowork reads the
review procedure, plans the reviews due in the range with overdue reviews first, measures every document against
its age limit today and on each due date, and builds the evidenced review file for the client whose documents are
supplied. The analyst stays in charge: they choose the information, the team lead decides which reviews are complex
and who does them, the analyst on the review sets the risk rating, and the head of financial crime decides
extensions and escalations. Scripts in `scripts/` do every date calculation, comparison and count and build every
file, so no number is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you
are about to do and why in one sentence at each step, and keep messages short.

## When to use

- At the start of a month or quarter, to plan the periodic reviews falling due and the documents to ask for.
- Reviews are going overdue and the team lead needs to see which are at risk and why.
- A complex review needs its file: every checklist item matched to dated evidence, ownership compared across
  sources and activity tested against the expected profile.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Onboarding a new client, which follows the onboarding procedure.
- Investigating a transaction monitoring alert or writing a suspicious activity report.
- Setting or changing a risk rating, deciding complexity or changing a due date, assignment or status in the client
  lifecycle system. People do that.
- Checking a finished review memo before quality control.

## Quick start

```
User: "Help me refresh KYC and build the client due-diligence file"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/kyc-inputs/
3. Reads the rules            kyc.py load
4. Maps to evidence           kyc.py analyse
5. Checks dates and gaps      read evidence.md, write the findings part of narrative.json
6. Drafts the pack            finish narrative.json, kyc.py check, kyc.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/kyc-review-workplan; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/kyc-review-workplan 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name kyc-review-workplan 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/kyc-skill/`. The references are in `$D/references/`.
2. Check that `kyc.py`, `kyc_common.py`, `kyc_load.py`, `kyc_analyse.py`, `kyc_narrative.py`, `kyc_build.py`,
   `cwkit.py` and `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   rules", "Maps to evidence", "Checks dates and gaps", "Drafts the pack". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock to "I will use the files you
   attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Financial Services, corporate reviews due November 2026 to
     January 2027. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the review queue export, the procedure, the registry and screening
     exports and the client's documents and mail, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/kyc-inputs/

- Sample files: run `python3 working/kyc-skill/kyc.py sample --out working/kyc-inputs`. Tell the user these are 11
  made-up sources that stand in for what a KYC analyst uses when reviews fall due (the client lifecycle system, the
  registry, screening and payments systems, the client document store, the policy library, Outlook and Teams), plus a
  guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/kyc-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The four sample files offered on the scenario page work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the rules (task "Reads the rules")

1. Run `python3 working/kyc-skill/kyc.py load --in working/kyc-inputs --work working/kyc-run` with these options:
   - `--from YYYY-MM-DD --to YYYY-MM-DD` when the request names a due-date range ("due between November 1, 2026
     and January 31, 2027" gives `--from 2026-11-01 --to 2027-01-31`).
   - `--client "<reference or name>"` when the request names the client whose file to build, and `--segment
     "<segment>"` when it names a segment other than corporate clients.
   - `--as-of YYYY-MM-DD`: for the user's own files, today's date unless the user gives another date. Leave it out
     for the Contoso sample files, including the four files on the scenario page: the scripts then measure document
     ages at Monday 2 November 2026, the date the sample files are set at.
2. Tell the user in three to five short lines what you found: the company, the procedure version and what it sets
   (age limits, checklist items, planning rules), the range, the segment and the date documents are measured at,
   the client whose file will be built, and anything set aside and why (a draft document, the guide, personal
   details withheld on reading).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No due-date range (load prints a QUESTION line): offer the next three months from the measuring date (for the
     Contoso sample files, 1 November 2026 to 31 January 2027) or a range of their own, then re-run load with
     `--from` and `--to`.
   - Records for more than one client (load prints a Note): ask whose file to build, then re-run with `--client`.
   - The measuring date, only when the files point to a date far from today.
   If load ends with exit code 2, the review queue or the procedure with its age limits is missing. Stop, say which
   one, and ask for it. Never apply age limits or evidence lists from memory.

## Step 4: Map to evidence (task "Maps to evidence")

1. Run `python3 working/kyc-skill/kyc.py analyse --work working/kyc-run`.
2. If it ends with exit code 2, say what it printed (usually the range is not set) and ask for it.
3. Tell the user in one or two lines what was mapped, for example: "17 corporate reviews are in the plan, each with
   the evidence the procedure requires for its type and rating. The 30 checklist items for Tailspin Toys
   International are matched to dated evidence: 19 are met, 7 are open and 4 wait for the analyst or QC."

## Step 5: Check dates and gaps (task "Checks dates and gaps")

1. Read `working/kyc-run/evidence.md` in full. It holds the workplan, every finding with its facts and sources, the
   ownership comparison, the activity by corridor, the screening coverage, the evidence register, last year's open
   items, the risk factor facts and the drafts to write.
2. Tell the user in two to four short lines what the checks found: the overdue reviews and their restriction
   dates, the reviews at risk of going overdue and why, the gaps in the client file, and what needs a decision and
   by whom.
3. Start `working/kyc-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-file.md`: for every finding its meaning and action, for every flagged corridor its
   status and explanation, and for each of last year's open items Closed or Carried forward with a note.

## Step 6: Draft the pack (task "Drafts the pack")

1. Complete narrative.json: the headline, the summary, the rating rationale, five to eight questions, every draft in
   the template and the manager note. In short:
   - Every number and date comes from evidence.md or analysis.json, never from mental arithmetic.
   - Every statement cites its sources (S1, S2 and so on).
   - A dated document is evidence. A remark in mail or Teams is not, so a corridor explained only by a remark is
     Unsupported, with the person who can provide the document.
   - Never suggest, imply or recommend a risk rating. Give the facts for each factor and leave the rating blank.
   - The request to the client goes through the relationship manager, asks once for everything with a reply-by
     date, and never mentions screening, alerts, monitoring or any concern.
   - Natural persons by initials. Never copy an identity number, a date of birth or the reason for an absence.
2. Run `python3 working/kyc-skill/kyc.py check --work working/kyc-run` and fix everything it lists. Run it again
   until it passes.
3. Run:
   `python3 working/kyc-skill/kyc.py build --work working/kyc-run --out working/kyc-out --preparer "<user name and role>" --reviewer "<head of financial crime, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "KYC and AML analyst").
4. Publish the three files in working/kyc-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/kyc-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, what waits for a decision and who
   takes it (the team lead for complexity and assignments, the analyst for the rating, the head of financial crime
   for extensions), which file to open first (the workbook opens on its Summary sheet), and that the web page is the
   one to share with a manager. Offer one next step, such as putting the drafts in the user's Outlook drafts folder
   when they work on their own data. Drafts stay drafts and are never sent.

## Output

- **Workplan and review workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the reviews
  by due month (overdue, at risk, on track), the items for review with their status, the checks, how to read the
  workbook and links to every sheet. Then the Workplan (overdue first, with the start date, the documents to request
  and the complexity reasons), Findings, Document requests, Document currency, Capacity by week, Evidence register,
  Ownership comparison, Activity by corridor (with a chart), Proposed profile, Screening, Left out of the plan,
  Checks, Questions and open items, Drafts (not sent) and Sources.
- **Review file and workplan (Word).** Key figures, the result in brief, the findings at a glance, the workplan, the
  gaps and outreach requests, the evidence register for the client with every check evidenced, ownership and
  control, activity against the expected profile with the proposed update, screening, the risk rating rationale with
  the rating blank, questions to expect, open items, drafts (not sent), how the file was prepared, sources and
  approvals. Each finding sits in the section it belongs to.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, contact a client or relationship manager, submit a screening request, or change a
  due date, rating, assignment or status in the client lifecycle system.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Take age limits, evidence lists and planning rules only from the procedure supplied. If it is missing, stop.
- Never use a draft, unsigned or uncertified document as evidence. Record it and set it aside.
- Never invent a document date, a number, a reason or a source. Show "No date on file" and mark what is not
  supported, with the person who can confirm it.
- Never decide that a review is complex. Mark the candidate with its reasons for the team lead.
- Never set, suggest or imply a risk rating. The analyst on the review sets it.
- Never tip off a client: requests to clients never mention screening, alerts, monitoring or internal concerns.
- Natural persons by initials. Never show identity numbers, dates of birth, home addresses or health detail, and
  show absences without their reasons. Workload counts are for planning, never to compare analysts.
- The pack is a draft until the team lead, the analyst and the head of financial crime have taken their decisions.
  Say so.

## Example

**Request:** "Help me refresh KYC and build the client due-diligence file" with the sample files.

**Result** (check values for the sample, never copy them into a pack): 17 corporate reviews are due or overdue
between 1 November 2026 and 31 January 2027. Three are overdue, and Fabrikam Residences is restricted on Sunday 8
November 2026 unless the head of financial crime approves an extension. Seven more are at risk of going overdue,
12 clients need 29 client documents and five reviews are complexity candidates. For Tailspin Toys International
(KR-2026-0744, due Monday 14 December 2026) 19 of 30 checklist items are met, one of them lapsing before the due
date. The registry extract shows Harbour Holdings Ltd at 55 percent and Sam D. at 30 percent against 60 and 25 in
the certified chart. Canada payments are 66.7 percent above the profile and explained by the March 2026
acquisition, while US$410K of payments to Singapore since August 2026 are unsupported. Mei L. was last screened 105
days ago, and the client's draft ownership chart is set aside.
