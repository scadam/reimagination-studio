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
