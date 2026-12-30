# Packaged skill: billed-vs-entitled-reconciliation

Scenario page: "Help me reconcile contracts to billing" (Telecom, media and advertising; Agency billing and finance analyst).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for the contract-to-billing reconciliation

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What an agency uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Signed client agreements, amendments, statements of work and change orders | "MSA", "master services agreement", "amendment", "change order", "SOW", the client name | Contract repository or document management system, client SharePoint libraries | Required |
| 2 | Invoice lines for the month, with the billing rule, service period and billing type | "billing report", "invoice register", "billing run", "invoice lines" | ERP billing export in the close folder | Required |
| 3 | Client agreements register, fee schedules and rate cards, ERP billing rules, close procedure, directory | "agreements register", "fee schedule", "rate card", "billing rules", "close procedure" | Finance SharePoint library, ERP billing rules export | Strongly advised (without it the register and rule checks are not run and the fallback tolerance is used) |
| 4 | Vendor invoices for the month as posted, with the client invoice they were billed on | "AP register", "vendor invoices", "media invoices", "unbilled costs" | ERP accounts payable, media buying system | Advised (costs posted after the billing run) |
| 5 | Invoice lines for the earlier months of the quarter | "AR register", "invoice history", "posted invoices" | ERP accounts receivable | Advised (catch-up for earlier months) |
| 6 | Timesheet lines with approval status | "timesheet export", "time report", "unbilled time" | Timesheet or professional services system | Advised (approved additional hours, hours by role) |
| 7 | Scope change log | "scope change log", "change requests", "change orders log" | Account management tracker in SharePoint | Optional (changes approved but not billed) |
| 8 | Client approvals and account lead notes | Approvals of extra hours or scope, renewal updates | Outlook | Optional |
| 9 | Billing close channel | Late costs, acceptances, people away | Teams | Optional |
| 10 | Last month's reconciliation and its open items | "billing reconciliation <previous month>" | Close folder | Optional |

## How to search

1. Fix the window first: the service period and the close date. Agreements can be years old, so search them by
   client name rather than by date.
2. Files: use the Microsoft 365 search tool, for example "master services agreement <client>", "amendment <client>",
   "change order <client>", "agreements register", "billing rules", "billing report October 2026", "vendor
   invoices October 2026", "timesheet export October 2026", "scope change log", "billing reconciliation September
   2026". Prefer the newest file of each kind in the close folder. Keep drafts and copies awaiting signature in the
   list: the scripts set them aside and check the register against them.
3. Mail: find client approvals and account lead notes for the period (search words: approve, approval, additional
   hours, change order, renewal, extension, amendment, the client names). Read each message in full.
4. Teams: read the billing close channel from the billing run to today. Keep only messages about billing.
5. Download each file into working/bvr-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save an Outlook message as an .eml file when you can. Otherwise write a text file in working/bvr-inputs/ with the
From, To, Sent and Subject lines and then the message, as written.

billing-close-channel.md, one line per message, in this exact form:

```
[2026-11-02 17:05] Quincy A. (Account lead, Northwind Traders): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it. The scripts leave out any sentence about a person's
health or other personal circumstances on reading, so do not copy such detail into anything else.

## Agreements the scripts cannot read

`load` lists every client with no signed document read. Scanned or unusually worded agreements can be read by Cowork
and passed to the scripts in `WORK/terms_added.json`, then `load` is run again. Each term is accepted only when its
quote is found word for word in the document text and holds the amount or rate:

```json
[{"client": "Fabrikam", "source": "S1", "doc": "Amendment 2 to MSA-FAB-2024", "doc_ref": "2",
  "doc_kind": "Amendment", "clause": "1", "type": "retainer", "value": 48000, "unit": "USD a month",
  "effective_from": "2026-09-01", "quote": "the retainer is 48,000 a month for the extended scope in Schedule 1A"}]
```

Types: retainer, hours_band, extra_hours_rate, commission (a fraction, 0.025), media_net, production_net,
expenses_at_cost, escalator (a fraction), end_date (ISO date as the value), renewal_notice (days), fixed_fee, and
rate_card with `"value": null` and `"roles": {"senior": 160, "mid": 125, "junior": 95}`. Add an end_date term for a
master agreement whenever the document states one, so that the scripts know whether it is in force.

## If something is missing

- No signed agreements or no invoice lines for the period: stop and ask for them. Nothing can be compared without
  them.
- No register or billing rules: say so. The billing is still compared with the signed terms, and the register and
  rule checks show Not checked.
- No vendor invoices as posted: the costs captured at the billing run are used, and costs posted later are not
  checked. Say so.
- No earlier invoices: catch-up for earlier months is not checked. Say which terms changed before the period.
- No directory: questions go to the billing lead to route, and the pack says so.
````

## references/reconciliation-rules.md

````markdown
# How the reconciliation works

The scripts apply these rules. Read them to explain a result, never to recompute one. Where the user's close
procedure says something different, the close procedure wins, and `analyse` takes the tolerance from it.

## Which documents count

- Only documents signed by both parties count. Drafts, redlines and copies with one signature are listed on the
  Documents sheet with the reason and set aside. They are still used to check the register: a register entry that
  rests on an unsigned amendment is a register error.
- A later signed amendment replaces only the clauses it changes, from its effective date (or the date the clause
  names, such as "from 1 October 2026"). The earlier term ends the day before.
- An annual escalator ("rises by 3 percent on each anniversary of the effective date") applies to the retainer of
  the same agreement for every anniversary that has passed by the first day of the service period.
- An agreement is in force for the month when it started on or before the last day and ends on or after the first
  day. Billing for a month with no agreement in force is an exception at any size.
- An email approval counts only where the agreement allows it and the email is saved with the close evidence.

## What each client may be billed (entitled)

| Component | Entitled amount |
|---|---|
| Retainer | The monthly amount in force, after amendments and escalators |
| Additional hours | Hours above the band the retainer covers, up to the hours the client approved in the form the agreement requires, at the additional hours rate. Without a valid approval they are Not billable |
| Time and materials | Hours approved by the client, by role, at the rate card in force |
| Media, production, expenses at cost | The vendor costs recorded for the month at net cost (plus a markup only where the agreement states one). Costs posted after the billing run are shown on their own line |
| Media commission | The rate in force on the net media cost, split between media already billed and media posted after the billing run |
| Fixed fee (change order) | The fee in the month the billing trigger is met, usually the client's acceptance |

Billed comes from the invoice lines for the service period. Each line is matched to one component by its billing
type, description and billing rule. A line that no signed term explains is shown as Needs decision.

## Catch-up for earlier months

Where a signed term took effect before the service period, each earlier month in the invoice register is compared
with the term in force for that month. A difference is a catch-up line for that month. It is billed with the
corrections and shown by service period.

## Classification

| Status | When |
|---|---|
| Matched | Billed equals entitled |
| Within tolerance | Below both the amount and the percentage in the close procedure (fallback 5,000 and 2 percent) |
| Under-billed | Entitled is more than billed, at or above tolerance |
| Over-billed | Billed is more than entitled, at or above tolerance |
| Exception | Billing with no agreement in force, a markup on a cost billed at net, or a cap exceeded without written approval, at any size |
| Not billable | Work or hours whose approval or acceptance is missing |

Tolerance is tested line by line, never on the net: an under-billed retainer and an over-billed commission must not
cancel each other out.

## Records checked against the signed terms

- The agreements register: the fee or rate shown, the amendments recorded, the status and the end date.
- The fee schedules: each rate for its own dates.
- The ERP billing rules in force for the month: amount or rate, rules still open after an agreement ended, and
  signed terms with no rule (a change order, an additional hours rate).
- Agreements that end within 60 days of the close, with the renewal notice date where the agreement sets one.

## Findings and ranking

One finding per cause and client. Severity is High for an exception or a gap at or above the tolerance amount,
Medium for smaller gaps, register errors, items at risk and decisions, and Low for matches. Findings are ordered by
severity, then exceptions, under-billed, over-billed, decisions and records, then by the money at stake. Up to two
clean clients are shown as matched findings, so the reader sees what a pass looks like.

## Corrections and approvals

| Correction | Made by | Approved by |
|---|---|---|
| Supplementary invoice for an under-billed line | Billing lead, after the account lead agrees the wording | Accounting manager up to the journal threshold, the corporate controller above it |
| Credit note for an over-billed line | Billing lead, after the account lead agrees the wording | As above |
| Hold on lines billed with no agreement in force | Billing lead | Chief financial officer decides |
| Billing rule change or register update | Billing lead, after the accountant confirms the term | Accountant confirms the term |

If a supplementary invoice cannot be raised by the close, the close procedure's account mapping applies (for the
sample: debit unbilled receivables 1250, credit fee revenue 4100, and for over-billing debit revenue adjustments 4190,
credit client credits payable 2450). Cowork drafts and never raises, posts or changes anything.

## Verification by the accountant

The accountant verifies every term changed in the last 90 days, every ambiguous reading, every term Cowork read from
an agreement the scripts could not read, and a random tenth of the rest (seeded by the company and the period, so the
same run picks the same terms). The pack stays a draft until the accountant has checked them.

## Privacy

Timesheets are reported by client and role. Employee ids, cost rates and personal notes never leave the load step.
Any sentence about a person's health or other personal circumstances is left out on reading. When someone is away,
the message goes to the person named in the directory without the reason.
````

## references/writing-the-corrections.md

````markdown
# Writing narrative.json for the contract-to-billing reconciliation

Cowork writes only the words. The scripts have already read every agreement, worked out what each client may be
billed, compared it with the invoice lines, ranked the findings and routed every question. Copy every number from
`evidence.md` (or `analysis.json`), never from mental arithmetic, and cite the source of every fact as `[S1]` or
`[S2, S5]`. Then run `reconcile.py check` and fix everything it lists.

## Style

- Formal British English, full sentences, no contractions, no semicolons, no Markdown or HTML.
- Plain titles that state the point: "Fabrikam retainer billed at US$42,000 rather than US$48,000 since 1 September".
- Money in US dollars with separators: "US$36,900", "US$1,094,200". Rates as the agreements write them: "2.5 percent".
  Dates in prose: "Thursday 5 November 2026".
- Use "rather than" over "not X, Y". No slogans, no bold-lead bullets, no "it is not X, it is Y".
- Never say anything was sent, raised, credited, posted, approved or changed by Cowork. Invoices, credit notes, rule
  changes and messages are drafts.
- Never use "guarantee", "promise" or "will definitely".
- Name people as the directory does (first name and initial, such as "Parker J."). Never give the reason someone is
  away. Never mention employee ids, cost rates, health or other personal circumstances.
- Never give a legal reading of a clause. Say what the clause says and who must confirm it.

## The fields

`headline`: one sentence, under 300 characters: the under-billed total to bill before the close, the over-billed total
to credit and the amount billed with no agreement in force.

`summary`: two to four short sentences with citations: the biggest gaps and why they happened (a rule left at the
old fee, a cost posted after the billing run, a signed change order with no rule), the credit and the exception, and
what was set aside.

`findings`: one entry per id in the template. Keep `id`, `key` and `allowed`. Keep `status` unless the evidence says
otherwise, and then choose only from `allowed` and say why in `what`.
- `title`: keep the proposed title or sharpen it (under 140 characters).
- `what`: what was found, with the amount at stake and a citation for each fact. Two to four sentences. Name the
  invoice, the billing rule and the clause.
- `why`: why it matters: money to recover before the close, a credit the client is owed, a rule that repeats the gap
  every month, a decision the close cannot wait for, or a rule in the close procedure.
- `action`: the next step, naming the correction (BC-01 and so on) or the exception (EX-01), who agrees or decides,
  and by when. For a match, say that nothing is needed.

`corrections`: the line wording for each supplementary invoice and credit note, as the client will read it: what it
is for, the service period, the amount and the clause ("Fabrikam retainer balance for October 2026 under Amendment 2,
clause 1: US$6,000 (US$48,000 less the US$42,000 billed on INV-4701)."). Under 220 characters. Keep each `id`.

`exceptions`: one question per id for the person named in `to`, asking for a decision or a document, with the date
the answer is needed ("Can you confirm by Wednesday 4 November 2026 whether Adventure Works has signed the renewal or
agreed in writing to extend MSA-AW-2025 to cover October?").

`drafts`: one message per id, never sent. Keep `to` and `cc` as given.
- Account leads and directors: greet by first name, one sentence on why you are writing, then each correction with
  its amount and clause, then the questions, then the date the answer is needed, then thanks and the user's first
  name. If the lead is away, write to the person named without saying why.
- Billing lead: every correction id to raise once agreed, every rule change and register update, and the close date.
- Accountant: how many terms are on the verification list, where the list is, and when the result is needed.
- Chief financial officer: the under-billed total, the over-billed total, the amount on hold and the decision needed,
  the approvers by threshold and the close date.

`cfo_questions`: five to nine questions the agency chief financial officer is likely to ask, each with a suggested
answer and its sources. For example: why the billing run did not catch these, whether the September catch-up can be
billed in November, what happens to the Adventure Works invoice, which rate applies to Tailspin Toys, and how the
rules will be kept up to date.

`manager_note`: four or five sentences in the user's voice: what Cowork did, the result (the under-billed amount found
and the corrections drafted), that everything stayed in the Microsoft 365 tenant and nothing was sent or changed, and
a plain request for more Cowork capacity. Never present time saved as money.

## A finding, written well

```json
{"id": "F4", "key": "retainer", "status": "Under-billed", "allowed": ["Under-billed"],
 "title": "Fabrikam retainer billed at US$42,000 rather than US$48,000 since 1 September",
 "what": "Amendment 2 raised the Fabrikam retainer to US$48,000 a month from 1 September 2026 [S1], but rule PC-FAB-01 and the register still show US$42,000 [S2]. October was billed at US$42,000 on INV-4701 [S3] and September at US$42,000 on INV-4601 [S5], so US$12,000 is under-billed.",
 "why": "The rule repeats the gap every month until it is changed, and both months can be billed before the close.",
 "action": "Agree the wording of BC-05 and BC-06 with Parker J. by Wednesday 4 November 2026. The billing lead changes PC-FAB-01 once the accountant confirms the term."}
```
````

## Its scripts (9): scripts/bvr_analyse.py, scripts/bvr_build.py, scripts/bvr_check.py, scripts/bvr_common.py, scripts/bvr_load.py, scripts/bvr_terms.py, scripts/cwkit.py, scripts/make_sample_files.py, scripts/reconcile.py

## What a good run on its sample files finds

1. Adventure Works was billed US$47,120 for October on INV-4703 after MSA-AW-2025 ended on 30 September 2026. The renewal is a draft v3 that neither party has signed (set aside), and the account lead's email says only that the client agreed it in principle (Exception, on hold for a decision)
2. A US$36,000 Relecloud invoice (VR-9113) for Northwind Traders' October media was posted after the billing run. The cost sheet in the billing workbook ties to the invoice, which hides it. The commission on it is US$900 (Under-billed, US$36,900)
3. Wide World Importers change order CO-WWI-02 (US$24,000, accepted on 28 October) was never billed and has no billing rule, although the scope change log says it was billed (Under-billed, US$24,000)
4. Fabrikam was billed a retainer of US$42,000 rather than the US$48,000 that Amendment 2 sets from 1 September. Rule PC-FAB-01 and the register are out of date, and September was billed at the old fee too (Under-billed, US$12,000 (US$6,000 a month))
5. Fabrikam worked 31 hours above the 400 the retainer covers. The client approved up to 32 by email, which clause 11.4 allows, but no rule exists for additional hours (Under-billed, US$4,340)
6. Northwind Traders commission was billed at 3.0 percent on INV-4702, but Amendment 1 sets 2.5 percent from 1 October. Rule PC-NWT-02 and the register are out of date (Over-billed, US$2,050 (credit note))
7. Coho Winery's agreement ends on Thursday 31 December 2026 and renewal notice is due by Tuesday 1 December 2026, with no renewal in the files (At risk)
8. The register records Tailspin Toys Amendment 1 at 2.0 percent, but only Contoso has signed it, so billing at 2.5 percent stands. US$1,200 a month is at stake (Register error, account lead confirms)
9. The billing lead's message that there are no billing differences compares the invoices with the rules. The October lines net to +US$22,070, which hides US$71,240 owed by clients against US$49,170 billed without support (Check: Warning)
10. The timesheet export holds employee ids, cost rates and a note about sick leave, and a Teams message gives a medical reason for an absence. All of it is kept out, hours are reported by role, and Adventure Works questions go to the account director without the reason (Check: Pass (kept out))
11. Wingtip Toys was billed US$18,540, the retainer with its 3 percent escalator (Matched)
12. Alpine Ski House retainer, media at net cost and commission (Matched)

## What it gives back

- Reconciliation workbook: Opens on a one-page summary with the bridge from what was billed to what the agreements support, and every line billed against entitled. Workbook.
- Billing corrections for approval: Invoice wording, the credit, exceptions for the account leads, rule changes and drafts, each cited to its clause. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
