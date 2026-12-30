# Packaged skill: prepare-client-review

Scenario page: "Help me prepare for my client reviews" (Insurance; Agency leader and financial planner).

## SKILL.md

````markdown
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
````

## references/finding-sources.md

````markdown
# Finding the information for a client review

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What an agency uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Household record, policies (cover, dates, status, options) and claims | "holdings", "policy schedule", "household view", "claims history", the household id | Policy administration and claims system reports, saved to OneDrive or the agency site | Required |
| 2 | The planner's notes from the last review and calls, with the agreed actions | "client notes", "review notes", "file note", the clients' names | OneNote, CRM notes or a Word file in the client folder | Required |
| 3 | Product rules and suitability guidance, with approved client wording and valid-until dates | "suitability guidance", "product rules", "approved wording", "advice standards" | Compliance policy library (SharePoint) | Strongly advised (else the fallback rules apply and are stated) |
| 4 | Mail and calendar with the clients, and the contact history | Messages to and from the clients, the review invitation, calls booked by other teams | Outlook | Strongly advised |
| 5 | CRM client record: contact rules, consents, household members, tasks, activity | "CRM export", "client record", "contact preferences" | CRM report | Advised |
| 6 | The fact-find signed at the last review | "fact-find", "needs analysis", "client profile" | Advice system, saved to the client folder | Advised |
| 7 | Quotes and illustrations | "quote", "illustration", "conversion" | Quote engine exports | Optional (options are shown without prices) |
| 8 | Agency channel messages about the household | Underwriting, claims, compliance and paraplanner posts | Teams | Optional |
| 9 | Last year's review letter | "review letter", "annual review summary" | Document management system | Optional (house style, what was agreed) |

## How to search

1. Fix the household first: the clients' names (as initials if that is how the user writes them) and the household
   id, if the user gives one. Ask if two households could match. Never read another client's files.
2. Fix the window: from the last review (or 13 months back if it is not known) to today, plus the calendar up to
   and just after the review date.
3. Files: use the Microsoft 365 search tool with the household id or the clients' names, for example "HH-30418",
   "Casey M. holdings", "client notes Casey", "suitability guidance", "approved wording". Prefer the newest file of
   each kind. Ignore drafts unless nothing else exists, and then say so.
4. Mail and calendar: messages to and from the clients in the window, the review invitation, and messages from other
   teams about the household (claims, servicing, underwriting). Read each message in full.
5. Teams: the agency or client review channel for the same window. Keep only messages about this household.
6. Download each file into working/review-inputs/ with the file tool. Keep the original file names.
7. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove, and anything about another client.

## Saving mail, calendar and messages so the scripts can read them

Write one text file for mail, one for the calendar and one for Teams messages in working/review-inputs/.

client-mail.txt, one block per message:

```
From: Casey M. <casey.m@example.com>
To: Allan Deyoung <allan.deyoung@contoso.com>
Date: 2026-11-04 09:12
Subject: Our term policies
<the message body, as written>
```

calendar.csv, one line per entry, with this header: `Date,Time,Entry,Notes`

agency-channel.txt, one line per message:

```
[Tue 10 Nov 2026 14:22] Lidia Holloway (Protection underwriting): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the facts quote it.

## If something is missing

| Missing | What to do |
|---|---|
| Policies and claims | Stop. There is nothing to review. Ask for the policy record. |
| Notes | Stop and ask. Without them the life events cannot be confirmed. |
| Guidance | Carry on with the fallback rules in suitability-defaults.md, say so on the first page, and ask for the guidance before the brief is used. |
| Mail and calendar | Carry on, and say that contact rules, open client messages and planned calls could not be checked. |
| Review date | Ask for it, then re-run load with `--review "YYYY-MM-DD HH:MM"`. |
| Fact-find, quotes, Teams, letter | Carry on. Say what could not be checked (evidenced incomes, priced options). |
````

## references/suitability-defaults.md

````markdown
# Suitability checks and fallback rules

The scripts read the firm's own product rules and suitability guidance. When a value is not in the guidance, they
use the fallback below and say so in the checks ("Suitability rules found: Warning"). The fallbacks follow the
Contoso sample guidance. A firm's own guidance always wins.

| Check | What the script does | Fallback when the guidance is silent |
|---|---|---|
| Life cover | Need = multiple x gross income for each adult with dependants, less the life cover in force on the review date and on the day after any term policy ends. | 10 times income |
| Income protection | Limit = share x gross income a year / 12. No cover in force for an earner is a gap. A self-employed earner needs an individual policy, so ended group cover does not count. | 60 percent |
| Term cover ending | A policy that ends within the window after the review is At risk. The deadline is the earliest of an underwriting cut-off in the messages, the policy's conversion notice date and the end date. | 90 days |
| Home | The home policy must insure the current address. Overdue when the move is older than the update period. | 30 days |
| Investments | The risk profile must be newer than the limit on the review date. A pending top-up waits. | 24 months |
| Beneficiaries | Last confirmed date older than the limit, or a birth, a move or a change of work since then. | 24 months |
| Surrender | No surrender while a surrender charge applies. A suggestion to surrender in notes, mail or messages is flagged. | Always |
| Claims | A claim open longer than the limit at the review is checked with the claims team. | 30 days |
| Contact rules | Calls in the calendar on a no-call day, or any call when the clients asked for email only, are a conflict. | The household record and CRM |
| Approved wording | Wording past its valid-until date on the day of sending is expired and is never used. | The wording table |
| Income evidence | An income that is expected or estimated is Unsupported. The last evidenced income and the need on it are shown. | Payslip, accounts or tax return |
| Drafts | A document marked draft, or not confirmed or signed by the clients, is set aside and its differences are listed. | Always |
| Follow-ups | Agreed actions open after their due date are late. A client question with no later reply from the planner is late. | Due dates in the notes |
| Privacy | Health detail is masked in the working files and never appears in the brief, the summary or the drafts. Other households in the calendar, mail or Teams are left out. | Always |

## The ranking of the items for review

1. Cover at risk: the home at the wrong address, cover that ends soon, life cover and income protection gaps.
2. Decisions for the meeting: convert or replace, education savings and other needs with options.
3. What to put right before the meeting: contact-rule conflicts, slipped follow-ups, open claims, records out of
   date, expired wording, the risk profile and beneficiaries.
4. Evidence quality: estimated incomes, drafts set aside, suggestions that break the rules.
5. Checked and fine: needs that are met, actions done as agreed, the privacy guard.

Within each group, earlier deadlines and larger sums come first.

## Who decides

The planner prepares and approves the brief and every draft. The clients decide on their cover at the review, with
the planner's advice. The Head of Distribution receives the summary, with initials only and no health detail. The
skill never sends, books, cancels or changes anything in a system.
````

## references/writing-the-brief.md

````markdown
# Writing facts.json and narrative.json

Cowork writes two files. Scripts do every calculation, set every status and build every file. Write in formal British
English: full sentences, no contractions, no semicolons, no Markdown, plain words a client would understand.

## facts.json (task "Finds the context")

Start from `facts_template.json`. It holds what the systems record (`recorded`) and the facts the script found in the
text (`facts`). Read `context.md` in full, then save `facts.json` with one entry per fact that has changed since the
last review:

| key | value | Notes |
|---|---|---|
| address | the current home address | `date` is the day they moved |
| previous_address | the address they left | `date` is the day it was sold or left |
| children | the number of children now | `date` is the latest birth |
| employment | for example "Self-employed", "Employed, part time" | name the `person`. `date` is the day the change took effect, only when the source gives it |
| income | gross income a year, in thousands | name the `person`, set `basis`: evidenced (payslip, accounts, tax return), stated, or estimate (expected, about) |
| mortgage, home_value | in thousands | |
| rebuild_value | in thousands, or null when the source says it is not known | |
| preference | how the clients want to be contacted or written to | for example "Short emails" |

Every entry has `source` (an id such as S2), `where` (the locator in context.md, such as "S2 paragraph 15") and
`quote`, copied exactly from the source. Every number in `value` must appear in the quote. Keep a suggestion that is
right, correct one that is wrong, delete one that is not a fact, and add what the script missed. Never use a source
that is set aside (a draft the clients have not confirmed), never copy health detail and never use anything about
another client. `analyse` refuses a quote that is not in its source and says why.

## narrative.json (tasks "Drafts the brief" and "Drafts follow-ups")

Start from `narrative_template.json` and read `evidence.md` in full first. Take every number from evidence.md. Write
money for readers as US$830K, US$1.48M or US$4,800 a month, and dates as "Wednesday 23 December 2026". Cite the
sources after each fact as [S1] or [S2, S4]. The status of each item is fixed: do not change it.

| Field | What to write |
|---|---|
| headline | One sentence: the most important result for this review, with its number and date. |
| summary | Two to four sentences that tell the story without repeating the headline: what changed, the other gaps and deadlines, and what must be put right before the meeting. Each with citations. |
| items[].what | One to three sentences: what was found, with the numbers and citations. For an item that is fine, one sentence on what was checked. |
| items[].why | One sentence on why it matters for the clients or the review. Required for every item that is not Pass, Met, Done or Supported. |
| items[].action | One sentence: the next step, who takes it and by when. Required for the same items. |
| agenda | Three to eight points for the meeting in order, each `{"minutes", "topic", "items"}`. The minutes add up to no more than the meeting length. Start with what changed, then the decisions, then the admin. |
| client_questions | Three to eight questions to ask the clients, each `{"q", "why", "items"}`, ending with a question mark. Ask for what the files do not settle (the rebuild value, income evidence, who the beneficiaries should be, budget). |
| head_questions | Three to six questions the Head of Distribution may ask, each `{"q", "answer", "sources"}`, with a suggested answer and citations. |
| drafts | One draft for each slot in the template (see below). |
| manager_note | Four or five sentences in the planner's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |

## The drafts (never sent)

Each slot in the template says who it is for and what it must cover (see "Drafts to write" in evidence.md). Write
`subject` and `body`, with line breaks in the body. List any approved wording you used in `wording_used`.

- Write as the planner, in the planner's own style from evidence.md ("Style for the drafts"): the greeting, the length
  and the first-name sign-off of their own mail.
- Client drafts hold only what was agreed or asked. Answer the client's open question plainly, confirm the review,
  and say what to have to hand. Keep them short when the clients asked for short emails (under 130 words).
- Email only: never offer or mention a call in a client draft when the clients asked for email only.
- Approved wording: use a sentence from the guidance only while it is valid, word for word, and name its reference in
  `wording_used`. Never use expired wording. Otherwise write in plain words with no product claims, no prices and no
  promises of cover.
- Never put health detail, another client, tax or legal advice in a draft.
- The summary for the Head of Distribution uses the household id and initials only (C.M. and R.M.), never first names
  and never health detail. Give the needs and gaps, the deadlines, what is being put right and the follow-ups. Never
  promise a sale.
- Internal drafts (claims, policy servicing, underwriting, compliance) are short and specific: what you need, by when
  and why, with the policy or claim reference.

## Example (one item, from a different household)

```json
{"id": "I3", "what": "Life cover is US$410K short of the guidance today: Taylor needs US$700K against US$290K in force [S1, S3]. The gap rises to US$700K when the term policy ends on 30 April 2027 [S1].",
 "why": "The family took a larger mortgage in June, so the cover no longer matches what they owe [S2].",
 "action": "Show the gap and the two priced options at the review on Tuesday 9 March 2027, and agree a choice with Taylor and Jamie."}
```

Write the brief first and run `python3 working/review-skill/client_review.py check --work working/review-run --part brief`
(task "Drafts the brief"). Then write the drafts and run the same command without `--part brief` (task "Drafts
follow-ups"). Fix every line it lists before you build.
````

## Its scripts (8): scripts/client_review.py, scripts/cr_analyse.py, scripts/cr_build.py, scripts/cr_check.py, scripts/cr_common.py, scripts/cr_load.py, scripts/cwkit.py, scripts/make_sample_files.py

## What a good run on its sample files finds

1. The home policy P-3001 still insures 14 Alder Street, sold on 17 July 2026, and was renewed there on 15 August. The new home at 9 Cedar Court (bought for US$690K) has no confirmed cover and its rebuild value is not known. A Contoso letter reached the new owners of the old house (Conflict)
2. Term life cover of US$650K (P-1001 on Casey, P-1002 on Riley) ends on Sunday 31 January 2027, 60 days after the review. Conversion without medical evidence needs notice by Friday 1 January 2027, and underwriting asks for it by Wednesday 23 December 2026 (At risk)
3. Life cover is US$830K short of the guidance today (Casey needs about US$960K against US$400K, Riley about US$520K against US$250K) and US$1.48M short from 1 February 2027 (Gap)
4. Casey has had no income protection since the group policy ended on 30 June 2026 and, as a self-employed consultant, can have up to US$4,800 a month. The household record still shows US$5,300 a month because its total counts the ended policy (Gap)
5. Convert both term policies (US$1,580 a year, no medical evidence) or apply for new cover for the full need (US$2,720 a year, full underwriting), or both. The clients decide with the planner (Needs decision)
6. The younger child, born on 12 March 2026, has no education plan (Needs decision)
7. The motor claims team booked a call with Casey for Monday 23 November 2026 at 15:00, against "email only, no calls on Mondays" (Conflict)
8. Five of the six agreed actions are past due, and Riley's message of 12 November about the letter has had no reply for 8 days (Late)
9. Claim CLM-0441 (US$2,200) has been open 91 days at the review, with no update on the claim record since 24 September (Open)
10. The household record and the CRM still show the old address, one dependant, Casey as employed and Riley as full time (Conflict)
11. Approved wording AC-103 (home insurance after a move) expired on 31 October 2026, so the follow-up about the new home uses plain words (Expired)
12. The risk profile dated 14 March 2023 is 44 months old at the review, over the 24-month limit, so the US$20K top-up to the bond waits (Out of date)
13. Beneficiaries were last confirmed on 10 April 2019, before a birth, a move and new work (Not met)
14. Casey's income of US$96K is Casey's own estimate for the first year of consulting. The last evidenced income is US$76K in the signed fact-find, and the life cover need is US$200K lower on that figure (Unsupported)
15. The paraplanner's fact-find update of 6 August is a draft the clients have not confirmed (US$120K income, US$540K mortgage), so it is set aside (Set aside)
16. A paraplanner suggests surrendering the savings plan P-5001 to pay for new cover while a 4 percent surrender charge applies until 1 March 2028 (Conflict)
17. Health detail in the note of 8 April and three entries about other households are kept out of the brief, the summary and the drafts (Pass)
18. The education savings information was sent on 20 April 2026, as agreed (Done)
19. Riley's income protection of US$1,500 a month is within the limit of US$2,600 (Met)

## What it gives back

- Client review brief with sources: The brief for the meeting: the client picture, what changed, needs and gaps against the guidance, options within the rules, key dates, points to discuss and questions to ask, with the source of every line and an approval block. Document.
- Needs and gaps summary: Opens on a one-page summary with the life cover gap and the items for review, and keeps every calculation. Workbook.
- Follow-up drafts (unsent): Replies to the clients, requests to colleagues and the summary for the Head of Distribution, in your own style, for you to approve. In the brief and the workbook.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
