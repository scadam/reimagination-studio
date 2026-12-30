---
name: billed-vs-entitled-reconciliation
description: |
  Reconciles a month's client billing to the signed agreements for an agency billing and finance analyst. Reads
  every signed agreement, amendment and change order into a sourced terms register, works out what each client may
  be billed for the month (retainers, escalators, approved extra hours, rate cards, commission, costs at net, change
  orders), compares it line by line with the invoice lines, vendor costs and earlier months, flags every under-billed,
  over-billed or unsupported line with the clause behind it, and drafts the billing corrections, the exceptions for
  the account leads and the messages. Delivers an Excel workbook that opens on a visual summary, a Word document of
  billing corrections for approval and a one-page web summary. Use when asked to "help me reconcile contracts to
  billing", "reconcile this month's billing to the signed agreements", "which clients are under-billed this month?",
  "build the billing terms for October" or "draft the billing corrections for the close". Do NOT use for drafting or
  posting journals, negotiating scope, settling a disputed clause or chasing payment.
metadata:
  category: finance
  icon: Receipt
  version: "1.0.0"
---

# Contract-to-billing reconciliation

## Overview

This skill helps an agency billing and finance analyst reconcile the month's billing to the signed client
agreements within the close, so that fees are not left unbilled. Cowork reads every agreement, compares it with
billing, flags each difference and drafts the corrections. The analyst stays in charge: they choose the information,
the accountant verifies the terms, account leads agree the wording and the chief financial officer approves the
corrections. Scripts in `scripts/` do every calculation and build every file, so no number is typed by hand. This may
be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one sentence at each
step, and keep messages short.

## When to use

- The month's billing run has posted and the close is coming up.
- An amendment, a change order or an approval of extra hours was signed since the last close.
- The controller asks which clients are under-billed or over-billed, and why.
- The agreements register or the billing rules may be out of date with the signed documents.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Drafting, validating or posting journals. This skill drafts billing corrections and states the account mapping.
- Negotiating scope or settling a disputed clause. That goes to the account director and legal counsel.
- Revenue recognition judgements, collections or chasing payment.
- Raising invoices, credit notes or rule changes in the ERP. The billing lead does that after approval.

## Quick start

```
User: "Help me reconcile contracts to billing"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/bvr-inputs/
3. Reads every agreement     reconcile.py load
4. Compares with billing     reconcile.py analyse
5. Flags each difference     read evidence.md, write the findings into narrative.json
6. Drafts corrections        write the corrections and drafts, reconcile.py check, reconcile.py build, publish
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/billed-vs-entitled-reconciliation; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/billed-vs-entitled-reconciliation 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name billed-vs-entitled-reconciliation 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/bvr-skill/`. The references are in `$D/references/`.
2. Check that `reconcile.py`, `bvr_common.py`, `bvr_terms.py`, `bvr_load.py`, `bvr_analyse.py`, `bvr_check.py`,
   `bvr_build.py`, `cwkit.py` and `make_sample_files.py` are present and that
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
   - "Use the sample files": made-up data for Contoso Media Agency, the October 2026 close. Your own files are not
     touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the signed agreements and amendments, the agreements register and billing
     rules, the month's invoices and vendor costs, the scope change log, client approvals in Outlook and the billing
     close channel, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/bvr-inputs/

- Sample files: run `python3 working/bvr-skill/reconcile.py sample --out working/bvr-inputs`. Tell the user these
  are 13 made-up sources that stand in for what an agency billing analyst uses at month end (the contract
  repository, the finance register with the ERP billing rules, ERP billing, payables and receivables exports, the
  timesheet system, the scope change log, Outlook and Teams, and last month's reconciliation), plus a guide that
  answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/bvr-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what the
  user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read every agreement (task "Reads every agreement")

1. Run `python3 working/bvr-skill/reconcile.py load --in working/bvr-inputs --work working/bvr-run`.
2. Tell the user in three to five short lines what you found: the company, the service period and the close date,
   which file plays which part, how many signed documents and billing terms were read, what was set aside and why (a
   draft renewal, an amendment signed by one party, the guide), and the sources not supplied (their checks will say
   Not checked). Say that employee ids, cost rates and personal notes were left out on reading.
3. If `load` names a client with no signed document read, open that client's agreement yourself, write its billing
   terms with exact quotes into `working/bvr-run/terms_added.json` as `references/finding-sources.md` shows, and run
   `load` again. Terms whose quote is not in the document are rejected. Never take a term from the register instead.
4. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Service period unclear: ask, then re-run load with `--period YYYY-MM`.
   - No close date: ask, then re-run load with `--close YYYY-MM-DD`.
   - No close procedure: offer the fallback tolerance (5,000 or 2 percent of the entitled amount, line by line) or
     their own, and pass it to analyse with `--tolerance-amount` and `--tolerance-pct`.
   - The chief financial officer's name, only if no file names one. Pass it to build with `--reviewer`.
   If load ends with exit code 2, the signed agreements or the invoice lines are missing: say what is needed and stop.

## Step 4: Compare with billing (task "Compares with billing")

1. Run `python3 working/bvr-skill/reconcile.py analyse --work working/bvr-run`.
2. If it ends with exit code 2, the invoice lines do not add up to the billing report total. Stop, show both
   totals, say what could explain the difference (a line missing from the export, a credit in another report, a
   wrong period) and wait for the user. Never force the totals to agree.
3. Tell the user in one or two lines what the comparison found, for example: "22 lines compared for October 2026, 7
   differ. US$77,240 is under-billed, US$2,050 over-billed and US$47,120 was billed with no agreement in force."
   `references/reconciliation-rules.md` explains how each line is worked out.

## Step 5: Flag each difference (task "Flags each difference")

1. Read `working/bvr-run/evidence.md` in full.
2. Start `working/bvr-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-corrections.md`. In this step write the `headline`, the `summary`, every finding and the
   question for every exception. In short:
   - Every number comes from evidence.md or analysis.json, never from mental arithmetic.
   - Every fact cites its source (S1, S2 and so on) and names the invoice, billing rule, document and clause.
   - Keep each status unless the evidence says otherwise, and then choose only from its allowed list. A claim in a
     log or a message is not support: "agreed in principle" is not a signed renewal, and "billed" in a log needs an
     invoice line.
   - Each exception question asks the person named for a decision or a document, with the date it is needed.
   - Never give the reason someone is away, never repeat a personal circumstance and never mention employee ids or
     cost rates.

## Step 6: Draft the corrections and save (task "Drafts corrections")

1. Complete narrative.json: the invoice line wording for each supplementary invoice and credit note, one draft
   message for each recipient (never sent), five to nine questions the chief financial officer is likely to ask, with
   suggested answers and sources, and the manager note.
2. Run `python3 working/bvr-skill/reconcile.py check --work working/bvr-run` and fix everything it lists.
3. Run:
   `python3 working/bvr-skill/reconcile.py build --work working/bvr-run --out working/bvr-out --preparer "<user name and short job title>" --reviewer "<chief financial officer, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, kept under 32 characters, else
   "Billing analyst"). The reviewer is the chief financial officer named in the files or the user's answer, else
   leave it empty.
4. Publish the three files in working/bvr-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/bvr-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the corrections to agree and approve
   before the close and who decides the exceptions, which file to open first (the workbook opens on its Summary
   sheet) and that the web page is the one to share with a manager. Offer one next step, such as putting the draft
   messages in the user's Outlook drafts folder (only when they work on their own data, and never sent) or re-running
   when the account leads answer.

## Output

- **Reconciliation workbook (Excel).** Opens on a Summary sheet: key figures, the story, a bridge from what was
  billed to what the signed agreements support, the lines for review with their status, the checks, how to read the
  workbook and links to every sheet. Then Reconciliation (every line, billed against entitled, with the clause,
  invoice and correction), Findings, Corrections (supplementary invoices, credit notes, holds, rule changes and
  register updates, with approvers), Exceptions for account leads, Terms register, Register and rules, Documents,
  Verification list, Checks, Questions and open items, Drafts (not sent) and Sources. Calculated cells keep their
  formulas.
- **Billing corrections for approval (Word).** Key figures, the result in brief, the bridge, the findings at a glance,
  the supplementary invoices with their wording, the credit and the hold, the questions for the account leads, the
  rule and register changes, the accountant's verification list, findings in detail, questions to expect, open
  items, drafts, how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the bridge, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  analyst can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never raise an invoice or a credit note, change a billing rule or the register, post a journal, send a
  message or change a source file.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Use only documents signed by both parties. Set aside drafts, redlines and copies with one signature, and say which.
- Never force a tie-out. Stop and report the difference.
- Never invent a fee, rate, date, clause, reason or source. Where a document is silent or reads two ways, say so and
  name who can confirm it. Never give a legal reading of a disputed clause.
- Keep each client's terms in that client's rows. Report time by role only: never show an employee id, a cost rate
  or a personal circumstance, and never say why someone is away.
- The corrections are drafts until the accountant has verified the terms, the account leads have agreed the wording
  and the chief financial officer has approved them. Say so.
- Numbers come from the scripts. Do not copy figures from last month's reconciliation.

## Example

**Request:** "Help me reconcile contracts to billing" with the sample files.

**Result** (check values for the sample, never copy them into a pack): 13 signed documents and 30 billing terms read
for 8 clients, with a draft Adventure Works renewal and a Tailspin Toys amendment signed by Contoso only set aside.
The 20 October invoice lines tie to the billing report total of US$1,094,200. Of 22 lines compared, 15 match.
US$77,240 is under-billed: a Relecloud invoice of US$36,000 posted after the billing run plus US$900 commission
(Northwind Traders), change order CO-WWI-02 for US$24,000 that the scope log wrongly marks as billed (Wide World
Importers), the Fabrikam retainer still billed at US$42,000 rather than US$48,000 for October and September
(US$12,000) and 31 approved additional hours (US$4,340). Northwind Traders is owed a credit of US$2,050 because the
commission rule is still at 3.0 percent. Adventure Works was billed US$47,120 after its agreement ended on
30 September 2026 and is on hold for a decision. Coho Winery's agreement ends on 31 December 2026 with notice due by
1 December. Wingtip Toys (escalator applied) and Alpine Ski House match. 17 corrections, 3 exceptions, 6 terms to
verify and 9 draft messages.
