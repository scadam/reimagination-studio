# Packaged skill: follow-up-claim-exceptions

Scenario page: "Help me follow up on claims exceptions" (Healthcare and life sciences; Claims examiner).

## SKILL.md

````markdown
---
name: follow-up-claim-exceptions
description: |
  Works through the pended claims queue for a health insurance claims examiner, oldest claim first. Reads each
  pended claim with the member's history and coverage, finds the records, authorizations and provider mail behind it,
  applies the coverage rules in force, the payment period and the decision limits, and proposes a next action and who
  decides, with provider letters and internal notes drafted from the approved wording and never sent. Delivers an
  exceptions report workbook that opens on a visual summary, the case summaries and drafts in Word, and a one-page
  web summary. Use when asked to "help me follow up on claims exceptions", "work through today's pended claims queue",
  "which pended claims are past the payment period", "find the records and authorizations behind the pended claims"
  or "draft the provider replies for the pended claims". Do NOT use for recording, paying or denying a claim in the
  claims system, sending letters, or clinical or medical necessity review.
metadata:
  category: operations
  icon: TaskListLtr
  version: "1.0.0"
---

# Pended claims follow-up

## Overview

This skill helps a claims examiner follow up the pended claims queue each morning. Cowork reads every pended claim
with the member's history and coverage, finds the records, authorizations and mail behind it, applies the coverage
rules in force and drafts the replies. The examiner stays in charge: they choose the information and decide the
claims within their limit, the team lead decides above US$5,000 and reviews the pack, and the head of claims
operations decides above US$25,000. Scripts in `scripts/` do every date, amount, match and check and build every
file, so nothing is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are
about to do and why in one sentence at each step, and keep messages short.

## When to use

- The morning snapshot of the pended claims queue is out and each claim needs its context and a next action.
- The team lead wants the exceptions report: which claims are late or due, what each needs, who decides.
- A provider says records or an authorization were sent, and the queue still shows them missing.
- Provider letters and notes to colleagues are wanted in draft, within the approved wording.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Recording, paying or denying a claim, or changing a claim, a member or an authorization in a system. The examiner
  does that in the claims system after review.
- Clinical or medical necessity review. Utilization management and medical policy decide those.
- Appeals, provider disputes about contracted rates, or one member's complaint history.

## Quick start

```
User: "Help me follow up on claims exceptions"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/claims-inputs/
3. Reads the case          claims.py load, then claims.py analyse
4. Finds the documents     report the records, authorizations and coverage found
5. Applies the policy      report the payment period, the decisions and the checks
6. Drafts the reply        read evidence.md, write narrative.json, claims.py check, claims.py build, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/follow-up-claim-exceptions; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/follow-up-claim-exceptions 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name follow-up-claim-exceptions 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/claims-skill/`. The references are in `$D/references/`.
2. Check that `claims.py`, `claims_common.py`, `claims_load.py`, `claims_analyse.py`, `claims_check.py`,
   `claims_build.py`, `make_sample_files.py` and `cwkit.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the calculations.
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
   - "Use the sample files": made-up data for Contoso Health Insurance, the pended claims queue of Friday 20
     November 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this morning's pended claims export, the claims manual, provider mail,
     and the authorization, document and enrollment records, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/claims-inputs/

- Sample files: run `python3 working/claims-skill/claims.py sample --out working/claims-inputs`. Tell the user these
  are 12 made-up sources that stand in for what a claims examiner uses each morning (the claims system's queue
  export, the claims manual, the shared mailbox, the utilization management, document and enrollment systems, the
  team channel, yesterday's exceptions report, the letter templates and two Outlook messages), plus a guide that
  answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/claims-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The three files on the scenario page (queue, claims manual, provider correspondence) work on
  their own.
- Search: follow `references/finding-sources.md`. Show the user what you found (files, and mail and messages by
  sender and date) and ask them to confirm before you use it.

## Step 3: Reads the case (task "Reads the case")

1. Run `python3 working/claims-skill/claims.py load --in working/claims-inputs --work working/claims-run`.
2. Tell the user in three to five short lines what you found: the company, the queue date, the number of claims and
   the amount billed, which file plays which part, the rule versions and their effective dates, and anything set
   aside and why (a draft procedure, an earlier snapshot, the guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Queue date unclear (load says it assumed one): ask, then re-run load with `--run-date YYYY-MM-DD`.
   - No claims manual: ask for it, or offer the fallback rules from the scenario's manual, then re-run load with
     `--fallback-rules`. They are marked on the Rules applied sheet for the team lead to confirm.
   - The team lead's or the head of claims operations' name, only if no file names them. Pass them with
     `--team-lead "<name>"` and `--head "<name>"`.
   If load ends with exit code 2 and the queue is missing, stop, say what is needed and wait.
4. Run `python3 working/claims-skill/claims.py analyse --work working/claims-run`. It computes the days since
   receipt, the pay-by date and the interest so far for every claim. If it ends with exit code 2 there is no pended
   claim to follow up. Stop and say so.
5. Tell the user in one line, for example: "20 claims are pended: 4 are past the 30-day payment period, 1 must be
   decided today and 2 more are due within 7 days."

## Step 4: Finds the documents (task "Finds the documents")

The analysis matches each claim to its member's history and coverage, the provider's network status, the
authorizations (by member, service and valid dates, also under another site number of the same provider), the
documents received (also those indexed to another claim of the same member and provider), the provider mail and
team messages that name the claim or the member, and yesterday's promised actions. It finds duplicates of paid
claims, repeat scans and rental months. It withholds any sentence with clinical detail from everything it writes.

Tell the user in one or two lines what the queue alone would have missed, for example: "7 queue flags are out of
date: the records and authorization for CL-26-4126 are already on file, two MRI authorizations sit under a new site
number, and member M-30302 was reinstated."

## Step 5: Applies the policy (task "Applies the policy")

The analysis applies the rules with the later effective date (it sets aside a superseded step or a draft procedure),
the payment period and the late-payment interest rule, the provider contact rule, the rule for each pend reason and
the decision limits. Each claim gets a next step (decide today, refer for decision, confirm first, contact the
provider, wait for the provider, or rule to confirm), a decider and a status, oldest claim first. It also writes the
findings, the checks and the list of drafts.

Tell the user in two or three lines: how many claims can be decided today and by whom, the claim that cannot wait,
and the checks that failed. Where two sources disagree, both appear in the case summary, and the record of truth is
named.

## Step 6: Drafts the reply (task "Drafts the reply")

1. Read `working/claims-run/evidence.md` in full.
2. Write `working/claims-run/narrative.json` from `narrative_template.json`, following
   `references/writing-case-summaries.md`. In short:
   - Every number, date and ID comes from evidence.md, never from mental arithmetic.
   - Each claim gets a summary of one to three sentences with sources [S1] and one next action that follows the
     PROPOSED line in evidence.md. Do not change the outcome.
   - Each provider letter starts from its "Starting text", the approved wording with the facts filled in. Never
     promise or suggest payment, never write clinical detail or a member's name, and name every claim it is about.
     A reply to anyone who is not the member or the provider on the claim says nothing about any claim.
   - Write what each finding means, the notes to the team lead and the head of claims operations, five to eight
     questions with suggested answers, the headline, the summary and the manager note.
3. Run `python3 working/claims-skill/claims.py check --work working/claims-run` and fix everything it lists.
4. Run:
   `python3 working/claims-skill/claims.py build --work working/claims-run --out working/claims-out --preparer "<user name and role>" --reviewer "<team lead, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Claims examiner"). The reviewer
   is the team lead named in the files or the user's answer, else leave it empty.
5. Publish the three files in working/claims-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
6. Show the result card: pass `working/claims-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
7. Under the card, write no more than 120 words: the result in one sentence, the claim that cannot wait and who
   decides it, which file to open first (the exceptions report opens on its Summary sheet, and the case summaries
   hold one summary per claim with every draft), and that the web page is the one to share with a manager. Offer one
   next step, such as placing the letters in the user's Outlook drafts (only on the user's own data, and only as
   drafts) or re-running after the team lead's decisions.

## Output

- **Exceptions report (Excel).** Opens on a Summary sheet: key figures, the story of the morning, a chart of the
  claims by what they need next and by payment period, the oldest claims with status colours, the checks and how to
  read the workbook. Then the Claims worklist (every claim oldest first with its pay-by date, what the file shows,
  the next action, the decider and the status), Findings, Pends by reason, Payment period (with live interest
  formulas), Evidence found, Rules applied, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Case summaries and next actions (Word).** Key figures, the result in brief, findings at a glance, the decisions
  needed today, then one case summary per claim oldest first (facts, documents and authorization, what the file
  shows, the rule applied, the proposed next action and who decides), findings in detail, questions to expect, open
  items, every letter and note (not sent), how the pack was prepared, sources and the approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the chart, what
  Cowork did step by step, the items for review, how to read the files, the KPI this work moves and a note the
  examiner can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never record a decision, pay, deny or change a claim, never change a member, provider or authorization
  record, never send a letter or a message and never change a source file. Drafts stay drafts until the examiner
  reviews them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Apply only the approved rules in force, with the later effective date where two disagree. Set aside drafts and
  superseded versions, and say which were used.
- Never invent a date, an amount, a reason or a source. Where sources disagree, show both, name the record of truth
  and who can confirm. A remark in a chat is not evidence.
- Never promise or suggest payment before the decision is recorded.
- Members appear as member IDs only. No name, date of birth, address or clinical detail goes into the pack or a
  draft. Claim information goes only to the member, the provider on the claim or an authorized representative.
- Decisions follow the approved limits: the examiner up to US$5,000, the team lead up to US$25,000 and the head of
  claims operations above it. The pack is a draft until the team lead reviews it. Say so.

## Example

**Request:** "Help me follow up on claims exceptions" with the sample files.

**Result** (check values for the sample, never copy them into a pack): 20 pended claims on Friday 20 November 2026,
US$148,696 billed. 12 can be decided today (7 by the examiner, 3 by the team lead, 2 by the head of claims
operations). 4 are past the 30-day payment period (US$14,130 billed, about US$36.38 of interest so far), because
coverage rule CR-8 (effective 1 July 2026) overrides the procedure's 45 days. CL-26-4126 (US$24,860) must reach the
team lead today: its records sit under claim CL-26-2481 and AUTH-55102 covers the stay (Due today). Member M-30302
was reinstated, so CL-26-4231 must not be denied (Conflict). AUTH-55211 and AUTH-55388 sit under the Riverside site
number P-231-2 (Conflict). AUTH-54877 expired before the CL-26-4203 surgery (Needs decision). The physiotherapy
claims are within the 20-visit limit (Supported) and CL-26-4358 duplicates paid CL-26-3902 (Supported). The draft
procedure 3.2 is set aside. 16 letters and notes are drafted, and none is sent.
````

## references/claims-rules.md

````markdown
# Rules the scripts apply to pended claims

The scripts read the rules from the user's claims manual. This note says how they apply them, which fallback values
they use when the manual does not state a rule, and what each status means. Fallback values are always shown on the
Rules applied sheet and marked for the team lead to confirm.

## Which rule applies

- Where the coverage rules and the pended claims procedure say different things on the same topic, the text with the
  later effective date applies. The manual may say so itself. If it does not, this is the default, and the Checks
  sheet says so.
- A draft, a version for comment or a superseded version is never applied. It is set aside and named.
- Decision limits come from the approved "who decides" table. A claim goes to the role whose limit covers its billed
  amount. A claim that needs a judgment the rules do not settle goes to the team lead, whatever its amount.

## Dates and amounts

- Days since receipt: the queue date minus the date the claim was received.
- Pay by: the date of receipt plus the payment period. A claim is "Due today" when today is the last working day on or
  before its pay-by date, "Due soon" within 7 days, and "Late by N days" after it.
- Interest so far: billed amount x monthly rate x days past the payment period / 30, rounded to cents. It is an upper
  bound, because interest runs on the amount payable, which is set when the claim is decided.
- Provider contact for a coding query: due within the procedure's business days of the pend date, Monday to Friday.
  A records request is made at the pend date.

## Fallback values (the scenario's claims manual)

| Rule | Fallback |
|---|---|
| Payment period | 30 days from receipt, then interest of 1.0% a month on the unpaid amount |
| Provider contact | Within 5 business days of the pend date |
| Physiotherapy | 20 visits a plan year, prior authorization after that |
| Advanced imaging | Authorization before the service, a new one for a repeat scan within 90 days |
| Equipment rental | Up to 3 months, then purchase with authorization or return |
| Inpatient stay | Authorization, and the discharge summary and operative report before payment |
| Out-of-network provider | Covered for emergencies or with authorization, otherwise the out-of-network rate |
| Coverage dates | Services outside the member's coverage dates are not covered |
| Duplicates | A claim that repeats a paid claim for the same member, provider, service and date is denied |
| Who decides | Claims examiner up to US$5,000, team lead up to US$25,000, head of claims operations above |

## Matching

- A claim's authorization is found by member, service and the dates it is valid. One recorded under another number of
  the same provider (a second site) is matched and flagged. An authorization whose note names another claim is not
  matched.
- Documents are found by claim. When none is on the claim, documents from the same member and provider received after
  the pend date and indexed to a claim that is not pended are matched and flagged.
- The enrollment record is the record of truth for coverage. Where it differs from the claims member file, the claim
  goes to "Confirm first" and is never denied on the claims file alone.
- A remark in a chat or a mail is not evidence of coverage, an authorization or a payment.

## Next steps and statuses

| Next step | Meaning |
|---|---|
| Decide today (you) | The file supports a decision within the examiner's limit |
| Refer for decision | The file supports a decision by the team lead or the head of claims operations |
| Confirm first | Two sources disagree, or a record must be checked before any decision |
| Contact the provider | A query is overdue or a promised document has not arrived |
| Wait for the provider | A request is out and its date has not passed |
| Rule to confirm | No rule in the manual covers the claim |

Statuses: Ready (green), On track (green), Needs decision (amber), To confirm (amber), Conflict (red), Gap (red),
Overdue (red). Findings also use Due today, Late, Unsupported, Supported, Set aside and Withheld.

## Privacy

- Members appear as member IDs only. No name, date of birth, address or clinical detail goes into the pack or a draft.
- Claim information goes only to the member, the provider on the claim or a representative the member has authorized
  in writing. Anyone else gets the approved reply that confirms nothing about any claim.
````

## references/finding-sources.md

````markdown
# Finding the information for the pended claims follow-up

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a health insurer uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Pended claims queue with claim history, member coverage and providers | "pended claims", "pend queue", "exceptions queue", "claims on hold", "suspended claims" | The team's SharePoint or Teams Files, exported each morning from the core claims administration system | Required |
| 2 | Claims manual: coverage rules with version and effective date, pended claims procedure, who decides | "claims manual", "coverage rules", "benefit rules", "pend procedure", "authority limits" | Policy library in SharePoint | Required (else the fallback rules, marked for the team lead) |
| 3 | Provider mail about pended claims, and team lead notes | Messages that name a claim ID from the queue | Shared mailbox of the pended claims team in Outlook | Strongly advised |
| 4 | Authorizations for the members in the queue | "authorization export", "UM report", "prior authorization list" | Utilization management system export | Advised (else the queue flag is used) |
| 5 | Documents received from providers | "document index", "portal uploads", "records received" | Document management system or provider portal export | Advised (else the queue flag and provider mail are used) |
| 6 | Member coverage as the record of truth | "enrollment extract", "eligibility file", "member coverage" | Enrollment and eligibility system export | Advised (else the claims member file is used) |
| 7 | Yesterday's exceptions report with the actions promised | "exceptions report", "pend ageing", "daily pend report" | Team site | Optional |
| 8 | Team channel messages | Notes on providers, procedures and members | Teams | Optional |
| 9 | Approved letter wording and disclosure rules | "letter templates", "correspondence templates" | Templates library | Optional (else the fallback wording) |
| 10 | Mail from the head of claims operations or other teams | Deadlines, pricing reviews, third-party requests | Outlook | Optional |

## How to search

1. Fix the queue date first: today, or the date the user gives. Look only at files and messages from the last 45 days
   up to that date.
2. Files: use the Microsoft 365 search tool, for example "pended claims queue November 2026", "claims manual coverage
   rules", "pended claims procedure", "authorization export", "document index", "enrollment extract", "exceptions
   report". Prefer the newest export of each kind in the team's folder. Ignore personal copies and drafts unless
   nothing else exists, and then say so.
3. Mail: search the shared mailbox for each claim ID in the queue and for "pended", "records", "authorization",
   "coding query" and the provider names. Read each message in full.
4. Teams: read the pended claims channel for the same window. Keep only messages about the queue, the providers in it,
   the procedures or the members in it.
5. Download each file into working/claims-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save provider mail in working/claims-inputs/provider-mail.txt, one block per message, a blank line between blocks:

```
From: Billing office, Relecloud Hospital <claims@relecloud.com>
Sent: Thursday, 12 November 2026 09:12
To: Pended claims team <pendedclaims@contoso.com>
Subject: Claim CL-26-4126: records and authorization
<the message body, as written>
```

Save channel messages in working/claims-inputs/team-channel.txt, one line per message:

```
[Thu 19 Nov 2026 08:30] Kristin Patterson (Team lead): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it. A message that holds clinical detail is still saved as
it is: the scripts withhold that sentence from everything they write.

## If something is missing

| Missing | What to do |
|---|---|
| Pended claims queue | Stop. There is nothing to follow up. Ask for it. |
| Claims manual | Stop and ask for it, or offer the fallback rules (`--fallback-rules`), which are marked for the team lead to confirm. |
| Authorization export | Carry on. Claims that need an authorization are marked "Confirm first" with the queue flag shown. |
| Document index | Carry on. A provider's statement that records were sent is shown as a conflict to check. |
| Enrollment extract | Carry on with the claims member file and say so. |
| Provider mail | Carry on. The drafts start from the approved wording only. |
````

## references/writing-case-summaries.md

````markdown
# Writing the case summaries, findings and drafts

Cowork writes only `narrative.json`, from `narrative_template.json`, after reading `evidence.md` in full. The scripts
have already done every date, amount, match and rule. Your job is to say clearly what each claim needs, in words a
claims examiner, a team lead and a provider's billing office understand at once.

## Rules for every text

- Formal British English, full sentences, no contractions, no semicolons. Plain text only: no Markdown, no bullets,
  no bold.
- Copy every number, date, amount and ID from `evidence.md`. Never calculate in your head. Money as `US$24,860` or
  `US$36.38`. Dates in prose as `Friday 20 November 2026` or `20 November 2026`.
- Cite the source after the fact it supports: `[S1]`, `[S4, S5]`. Cite in summaries, findings and answers. Never cite
  in a draft that goes to a provider or a colleague.
- Follow the PROPOSED line of each claim in `evidence.md`: its next step, status and decider. Do not change the
  outcome. If you think it is wrong, say so in the claim's summary and leave the outcome as it is.
- Members appear as member IDs only (`M-30388`). Never write a name, a date of birth or any clinical detail. Text
  marked "[Clinical detail withheld by Cowork.]" stays out of everything you write.
- Never promise or suggest payment. Avoid "will be paid", "we will pay", "approved for payment", "guarantee",
  "promise" and "assure". A decision is proposed, never recorded: write "propose", "refer", "release from the limit
  check", "deny under CR-7 once you record the decision".
- Where sources disagree, say what each one shows and which one is the record of truth. A remark in a chat is not
  evidence until a record supports it.

## The fields

- `headline`: one sentence, at most 300 characters. How many claims can be decided today, how many are past the
  payment period, and the one claim that cannot wait.
- `summary`: two to four sentences with citations. The queue and its oldest claim, the late claims and why the old
  ageing figure hid them, the queue flags that other sources correct, the decisions waiting.
- `decisions_note`: one or two sentences for the "Decisions needed today" table: how many claims each decider has,
  the most urgent first.
- `claims.<claim ID>.summary`: one to three sentences with citations. What the claim is held for, what the file shows
  (history, documents, authorization, coverage, messages) and where a source disagrees with the queue.
- `claims.<claim ID>.next_action`: one sentence, at most about 200 characters, starting with a verb: what to do today
  and who decides. For example "Link AUTH-55211 to the claim and decide it within your limit." or "Refer to the team
  lead before noon today, as the payment period ends on Saturday 21 November 2026."
- `findings.<id>`: keep or sharpen the `title` (a statement of the point, at most 170 characters). `what` gives the
  facts with citations. `why` says why it matters: the payment period and interest, rework, a wrong denial, an
  overpayment, privacy. `action` says what to do next and who does it.
- `questions`: five to eight questions the team lead or the head of claims operations is likely to ask, each with a
  suggested answer that cites its sources, and the source ids in `sources`.
- `drafts.<id>.body`: the letter or note itself, with line breaks.
  - Provider letters start from the "Starting text" in `evidence.md`, which is the approved template wording with the
    facts filled in. Add a greeting ("Hello,") and close with "Kind regards," and the user's name and role. You may
    add one factual sentence that answers the provider's own question (for example that the records sent on 9
    November 2026 were found). Name every claim the draft is about. Give the reply date from the starting text.
  - A reply to anyone who is not the member, the provider on the claim or an authorized representative uses template
    T8 only. It must not name a claim, a member, a provider, a service, an amount or a status.
  - Notes to the team lead, the head of claims operations, the enrollment team, provider data management or medical
    policy list the claims with amount, pay-by date and what is needed, the most urgent first. Numbered lines are
    fine in a draft.
- `manager_note`: four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in
  the Microsoft 365 tenant and nothing was sent, and a plain request for more Cowork capacity. Never present time
  saved as money.

## Words that help

- "past the payment period", "pay by", "within your limit", "refer to the team lead", "the record of truth",
  "indexed to another claim", "recorded under the site number", "release from the benefit limit check".

## Before you run check

Read your texts once more for a promise of payment, a clinical word, a member name, a number that is not in
`evidence.md`, a semicolon or a contraction. Then run `claims.py check` and fix everything it lists.
````

## Its scripts (8): scripts/claims.py, scripts/claims_analyse.py, scripts/claims_build.py, scripts/claims_check.py, scripts/claims_common.py, scripts/claims_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. CL-26-4126 (Relecloud Hospital, US$24,860) must be decided today, because its payment period ends on Saturday 21 November 2026. The discharge summary and operative report arrived on 9 November but were indexed to the member's May claim CL-26-2481, and AUTH-55102 covers the stay, although the queue shows neither. It goes to the team lead before noon (Due today)
2. Four claims (CL-26-3988, CL-26-4012, CL-26-4055, CL-26-4101, US$14,130 billed) are past the 30-day payment period of coverage rule CR-8, with about US$36.38 of interest so far and US$4.71 more each day. Procedure step 4 still says 45 days, and yesterday's report showed an average of 18.4 days and no claim past its target (Late)
3. CL-26-4231: the claims member file shows member M-30302's coverage ending on 30 September 2026, but the enrollment record shows a reinstatement on 12 November with coverage continuous from 1 October, so the claim must not be denied (Conflict)
4. Two of the five authorization pends (CL-26-4188, CL-26-4318) have approved authorizations, AUTH-55211 and AUTH-55388, recorded under Adventure Works Imaging's Riverside site number P-231-2 (Conflict)
5. CL-26-4203: the queue marks the authorization as on file, but AUTH-54877 expired on 30 September 2026, before the surgery on 15 October at an out-of-network centre. The team lead decides under CR-5 (Needs decision)
6. Three coding queries (CL-26-3988, CL-26-4247, CL-26-4352) have no provider contact within 5 business days, and the call to Coho Family Clinic listed for 19 November is not logged (Overdue)
7. CL-26-4101 is month 4 of an equipment rental (CR-3 covers 3), and the purchase request AUTH-55290 is in clinical review until 24 November. The rules do not say whether to hold or deny, so the team lead decides (Needs decision)
8. CL-26-4371: a colleague's remark in Teams that member M-30398 was covered from 1 November is not supported. The enrollment record shows 5 November and the service was on 4 November (Unsupported)
9. CL-26-4290 and CL-26-4301 are visits 14 and 15 this plan year and within the 20-visit limit of CR-1, which overrides the 12 visits in procedure step 3. Yesterday's report planned to hold them (Supported)
10. CL-26-4358 repeats paid claim CL-26-3902 exactly (member, provider, service, date and US$412), so it is denied as a duplicate and the provider is told which claim was paid (Supported)
11. The draft procedure 3.2 is set aside because it is not approved. It would raise the examiner's limit to US$10,000 and move CL-26-4012 (US$9,850) away from the team lead (Set aside)
12. The benefits office of Tailspin Toys asks about an employee's infusion claim. The draft reply confirms nothing about any claim, and a hospital's clinical remark about CL-26-4335 is kept out of the pack (Withheld)

## What it gives back

- Exceptions report: Opens on a one-page summary with what each claim needs next, the payment period and the checks. Workbook.
- Case summary and next action: One summary per claim, oldest first: what the file shows, the rule applied, the next action and who decides. Document.
- Correspondence drafts (unsent): Provider letters from the approved wording, a privacy-safe reply and notes to the team lead and colleagues, none sent. In the document and the workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
