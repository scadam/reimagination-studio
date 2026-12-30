---
name: prepare-client-review
description: |
  Prepares a client review for an insurance agency leader or financial planner. Reads the household's policies,
  claims, notes, mail and calendar, finds what changed since the last review, checks every need against the firm's
  product rules and suitability guidance, and drafts the review brief with the source of every line and the
  follow-ups in the planner's own style, never sent. Delivers an Excel workbook that opens on a visual summary, a
  Word client review brief with the needs and gaps summary and the follow-up drafts, and a one-page web summary.
  Use when asked to "help me prepare for my client reviews", "prepare my client review brief", "what has changed
  for this client since the last review", "find the gaps in this household's cover" or "draft the follow-ups for
  my client review". Do NOT use for quoting or selling a product, submitting applications or conversion notices,
  changing policy or CRM records, handling a claim, or tax and legal advice.
metadata:
  category: analysis
  icon: Handshake
  version: "1.0.0"
---

# Client review brief

## Overview

This skill helps an agency leader or financial planner prepare for a client review. Cowork reads the account, finds
the context, drafts the brief and drafts the follow-ups. The planner stays in charge: they choose the information,
approve the brief and every draft, and the clients decide on their cover at the review. The Head of Distribution
receives the summary, with initials only and no health detail. Scripts in `scripts/` do every calculation and build
every file, so no number is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what
you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- A client review is booked and the brief is due to the Head of Distribution.
- Something changed for a household (a birth, a move, new work, cover ending) and the planner wants to know what
  it means for their cover.
- The planner wants to know which follow-ups have slipped and what to send before the meeting.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Quoting, selling or applying for a product, or sending a conversion notice. The skill shows options within the
  rules and the clients decide with the planner.
- Changing a policy, a CRM record, a calendar entry or a claim.
- Tax, legal or investment advice beyond the firm's suitability rules.

## Quick start

```
User: "Help me prepare for my client reviews"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/review-inputs/
3. Reads the account       client_review.py load
4. Finds the context       read context.md, write facts.json, client_review.py analyse
5. Drafts the brief        read evidence.md, write narrative.json, client_review.py check --part brief
6. Drafts follow-ups       write the drafts, client_review.py check, build, publish three files, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-client-review; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-client-review 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-client-review 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/review-skill/`. The references are in `$D/references/`.
2. Check that `client_review.py`, `cr_load.py`, `cr_analyse.py`, `cr_check.py`, `cr_build.py`, `cr_common.py`,
   `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   account", "Finds the context", "Drafts the brief", "Drafts follow-ups". Move each to in progress and completed as
   you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Insurance, a review for Casey M. and Riley M. on 2 December
     2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the household's policy and claims export, your client notes, the product
     rules, and your mail and calendar with the clients, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/review-inputs/

- Sample files: run `python3 working/review-skill/client_review.py sample --out working/review-inputs`. Tell the
  user these are 10 made-up sources that stand in for what a planner reads before a review (the policy and claims
  systems, the CRM, the advice system, the planner's notes, Outlook, Teams, the quote engine and the compliance
  library), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork
  asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/review-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. Four files are enough to start: the policy and claims export, the client notes, the product
  rules and the mail and calendar extract.
- Search: follow `references/finding-sources.md`. Fix the household first, show the user what you found and ask them
  to confirm before you use it. Never read another client's files.

## Step 3: Reads the account (task "Reads the account")

1. Run `python3 working/review-skill/client_review.py load --in working/review-inputs --work working/review-run`.
2. Tell the user in three to five short lines what you found: the household and the clients (initials only), the
   review date and when the brief is due, which file plays which part, and anything set aside and why (a draft the
   clients have not confirmed, a guide, a duplicate). Say how many health mentions were masked and how many entries
   about other clients were left out, never what they say.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No review date: ask for it, then re-run load with `--review "YYYY-MM-DD HH:MM"`.
   - More than one household in the export: ask which, then re-run load with `--household <id>`.
   - The Head of Distribution's name, only if no file names one: re-run load with `--head "<name>"`. It goes in the
     summary draft and the approval block.
   - No product rules or suitability guidance: offer the fallback rules in `references/suitability-defaults.md` or
     ask for the guidance file. Say on the first page that the fallback rules were used.
   If the policy and claims export or the client notes are missing, load ends with exit code 2. Stop and say what is
   needed. Never guess a policy, a date or an income.

## Step 4: Finds the context (task "Finds the context")

1. Read `working/review-run/context.md` in full: every dated note, message, post and calendar entry, with health
   detail masked and other clients left out.
2. Write `working/review-run/facts.json` from `facts_template.json`, following the facts section of
   `references/writing-the-brief.md`. In short:
   - One entry for each fact that changed since the last review: the address and the move date, the old address,
     the children, each adult's work, each adult's income and how it is evidenced, the mortgage, the home value, the
     rebuild value and how the clients want to be contacted.
   - Every entry has `source`, `where` and `quote`, copied exactly from the source. Every number in `value` appears
     in the quote. Keep a suggestion that is right, correct one that is wrong and add what the script missed.
   - An income is `evidenced` only with a payslip, accounts, a tax return or the signed fact-find. An expected
     figure is an `estimate`.
   - Never use a set-aside source, never copy health detail and never use anything about another client.
3. Run `python3 working/review-skill/client_review.py analyse --work working/review-run`. If it lists problems in
   facts.json, fix them and run it again. It never accepts a quote that is not in its source.
4. Tell the user in one or two lines, for example: "19 items for the review: 16 need attention. The term cover ends
   60 days after the review and the home policy still insures the house they sold."

## Step 5: Drafts the brief (task "Drafts the brief")

1. Read `working/review-run/evidence.md` in full.
2. Write `working/review-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`: the headline, a summary of two to four sentences, `what`, `why` and `action`
   for each item, the agenda for the meeting, the questions to ask the clients, the questions the Head of
   Distribution may ask (with suggested answers) and the manager note. In short:
   - Every number comes from evidence.md, never from mental arithmetic. Write money as US$830K, US$1.48M or
     US$4,800 a month, and dates as "Wednesday 23 December 2026".
   - Every statement cites its sources (S1, S2 and so on). The status of each item is fixed by the analysis.
   - Say where sources disagree, and name who can confirm what the files do not settle.
   - Health information is only ever "on file". Clients appear as initials, as in the files.
3. Run `python3 working/review-skill/client_review.py check --work working/review-run --part brief` and fix
   everything it lists.

## Step 6: Drafts follow-ups and save (task "Drafts follow-ups")

1. Write the drafts in narrative.json, one for each slot in the template ("Drafts to write" in evidence.md): the
   reply to the clients, the colleagues who need to act and the summary for the Head of Distribution. Write as the
   planner, in their own style ("Style for the drafts"). Client drafts hold only what was agreed or asked, follow the
   clients' contact rules (never offer a call to clients who asked for email only), use approved wording only while
   it is valid and word for word, and never use expired wording. The summary uses the household id and initials
   only. Nothing is ever sent.
2. Run `python3 working/review-skill/client_review.py check --work working/review-run` and fix everything it lists.
3. Run:
   `python3 working/review-skill/client_review.py build --work working/review-run --out working/review-out --preparer "<user name and role>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Financial planner").
4. Publish the three files in working/review-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/review-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the most urgent deadline, which file to
   open first (the workbook opens on its Summary sheet), and that the brief holds the drafts for approval. Offer one
   next step, such as putting the drafts in the user's Outlook drafts folder (only on their own data, never sent) or
   preparing the next review on the calendar.

## Output

- **Client review workbook (Excel).** Opens on a Summary sheet: key figures, the story, a chart of the life cover
  gap from the need by the guidance to the gap after the term cover ends, the items for review with their status,
  the checks and how to read the workbook. Then Items for review, Findings, Life cover, Income protection, Cover
  options, Client picture, What changed, Policies and claims, Key dates, Checks, Questions and open items, Drafts
  (not sent) and Sources. Calculated cells keep their formulas.
- **Client review brief (Word).** Key figures, the headline, the items at a glance, the client picture with sources,
  what changed since the last review, needs and gaps against the guidance, options within the rules, key dates,
  points to discuss, questions to ask the clients, findings in detail, questions the Head of Distribution may ask,
  open items, the follow-up drafts (not sent), how the brief was prepared, sources and an approval block.
- **What Cowork did (web page).** One page: the result, the life cover chart, what Cowork did step by step, the items
  for review, how to read the files, the KPI this work moves and a note the planner can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, book, cancel or change anything: no message, call, policy, record, claim or notice.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to
  an outside service.
- Never use a draft or unconfirmed document (such as a fact-find the clients have not signed), and say what was set
  aside and why.
- Never invent a number, a reason or a source. Mark an income without evidence as an estimate, say what is not
  supported and name who can confirm it.
- Privacy: clients appear as initials or the household id. Health information stays in the notes, and the brief, the
  summary and the drafts say only that it is on file. Never mention another client.
- Follow the clients' contact rules in every draft. Never use approved wording after its valid-until date.
- The brief is a draft until the planner approves it, and the Head of Distribution approves the summary. The clients
  decide on their cover. Never promise a sale or present time saved as money.
- Numbers come from the scripts. Do not copy figures from last year's letter or an unconfirmed draft.

## Example

**Request:** "Help me prepare for my client reviews" with the sample files.

**Result** (check values for the sample, never copy them into a brief): the review with Casey M. and Riley M.
(HH-30418) is on Wednesday 2 December 2026 at 10:00, with information up to Friday 20 November 2026. 19 items, 16 to
act on. Life cover is US$830K short of the guidance today and US$1.48M short from 1 February 2027, because both term
policies (US$650K) end on Sunday 31 January 2027, and underwriting wants conversion notices by Wednesday 23 December
2026. Casey has no income protection since the group cover ended on 30 June 2026, while the household record still
shows US$5,300 a month. The home policy still insures 14 Alder Street, sold in July. A claims call is booked for
Monday 23 November against the email-only rule, AC-103 expired on 31 October, five of six agreed actions are late,
Casey's income of US$96K is an estimate (US$76K evidenced), and the paraplanner's draft fact-find is set aside.
Riley's income protection is within the limit and the education information was sent on time. Six drafts, none sent.
