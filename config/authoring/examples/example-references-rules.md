# Rules: definitions, evidence and severities

These rules are applied in workflow step 4. The organisation's own rule set and procedure are authoritative: where they define a rule more strictly, apply theirs and record it in the method section of the audit evidence file. Never invent a segregation-of-duties rule, a role model entry or a threshold that the organisation has not supplied, other than the stated defaults below.

## 1. Identity normalisation and matching

1. Normalise identifiers: trim spaces, convert emails and user IDs to lower case, remove known domain aliases, and strip leading zeros from employee IDs only where the organisation's format allows it.
2. Match each entitlement row to a person in this order: employee ID; work email; user ID through a mapping table (for example an identity-provider export). Record the method used.
3. Never match on name alone. A name-only similarity is recorded as "Name only (query)" and flagged "Unmatched or ambiguous identity".
4. Where one person holds several accounts in the same application, list each account; do not merge them.
5. Accounts that match no person are orphan accounts. Classify each one as generic or system (rule AR-06) or as a person-like account (rule AR-01, basis "not in the HR population").

## 2. Severity scale

| Severity | Meaning |
|---|---|
| Critical | Access that should not exist and could be used now; listed first for the control owner |
| High | A likely control exception that needs a decision in this review cycle |
| Medium | A hygiene or ownership issue that needs a decision in this review cycle |
| Low | Recorded for completeness; no decision needed |

The organisation's procedure sets the response times for each severity. The pack sorts by severity and does not set deadlines of its own.

## 3. Rules

### AR-01 Leaver with active access (Critical)

- **Definition:** an account holding at least one active role whose holder (a) is in the leavers extract with a leaving date before the extract date, or (b) is not in the HR population in scope.
- **Evidence:** the entitlement row, the leavers extract row (leaving date) or the absence from the population, and the extraction dates.
- **Aggravating fact:** a last login after the leaving date. Record it in the reason and route it to the control owner, who decides whether a security review is needed.
- **Manager-seat reviews:** when the population is one manager's team, basis (b) only shows that the person is outside the team. Where a wider HR population extract or the leavers extract shows the person, confirm their status; if they are an active worker elsewhere, re-classify the row as "Outside review scope" (Medium) and route it to the review coordinator. Basis (a) is sufficient on its own.
- **Not flagged:** a leaving date after the extract date (a future leaver, or a scheduled termination in the HR population extract); record it for information.
- **Suggested action:** Remove. **Routed to:** control owner and last known manager.

### AR-02 Segregation-of-duties conflict (High)

- **Definition:** one person holds two or more roles that a rule in the organisation's rule set defines as conflicting, within one application or across applications (match people across applications through the person key).
- **Rule set format expected:** rule ID, role A, role B, description, and optionally a severity override and a mitigating-control reference.
- **Evidence:** the rule row and each entitlement row.
- **Mitigation:** if the rule set records a mitigating control for the person or role pair, keep the flag, state the mitigating control and suggest "Retain (mitigated)" for the reviewer to confirm.
- **Suggested action:** Query. **Routed to:** manager and control owner.

### AR-03 Mover with previous-role access (High)

- **Definition:** a role that the role model does not permit for the person's current job, department or job family, or a role granted before a transfer date that belongs to the previous role.
- **Evidence:** the current job, and the previous job and position start date where the HR population extract gives them, the role model entry, and the entitlement row (with the grant date where available).
- **Suggested action:** Query, or Remove where the role model clearly excludes the role. **Routed to:** manager.

### AR-04 Privileged role without an approved request (High)

- **Definition:** a role marked privileged in the role model with no approved request or change record in the available history.
- **Data needed:** request or change history (for example a ServiceNow request or change export). Without history, record "not assessed"; never assume that a request is missing.
- **Suggested action:** Query. **Routed to:** control owner.

### AR-05 Dormant account (Medium)

- **Definition:** no login for 90 days or more before the extract date (or the organisation's threshold), where last-login data exists.
- **Never logged in:** an account created more than 90 days before the extract date with no recorded login is reported as dormant with the reason "never logged in".
- **Suggested action:** Remove or Query. **Routed to:** manager.

### AR-06 Generic or system account without an owner (Medium)

- **Definition:** a generic, shared, batch, service or system account (identified by the account type column, the naming convention or the role model) with no named owner.
- **Suggested action:** Query (assign an owner or retire the account). **Routed to:** application owner.

### AR-07 Application without an owner in the CMDB (Medium)

- **Definition:** an in-scope application with no owner, or more than one conflicting owner, in the application register extract (for example a ServiceNow CMDB export) or in the owner file supplied.
- **Effect:** attestation for that application cannot be completed until an owner is named.
- **Routed to:** review coordinator.

## 4. Evidence-quality checks

| ID | Check | Severity | Handling |
|---|---|---|---|
| AR-08 | Population incomplete: extract totals do not reconcile with the rows processed | High | Show the difference and the reason in the completeness check; state the limitation |
| AR-09 | Contradiction between sources (for example a worker shown as active in the HR population extract on a date after the leaving date in the leavers extract; an Entra "deny" decision whose access remains in the same application) | High | Show both values and sources; do not choose; route to the review coordinator |
| AR-10 | Stale or out-of-period extract: taken before the end of the review period, more than 30 days before the run, or undated | High | Prepare the pack; record the limitation; ask the extract owner for a current extract |
| AR-11 | Unmatched or ambiguous identity (name only, or several candidates) | Medium | Suggested action Query; never merge automatically |
| AR-12 | Missing mandatory input (for example no rule set) | High | Mark the dependent checks "not assessed" |

## 5. Suggested action logic

| Suggested action | When |
|---|---|
| Retain | The access is consistent with the current job and the role model, the account is in use, and no flag applies |
| Remove | AR-01; AR-05 without a documented reason for retention; AR-03 where the role model clearly excludes the role |
| Query | AR-02, AR-04, AR-06, AR-09 and AR-11, and any case where the evidence is incomplete |

Suggested actions are recommendations to the accountable reviewer. The decision belongs to the manager or the control owner, and any change is made by them in the source system.

## 6. Checks and flags (summary)

This table summarises every flag, in the order of the rules AR-01 to AR-12: the rule that raises it, its severity and what happens. Sections 3 and 4 give each rule in full.

| Flag | Rule | Severity | What happens |
|---|---|---|---|
| Leaver with active access | The account holder is not in the HR population, or is in the leavers extract with a leaving date before the extract date, and still holds an active role | Critical | Suggested action "remove"; listed first in the exceptions; remediation text drafted; routed to the control owner and the last known manager. A login after the leaving date is recorded as an aggravating fact. In a manager-seat review, a person confirmed as an active worker elsewhere is re-classified as outside the review scope (Medium) |
| Segregation-of-duties conflict | One person holds a combination of roles that the rule set defines as conflicting, within one application or across applications | High | Suggested action "query" with the rule identifier; the manager and the control owner decide which role to keep or whether a documented mitigating control applies |
| Mover with previous-role access | Access granted for a previous role, or inconsistent with the current job or department under the role model | High | Suggested action "query" or "remove", with the current job and the role model entry cited |
| Privileged role without an approved request | A role marked privileged in the role model has no approved request in the available history | High | Suggested action "query"; assessed only where request history is available, otherwise recorded as "not assessed" |
| Dormant account | No login for 90 days or more before the extract date, where last-login data exists | Medium | Suggested action "remove" or "query"; accounts that have never logged in are reported separately |
| Generic or system account without an owner | A generic, shared, batch or system account with no named owner | Medium | Routed to the application owner to assign an owner or retire the account |
| Application without an owner | An in-scope application with no owner, or an ambiguous owner, in the application register | Medium | Routed to the review coordinator; the attestation for that application cannot be completed until an owner is named |
| Population incomplete | Extract totals do not reconcile with the records processed, or rows were excluded | High | Shown in the completeness check with the difference and the reason; the audit evidence file states the limitation |
| Contradiction between sources | Two sources disagree (for example a worker shown as active in the HR population extract after the leaving date in the leavers extract, or an Entra "deny" decision whose access is still present in the same application) | High | Both values shown with their sources; the skill does not choose between them; routed to the review coordinator |
| Stale or out-of-period extract | An extract taken before the end of the review period, more than 30 days before the run, or undated | High | The pack is still prepared; the limitation is recorded and the owner of the extract is asked for a current one |
| Unmatched or ambiguous identity | An account matched only by name, or to more than one person | Medium | Suggested action "query"; never merged automatically |
| Missing mandatory input | A required source (for example the rule set) is absent | High | The dependent checks are marked "not assessed"; nothing is inferred |
