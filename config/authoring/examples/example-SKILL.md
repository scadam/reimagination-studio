---
name: access-recertification-evidence-pack
description: >-
  Prepares the evidence pack for a periodic user access review: reconciles
  entitlement extracts with the HR population, the role model and the
  segregation-of-duties rules, flags leavers, movers, conflicts and ownerless
  accounts, and drafts manager attestation packs, the exception list and the
  audit evidence file. Use when the user asks to "prepare the quarterly access
  review evidence", "build the user access recertification pack for SAP",
  "find leavers with active access", "check segregation of duties for this
  extract", "draft manager attestation packs" or "prepare the audit evidence
  file for the access review". Do not use it to grant or remove access. An
  auditor's request list belongs to audit-evidence-request-pack.
metadata:
  version: "1.1.0"
  author: "Identity and access team"
  plugin: "Access Recertification"
  demo: "Quarterly access recertification"
---

# Access recertification evidence pack

This skill prepares the evidence for a periodic user access review of in-scope applications and drafts the packs that managers and control owners need in order to decide. It reconciles entitlements with the HR population and the role model, flags every exception with the evidence behind it, and never changes access or any record.

## When to use and when not to use

### When to use

- A periodic user access review or recertification of one or more applications, typically quarterly: for example an ERP role review, a treasury or payroll application review, or a SOX IT general control user access review.
- Finding, across a whole extract, the leavers and movers who still hold access, segregation-of-duties conflicts under a defined rule set, privileged roles without an approved request, dormant accounts, and generic or system accounts without an owner.
- Drafting the manager attestation packs, the exception list, the remediation request text for control owners and the audit evidence file for the review.
- Applications outside the scope of Microsoft Entra ID Governance access reviews. Where Entra access reviews already cover an application, their results are an input to this skill, not work to repeat.

### When not to use

- Granting, removing or changing access, or raising, approving or submitting a request: the skill never does this. The control owner acts in the source system.
- An auditor's request list (a prepared-by-client list or IT general controls requests): use audit-evidence-request-pack instead. That skill may reuse this pack as evidence.
- Audit conclusions or opinions on whether a control operated effectively.
- Applications that are already reviewed end to end in Microsoft Entra ID Governance access reviews, when no other application is in scope: use the Entra access review itself.

## Before you start

Collect the inputs below. Search the user's SharePoint and OneDrive first, ask only for what is missing and cannot be found, and never block on an optional input: proceed with the default and record the limitation in the run record.

| Input | Default when not supplied | Required |
|---|---|---|
| In-scope applications | The applications named in the entitlement extracts | Yes (confirm) |
| Entitlement extracts (for example an SAP role export, application user lists, Entra ID group membership, Entra access review results) | None; ask for them | Yes |
| HR population extract (for example a Workday report of every worker in scope, with status, manager and job) | None; ask for it. For a manager-seat review, an extract of the reviewing manager's team is enough | Yes |
| HR leavers extract | Not used; leavers are then found by absence from the HR population only, and the limitation is recorded | No |
| Role model and segregation-of-duties rules | Not used; the conflict and mover checks are marked "not assessed" (rules are never invented) | No, strongly recommended |
| Review period | The last full calendar quarter before today | Default |
| Reviewers | Managers from the HR population extract; application owners from the application register (for example a ServiceNow CMDB export) | Default |
| Dormancy threshold | 90 days without a login before the extract date | Default |
| Request and approval history | A request or change export (for example from ServiceNow) where it records access grants; otherwise the privileged-request check is "not assessed" | No |
| Extract dates | Read from the report-parameters sheet, an extraction-date column or the file name; ask only if none is found | Yes (confirm) |

## Sources: system extracts and files

This skill has no connectors and never reads or writes a live system. It works from static extracts exported from the systems of record (Excel or CSV files, for example from Workday, SAP, ServiceNow and Microsoft Entra ID) and from documents in SharePoint or OneDrive or attached to the task.

- **Find the extracts** with SearchM365, by system, report name or period (for example "HR population extract" or "role entitlements Q3 2026"), and read each one with ReadFileContent; read files attached to the task directly. Use Outlook and Teams (ListMessages, GetMessage, ListChatMessages) only to locate a file the user refers to; do not collect personal data from messages.
- **Expected extracts and key columns** (file names are examples; [references/extracts.md](references/extracts.md) gives every column):

| Extract | Example file | Key columns |
|---|---|---|
| HR population | `Workday - HR population extract <date>.xlsx` | Employee ID, name, email, worker type, status, scheduled termination, job title, job family, department, manager, position start date, previous job |
| Leavers | `Workday - Leavers extract <date>.xlsx` | Employee ID, name, email, worker type, job, leaving date, manager at leaving |
| Entitlements | `SAP - Role entitlements <period>.csv` | system, extract_date, user_id, employee_id, user_type, account_status, role, valid_from, last_login |
| Role model and rules | `SAP - Role model and segregation-of-duties rules.xlsx` | Role, expected job family, privileged; rule ID, role A, role B, severity, mitigating control |
| Application register | `ServiceNow - Application register <date>.xlsx` | Application, owner, support group, how access is governed |
| Entra ID access review results (optional) | `Entra ID - Access review results <period>.csv` | Resource, reviewer, principal, decision, reviewed on, applied on |

- **Headings differ between organisations.** Map columns by meaning (for example "Worker ID" to employee ID), record the mapping in the run record, and ask only when a required column cannot be identified. The organisation's access review procedure (Word or PDF), where found, sets thresholds and response times.

### How the extracts are read

- **Extraction dates and control totals.** Take each extract's extraction date, and its as-at date where different, from the report-parameters sheet, an extraction-date column or the file name, and its row count for the completeness check. Record every source in the run record as a file with its location and extraction date; an undated extract is recorded as undated and checked under AR-10.
- **A missing extract is asked for, never fabricated.** If a required extract cannot be found, name it and ask the user for it. If an optional one is absent, mark the dependent checks "not assessed". Never fabricate a record, an owner or a date to fill a gap.
- **Population basis.** A population-level review uses the HR population extract (every worker in scope). A manager-seat review uses an extract of one manager's team; record the basis in the plan and the run record.
- **Sensitive columns.** If an extract carries pay, grade, performance, absence or health data, ignore those columns and never copy them into any output.
- **Labels.** Where an extract is marked synthetic or simulated, carry that label into every output that uses it.
- **Microsoft Entra ID Governance.** If Entra access reviews already cover some applications, take their results (decision, reviewer, date, applied result) as input, check that denied access has been removed in the extract where one is supplied, and concentrate the full workflow on applications outside their scope.

## Workflow

1. **Confirm scope, period and sources, and show the plan.** Present the plan, with counts, before processing, and wait for the user to confirm or adjust it. Before presenting it, read [references/templates.md](references/templates.md): the plan takes the form set out in its section "Plan shown before processing".
2. **Load the extracts.** Read the HR population extract (each person's status, job, department and manager), the entitlement extracts, the leavers extract, the role model and rules, and the application register. Record each source's location, extraction date and row count, and ask for any required extract that is missing.
3. **Normalise and match identities.** Normalise employee ID, user ID and email (trim, lower-case, remove known domain aliases), then match each entitlement row to a person by employee ID, then email, then user ID through a mapping table where one exists. Never match on name alone: a name-only similarity becomes a "query". Accounts that match no person become orphan accounts and are classified in step 4.
4. **Apply the rules** in [references/rules.md](references/rules.md): leaver with active access, segregation-of-duties conflict, mover or access inconsistent with the current job, privileged role without an approved request, dormant account, generic or system account without an owner, and the evidence-quality checks. Record the rule, the evidence and the source row for every flag.
5. **Read application owners** from the application register extract (rule AR-07). Where a request or change export records access grants, use it for the privileged-request check; otherwise record that check as "not assessed".
6. **Draft manager attestation packs.** For each manager, list their people's access with a suggested action (retain, remove or query) and the reason. The decision column stays blank: the manager decides.
7. **Build the exception list** with severity, evidence (source, row, extraction date), suggested action and the person it is routed to, sorted by severity.
8. **Draft remediation requests as text** for the control owner to raise in ServiceNow. They are never submitted by the skill.
9. **Assemble the audit evidence file:** population completeness (extract totals against records processed), sources and extraction dates, method, exceptions, limitations and pending decisions.
10. **Write the run record** and show the user a summary (counts by flag and severity, packs drafted, items routed, checks not assessed) for review before any file is shared.

## Checks and flags

The rule, severity and handling of every flag are in section 6, "Checks and flags (summary)", of [references/rules.md](references/rules.md), which also defines each rule in full; read it before applying the rules in step 4 and apply every check in it. A leaver with active access is Critical and is listed first in the exceptions. Where a required source is absent, the dependent checks are marked "not assessed" and nothing is inferred. Where two sources disagree, both values are shown with their sources, the skill does not choose between them, and the item is routed to the review coordinator. Where an extract was taken before the end of the review period or more than 30 days before the run, or is undated, the pack is still prepared, the limitation is recorded and the owner of the extract is asked for a current one.

## Outputs

Build every file at run time from the structures in [references/templates.md](references/templates.md). Replace characters that are not allowed in file or sheet names (`/ \ : * ? " < > |`, and `[ ]` in sheet names) with a hyphen, and keep sheet names to 31 characters and unique.

1. **`<application or scope> - Access review <period>.xlsx`**, with sheets in this order: Population; Entitlements; Exceptions; Attestation packs (an index by manager) followed by one attestation sheet per manager; Remediation drafts; Completeness check; Run record. Each sheet is a formatted table with a frozen header row and filters.
2. **`<scope> - Audit evidence file <period>.docx`**, with sections for document control, purpose and scope, sources and extraction dates, population completeness, method, exceptions summary, attestation status, remediation drafts, limitations, pending decisions and a blank sign-off block.
3. **One attestation sheet per manager** inside the workbook, with the manager's people, their access, the suggested action and reason, and blank decision, comment and sign-off cells.

Write in British English unless the source documents are in another language, in which case use the language of the source.

## Human review and guardrails

The accountable reviewers are the managers, who attest their people's access, and the control owner (application owner), who decides on each exception and raises any removal in ServiceNow. The review coordinator confirms completeness and signs off the audit evidence file.

### Guardrails

- Never revoke, remove, grant or change access, and never raise, approve, submit or update a request, ticket or record in any system. The skill reads extracts only; the control owner acts in the source system.
- Never send attestation packs, remediation drafts or messages; the review coordinator distributes them after review.
- Always present suggested actions as suggestions. The manager's decision column stays blank for the manager.
- Never read or include pay, grade, performance, absence, health or other sensitive HR attributes; use only identity, status, dates, manager, job and department.
- Apply personal-data minimisation: include only the people and fields that the review needs, and do not copy HR data into chat or messages.
- Never fabricate a record, date, owner or rule. If data is missing, mark it "not available" and flag it.
- Keep the outputs confidential: save them where the user chooses, with access no wider than that of the source extracts, and mark them "Confidential".
- The pack supports, and does not replace, the organisation's access review procedure, including validated procedures for regulated systems. Do not alter the procedure.
- Do not give legal, employment or audit advice; no conclusions on control effectiveness.
- Show the summary of counts and flags to the user for review before any file is shared.

## Run record

Write the run record as the "Run record" sheet of the workbook, using the layout in [references/templates.md](references/templates.md):

- Run date and time; requester; skill and version (access-recertification-evidence-pack 1.1.0).
- Scope (applications, period, population basis) and item counts: accounts processed, attestation lines drafted, exceptions flagged, items routed.
- Sources consulted: every source is a file; record its name, location and extraction date (or "undated").
- Flags raised, by class and severity, and checks not assessed.
- Items routed to named people, and to whom.
- Reviewer (blank for the user) and reviewer decisions (blank).
- Minutes: reviewer minutes (blank), recorded as time only.
- Credits consumed: blank, "to be entered from the organisation's usage reporting". Never estimate credits inside a run.
- Credits per item: credits consumed ÷ accounts processed, beside the planning range. Leave the inputs blank and the formula live in Excel.
- Outcome fields: attestations returned by the due date, and exceptions remediated before the audit cut-off.

## Measures for a proof of concept

The baseline and outcome measures for a proof of concept are in the "Measures for a proof of concept" section of [references/templates.md](references/templates.md); read it when a proof of concept is planned or its results are compared with the baseline. Compare the same scope over at least two review cycles before drawing a conclusion.

## What this skill does not do or claim

- It does not revoke, remove or grant access, and it does not claim automatic revocation.
- It does not draw audit conclusions or give an opinion on control effectiveness.
- It does not replace the organisation's procedure, validated procedures for regulated systems, or Microsoft Entra ID Governance access reviews.
- It does not claim completeness beyond the extracts and population supplied; the completeness check shows the basis.
- It does not claim time savings or fewer findings before they are measured.

## References

- [references/templates.md](references/templates.md): the plan shown before processing, workbook sheets and columns, attestation sheet layout, remediation draft text, audit evidence file structure, the run record with the live credits-per-item formula, and the measures for a proof of concept.
- [references/rules.md](references/rules.md): identity matching, rule definitions, evidence basis, suggested actions and severities, and the summary table of checks and flags.
- [references/extracts.md](references/extracts.md): the expected system extracts, their columns, and how dates and control totals are read from them.
- [references/variants.md](references/variants.md): SOX IT general control user access reviews, regulated systems in life sciences, and utilities and energy.
