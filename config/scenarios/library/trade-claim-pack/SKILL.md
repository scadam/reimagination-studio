---
name: trade-claim-pack
description: |
  Builds the claim pack for a trade operations and claims officer when goods arrive damaged, short or not to
  specification, and watches every open claim in the register. Reads the loss report, the survey and the shipment
  documents, finds the evidence each party needs, applies the claims playbook to set every notice and time-bar date
  (the earliest where sources differ), works out each party's claim with its limit or deductible, and drafts notices
  and replies that are never sent. Delivers an evidence checklist and claim workbook that opens on a visual summary, a
  Word claim pack with the drafts, and a one-page web summary. Use when asked to "Help me with trade claims
  notification and recovery", "start a claim for this damage report", "build the claim pack for this shipment", "we
  have a shortage on this B/L, prepare the claim", "which open claims have deadlines coming up" or "draft the notice of
  claim to the carrier". Do NOT use for accepting, refusing or negotiating a settlement, for claims already with
  external counsel or in arbitration, or for sending anything.
metadata:
  category: operations
  icon: ClipboardTask
  version: "1.0.0"
---

# Trade claim pack

## Overview

This skill helps a trade operations and claims officer protect every right of recovery when a loss is reported.
Cowork reads the case, finds the documents, applies the claims playbook and drafts the notices and replies. The
officer stays in charge: they choose the information and send the drafts, and the Head of trade operations approves
every amount, offer, extension and suit. Scripts in `scripts/` do every date, count, amount and check and build every
file, so nothing is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are
about to do and why in one sentence at each step, and keep messages short.

## When to use

- A customer, warehouse or sales desk reports goods damaged, short or off specification.
- A survey shows a loss and a notice period to the carrier, the insurer or the supplier is running.
- A claim file is incomplete: documents missing, amounts not worked out or notices not drafted.
- The claims officer wants this week's view of open claims: time bars, chasers, requests and offers.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Accepting, refusing or negotiating a settlement offer. The Head of trade operations decides.
- A dispute already with external counsel or in arbitration. Counsel directs the file.
- Sending notices, changing the claims register or any system. The officer does that after review.

## Quick start

```
User: "Help me with trade claims notification and recovery"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/claim-inputs/
3. Reads the case            tcp.py load, then tcp.py analyse
4. Finds the documents       report what is on file and what is missing
5. Applies the policy        report the dates, the amounts and the open claims
6. Drafts the reply          read evidence.md, write narrative.json, tcp.py check, tcp.py build, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/trade-claim-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/trade-claim-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name trade-claim-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/claim-skill/`. The references are in `$D/references/`.
2. Check that `tcp.py`, `tcp_common.py`, `tcp_load.py`, `tcp_analyse.py`, `tcp_check.py`, `tcp_build.py`,
   `make_sample_files.py` and `cwkit.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   case", "Finds the documents", "Applies the policy", "Drafts the reply". Move each to in progress and completed as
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
   - "Use the sample files": made-up data for Contoso Trading Group, a coffee shipment delivered in November 2026.
     Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the loss report, the shipment documents, the claims playbook, the claims
     register and the mail about the claim, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/claim-inputs/

- Sample files: run `python3 working/claim-skill/tcp.py sample --out working/claim-inputs`. Tell the user these are
  13 made-up sources that stand in for what a claims officer uses (the trade system's shipment file, the claims
  mailbox and the surveyor's report, the claims playbook, the claims register, the carrier's conditions, a terminal
  export, the claims channel in Teams and four mails), plus a guide that answers anything you would otherwise ask.
  Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/claim-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The four files on the scenario page (shipment documents, loss and survey report, playbook,
  claims register) work on their own.
- Search: follow `references/finding-sources.md`. Show the user what you found (files, and mail and messages by
  sender and date) and ask them to confirm before you use it.

## Step 3: Reads the case (task "Reads the case")

1. Run `python3 working/claim-skill/tcp.py load --in working/claim-inputs --work working/claim-run`.
2. Tell the user in three to five short lines what you found: the shipment (B/L, vessel and route), the loss as
   reported, the date the deadlines are counted from, which file plays which part, and anything set aside and why
   (site notes, an older playbook, the guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No date to count from, or the user wants another: ask, then re-run load with `--as-of YYYY-MM-DD`.
   - More than one shipment and the loss report names no B/L: ask, then re-run load with `--bl <number>`.
   - The Head of trade operations' name, only if no file names them: pass it with `--head "<name>"`.
   If load ends with exit code 2, a required source is missing (the loss report or survey, the bill of lading, or
   the playbook's time limits). Stop, say what is needed and wait. Never set a date from memory.
4. Run `python3 working/claim-skill/tcp.py analyse --work working/claim-run`. If it ends with exit code 2, stop and
   give its reason: the register already holds a claim for this B/L (tell the officer before opening a second
   one), the files show no loss, or there is no date to count from.
5. Tell the user in one line, for example: "New claim CLM-26-032 for B/L FMR-PD-26-0912: 118 bags wet in two
   containers, and 20 bags invoiced but never loaded."

## Step 4: Finds the documents (task "Finds the documents")

The analysis matches every document to the playbook's checklist for the carrier, insurance and supplier claims, with
what is on file, what is partial or missing and who holds it. It compares the bag count of every source down to each
container, finds what a total hides, and sets aside drafts and superseded files.

Tell the user in one or two lines, for example: "7 of 14 documents are on file. The delivery receipt (customer), the
photographs (surveyor) and the loading tally (supplier) are missing, and the survey was not joint."

## Step 5: Applies the policy (task "Applies the policy")

The analysis sets every notice and time-bar date from the playbook, the certificate, the contracts and the carrier's
conditions, takes the earliest where they differ, and marks each date Late, Due today, Urgent, Due soon or On track.
It works out each party's claim with its limit or deductible, decides who is liable, checks every open claim in the
register (time bars, extensions, requests, offers, missing dates, chasers) and the notice history behind the KPI.

Tell the user in two or three lines, the passed date first as the playbook asks: for example "The carrier's 3-day
notice period ended on Saturday 21 November 2026 on the earliest reading, so its notice goes today, dated today. The
supplier notice is due today and the insurer's on Tuesday 24 November 2026." Then one line on the amounts and one on
the open claim most at risk.

## Step 6: Drafts the reply (task "Drafts the reply")

1. Read `working/claim-run/evidence.md` in full.
2. Write `working/claim-run/narrative.json` from `narrative_template.json`, following
   `references/writing-claim-notices.md`. In short:
   - Every number, date and ID comes from evidence.md, never from mental arithmetic. Cite sources as [S1].
   - Keep each finding's status. Write `what` with citations, `why` and the `action`.
   - Finish each draft from its starting text. Keep the playbook wording word for word, name the B/L or claim, put
     no amount in any draft to a counterparty or the customer, and never admit fault, say a limit was missed, waive
     a right, accept an offer or grant an extension. No source tags in drafts.
   - Write five to eight questions with suggested answers, the headline, the summary, the decisions note and the
     manager note.
3. Run `python3 working/claim-skill/tcp.py check --work working/claim-run` and fix everything it lists.
4. Run:
   `python3 working/claim-skill/tcp.py build --work working/claim-run --out working/claim-out --preparer "<user name and role>" --reviewer "<Head of trade operations, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Trade operations and claims
   officer"). The reviewer is the Head of trade operations named in the files or the user's answer, else leave it
   empty.
5. Publish the three files in working/claim-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
6. Show the result card: pass `working/claim-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
7. Under the card, write no more than 120 words: the passed or urgent date first, the notices to send today and who
   approves the amounts, which file to open first (the workbook opens on its Summary sheet, and the claim pack holds
   every draft), and that the web page is the one to share with a manager. Offer one next step, such as placing the
   drafts in the user's Outlook drafts (only on the user's own data, and only as drafts) or running the recovery
   tracker again next Monday.

## Output

- **Evidence checklist and claim workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of
  when each date falls due, the most urgent dates with status colours, the checks and how to read the workbook. Then
  Notices and time limits (every date with its basis, the other readings and the owner), Findings, Evidence
  checklist, Claim calculation (live formulas), Claim by party (before and after limits), Recovery tracker (every
  claim in the register), Notice history (the KPI), Checks, Questions and open items, Drafts (not sent) and Sources.
- **Claim pack and notices (Word).** Key figures, the result in brief, findings at a glance, what happened, who is
  liable and why, every notice and time-bar date, the claim amounts, the evidence and who holds what is missing, the
  open claims that need action this week, the decisions for the Head of trade operations, findings in detail,
  questions, open items, every draft (not sent), how the pack was prepared, sources and the approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  officer can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a notice, a claim or a message, never post in Teams, never change the claims register or a
  source file. Drafts stay drafts until the officer sends them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never invent a date, a count, a price or a survey finding. Use the survey count rather than an estimate, show every
  reading where sources disagree and apply the earliest. If a date has passed, say so first and never backdate.
- Use only the playbook in force and final, signed documents. Set aside drafts, site notes and older playbooks, and
  say which.
- In drafts, never admit fault, waive a right, accept or refuse an offer, or grant an extension. Keep the playbook's
  reservation of rights. No amount goes to a counterparty before the Head of trade operations approves it.
- Keep commercial terms apart: no sale price or margin in a carrier, insurer or supplier claim, and no supplier,
  purchase price or recovery amount in a letter to the customer.
- Withhold personal and health detail about anyone. Liability and time-bar positions are working positions. Ask
  legal counsel where the conditions or the governing law are unclear.
- The pack is a draft until the Head of trade operations approves it. Say so.

## Example

**Request:** "Help me with trade claims notification and recovery" with the sample files.

**Result** (check values for the sample, never copy them into a pack): new claim CLM-26-032 for B/L FMR-PD-26-0912
on MV Fabrikam Aurora, deadlines counted from Monday 23 November 2026. The carrier's 3-day notice period ended on
Saturday 21 November 2026 counted from the terminal release (Late), against today from the warehouse delivery. The
supplier quantity notice is due today (14 days in the playbook, 21 in the contract) and the insurer's on Tuesday 24
November 2026 (Urgent). 118 bags are damaged and 20 bags were never loaded (Conflict). Amounts for approval: carrier
US$15,641.90 claimed, capped at US$14,160.00 by its limit, insurer US$15,641.09 after the deductible, supplier
US$4,620.00. A sales desk estimate of US$29,160 at the sale price is Unsupported. The register shows CLM-26-024
time-barred on Friday 18 December 2026 with no extension (At risk), an offer on CLM-26-027 to decide and 11 of 14
claims notified in time. The site notes and the March 2025 playbook are set aside, and a sentence about a warehouse
worker's health is withheld. 11 drafts are written, and none is sent.
