# Packaged skill: underwriting-narrative

Scenario page: "Help me put together my policy renewal pack" (Insurance; Renewals specialist).

## SKILL.md

````markdown
---
name: underwriting-narrative
description: |
  Prepares the renewal pack for a commercial insurance renewal, for a renewals specialist. Reads the policy schedule
  and endorsements, the loss run, the underwriting guidelines in force and the broker's mail, highlights what changed
  since inception and last year's application, recomputes the loss ratio, tests every referral trigger and every
  broker statement against the records, lists the questions the Head of Underwriting must settle and drafts an unsent
  renewal letter with no price. Delivers an Excel workbook that opens on a visual summary, the renewal pack in Word in
  the order of the pack standard and a one-page web summary. Use when asked to "help me put together my policy
  renewal pack", "draft the underwriting narrative for this renewal", "prepare the renewal pack for the Head of
  Underwriting", "what changed on this policy since the last renewal", "list the underwriter questions for this
  renewal" or "draft the renewal letter to the broker". Do NOT use for quoting, rating or binding a price, answering
  a carrier questionnaire, handling or reserving a claim, or new business submissions.
metadata:
  category: analysis
  icon: DocumentEdit
  version: "1.0.0"
---

# Policy renewal pack

## Overview

This skill helps a renewals specialist put together the pack for a commercial property and liability renewal. Cowork
reads the policy and the claims, highlights what changed, lists the questions for the underwriter and drafts the
renewal letter. The specialist stays in charge: they choose the information, check the pack, and the Head of
Underwriting sets the terms and approves the letter before anything goes to the broker. Scripts in `scripts/` do
every calculation and build every file, so no number is typed by hand. This may be the user's first time with Cowork,
so be welcoming, say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The broker's renewal information has arrived, about ninety days before the renewal date.
- The pack must reach the Head of Underwriting for a referral, and the terms must reach the broker by a set date.
- A claim reserve, a schedule or a guideline changed and the pack has to be produced again.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Quoting, rating or binding a price. The pack gives the guideline band and the choices, never a premium.
- Answering a carrier's or a broker's questionnaire, or a new business submission.
- Handling, reserving or settling a claim. The skill reads the loss run and the claims mail only.

## Quick start

```
User: "Help me put together my policy renewal pack"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/renewal-inputs/
3. Reads the policy and claims      renewal.py load, then renewal.py analyse
4. Highlights what changed          read the changes and the triggers in evidence.md
5. Lists underwriter questions      write narrative.json, renewal.py check --no-drafts
6. Drafts the renewal letter        letter and notes, renewal.py check, renewal.py build, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/underwriting-narrative; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/underwriting-narrative 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name underwriting-narrative 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/renewal-skill/`. The references are in `$D/references/`.
2. Check that `renewal.py`, `renewal_load.py`, `renewal_analyse.py`, `renewal_evidence.py`, `renewal_build.py`,
   `make_sample_files.py` and `cwkit.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"`
   works. If not, tell the user the skill is not fully installed and stop. Never improvise the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   policy and claims", "Highlights what changed", "Lists underwriter questions", "Drafts the renewal letter". Move
   each to in progress and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Insurance, the 1 January 2027 renewal of the Fourth Coffee
     property and liability policy. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the policy schedule and endorsements, the loss run, the underwriting
     guidelines and the broker's mail for this renewal, and show you what I find before I use it.
   Add one line under the question: Everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/renewal-inputs/

- Sample files: run `python3 working/renewal-skill/renewal.py sample --out working/renewal-inputs`. Tell the user
  these are 12 made-up sources that stand in for what a renewals specialist uses (the policy administration and
  claims systems, the underwriting standards library, the renewal folder, the risk engineering tracker, Outlook and
  Teams), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If Cowork asks"
  table. The user is the renewals specialist who took the account over from Bailey T.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/renewal-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found (files, and mail by sender and date)
  and ask them to confirm before you use it.

## Step 3: Read the policy and claims (task "Reads the policy and claims")

1. Run `python3 working/renewal-skill/renewal.py load --in working/renewal-inputs --work working/renewal-run`.
2. Tell the user in three to five short lines what you found: the insured, the policy and the renewal date, which
   file plays which part, the guidelines in force and anything set aside and why (a draft guideline, a duplicate, the
   guide to the sample files), and which advised sources are missing.
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - Two guideline versions both look in force: ask which governs, then re-run load with `--guidelines "<part of the
     file name>"`.
   - The insured or the renewal date is unclear: ask, then re-run load with `--insured "<name>"` or
     `--renewal-date YYYY-MM-DD`.
   - The Head of Underwriting's name, only if no file names one: pass it with `--decider "<name>"`. It goes in the
     approval block.
   If the schedule of sites or the loss run is missing (load ends with exit code 2), stop and say what is needed.
   Without guidelines the scripts use the defaults in `references/renewal-rules.md`: say so and ask the user to
   confirm them.
4. Run `python3 working/renewal-skill/renewal.py analyse --work working/renewal-run`. If it ends with exit code 2,
   stop, show what it printed and wait for the user.

## Step 4: Highlight what changed (task "Highlights what changed")

Read "Key figures", "What changed since last year" and "Referral triggers and evidence rules" in
`working/renewal-run/evidence.md`. Tell the user in one or two lines, for example: "Insured value is up 6.0%, one
site was added and one closed, and the loss ratio rose from 50.6% to 82.9%. 4 of 5 referral triggers are met, so the
Head of Underwriting sets the terms." The scripts have already ranked the items: conflicts and gaps that block the
terms first, then decisions, risks and passes.

## Step 5: List the underwriter questions (task "Lists underwriter questions")

1. Read `working/renewal-run/evidence.md` in full.
2. Copy `narrative_template.json` to `working/renewal-run/narrative.json` and fill the pack fields, following
   `references/writing-the-pack.md`: the headline, the summary, the seven pack sections, what, why and action for
   every finding, the status of each broker statement, five to nine questions for the underwriter, and last year's
   open items. In short:
   - Every number comes from evidence.md or analysis.json, never from mental arithmetic. Compute a new figure with
     Python if you need one.
   - Cite sources as [S1] or [S2, S5] and name the claim, endorsement, site, clause or message behind each fact.
   - Say plainly where sources disagree (the broker against the claims system). The claims system is the record for
     claims and the endorsements for the policy.
   - Keep each finding's id, title and status. Mark what the files do not show as unsupported and name who can
     confirm it.
   - Each question says what the files show, never the decision, and who decides or answers.
   - No claimant names, initials or injury details, and no other insured's name.
3. Run `python3 working/renewal-skill/renewal.py check --work working/renewal-run --no-drafts` and fix everything it
   lists.

## Step 6: Draft the renewal letter and save (task "Drafts the renewal letter")

1. In narrative.json, write the renewal letter to the broker (150 to 250 words, signed with the user's name and
   role), the covering note to the Head of Underwriting, the requests to colleagues, the manager note and the next
   steps, following `references/writing-the-pack.md`. The letter asks for what the files lack, states facts the
   broker should know, and says terms follow after approval. It never shows a price, a premium figure, a percentage
   or anything approved or agreed.
2. Run `python3 working/renewal-skill/renewal.py check --work working/renewal-run` and fix everything it lists.
3. Run:
   `python3 working/renewal-skill/renewal.py build --work working/renewal-run --out working/renewal-out --preparer "<user name and role>" --reviewer "<Head of Underwriting, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Renewals specialist"). The
   reviewer is the Head of Underwriting named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/renewal-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/renewal-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, what the Head of Underwriting must
   decide and by when, which file to open first (the workbook opens on its Summary sheet, the renewal pack is the
   document for the referral), and that the web page is the one to share with a manager. Offer one next step: when
   the user worked on their own data, offer to put the letter and the notes in their Outlook drafts (never sent), or
   to re-run the pack after a reserve or schedule change.

## Output

- **Renewal workbook (Excel).** Opens on a Summary sheet: what this is, key figures (loss ratio, referral triggers,
  insured value, items to resolve, the broker's date), the story, a chart of incurred claims against earned premium,
  what changed with status colours, the checks and how to read the workbook. Then What changed, Findings,
  Underwriter questions, Sites, Claims by year, Claims, Referral triggers, Broker statements, Timetable, Open items,
  Checks, Drafts (not sent) and Sources. Calculated cells keep their formulas.
- **Renewal pack (Word).** Key figures, the result in brief, the findings at a glance, then the sections of the pack
  standard in order (policy summary, changes since the last renewal highlighted, exposure, claims experience,
  referral triggers, questions for the underwriter, proposed terms without a price), open items, findings in detail,
  the unsent renewal letter and notes, how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** The result, the claims picture, what Cowork did step by step, the items for review,
  how to read the files, the KPI this work moves and a note the specialist can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never change a policy, a claim, a reserve, a schedule or a source file.
- Never send, post or submit anything. The renewal letter, the note to the Head of Underwriting and the requests are
  drafts. Offer Outlook drafts only when the user works on their own data, and never send them.
- Never quote, rate or bind a price. No price, premium figure or percentage goes in the letter before the Head of
  Underwriting approves the terms. The pack gives the guideline band and the choices.
- Use the guidelines in force on the renewal date. Set aside drafts and older versions and say which.
- Never invent a number, a reason, a date or a source. Mark a statement without evidence Unsupported and name who can
  confirm it. Where the broker and the records disagree, show both.
- Privacy: claimant names, initials, contact details and injury or health notes stay out of every output. Describe
  an injury claim as "a customer injury claim". Read only this insured's row of a renewals calendar and never name
  another insured.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed.
- The pack is a draft until the Head of Underwriting approves the terms. Say so.

## Example

**Request:** "Help me put together my policy renewal pack" with the sample files.

**Result** (check values for the sample, never copy them into a pack): Fourth Coffee, policy CPL-77310, renewing on
1 January 2027. The three-year loss ratio is 82.9% (905 incurred on 1,092 earned premium, policy years 2024 to
2026), and 87.5% after the reserve change of 17 November, against the broker's "about 63 percent". The broker calls
the Northfield fire settled at 190, but CL-2026-038 is open at 410 incurred (Conflict). Declared insured value is
65,690, up 6.0% on last year, but the schedule adds up to 66,550 because the closed Marketside cafe is still included
(Conflict), and two sites have no building value (Gap). 4 of 5 referral triggers are met. The Eastside roastery is
unsprinklered with a survey 33 months old at renewal (Gap), the statement of values is unsigned (Gap) and the
Northfield sprinkler upgrade has no certificate (Unsupported). Terms by Thursday 10 December are at risk. The draft
version 8 guidelines are set aside. The run gives 15 findings, 7 questions for the underwriter and an unsent letter
to Litware Brokers. With only the four files offered on the scenario page the skill still runs: it names the missing
advised sources and finds 13 findings.
````

## references/finding-sources.md

````markdown
# Finding the information for the renewal pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working folder,
and never upload, share, move or send anything.

## What an insurer uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Policy schedule and endorsements: cover summary, schedule of sites with values (the broker's statement of values), endorsements for the policy year | "schedule", "SOV", "statement of values", "endorsements", "policy summary", the policy number | Renewal folder in SharePoint or Teams Files, exported from the policy administration system | Required |
| 2 | Loss run with paid and outstanding amounts and premium by policy year | "loss run", "claims experience", "claims listing", "loss history" | Renewal folder, exported from the claims system | Required |
| 3 | Underwriting guidelines in force | "underwriting guidelines", "underwriting standards", "referral authority" | Underwriting standards library | Strongly advised (else the defaults in renewal-rules.md are used and stated) |
| 4 | Broker and client correspondence | Mail with the broker about the renewal, the policy number or the insured | Outlook | Strongly advised |
| 5 | Last year's renewal application | "renewal application", "proposal form", "submission" with last year's date | Renewal folder or document management system | Advised (the second comparator) |
| 6 | Last year's renewal pack | "renewal pack", "underwriting submission", "referral paper" | Renewal folder | Advised (open items and last year's loss ratio) |
| 7 | Risk improvement tracker and survey log | "risk improvement", "recommendations", "survey log" | Risk engineering site | Advised |
| 8 | Risk survey reports | "risk survey", "survey report" with the site name | Risk engineering report library | Optional |
| 9 | Claims handler updates after the valuation date | Mail from claims about the open claims | Outlook | Optional |
| 10 | Team channel messages | Handover, referral meeting, survey dates, guideline status | Teams | Optional |
| 11 | Renewals calendar | "renewals diary", "renewal calendar" | Renewals team site | Optional (read only this insured's row) |

## How to search

1. Fix the case first: the insured, the policy number and the renewal date. Ask once if the request does not say.
2. Files: use the Microsoft 365 search tool with the insured's name and the policy number, for example "Fourth Coffee
   schedule", "CPL-77310 endorsements", "Fourth Coffee loss run", "underwriting guidelines commercial property",
   "Fourth Coffee renewal application", "Fourth Coffee renewal pack". Prefer the newest file of each kind in the
   renewal folder. Note any draft or older version and set it aside.
3. Mail: find the broker's renewal mail and the replies since the renewal process started (about ninety days before
   the renewal date), and any claims update after the loss run's valuation date. Read each message in full.
4. Teams: read the renewals channel for the same window. Keep only messages about this renewal.
5. Download each file into working/renewal-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each mail as an .eml file when the mail tool allows it. Otherwise write one text file in
working/renewal-inputs/, broker-and-client-mail.txt, one block per message, with a "Subject:" line:

```
From: Riley N. <riley.n@litwareinc.com>
To: Bailey T. <bailey.t@contoso.com>
Sent: Tuesday 3 November 2026 09:14
Subject: Fourth Coffee, policy CPL-77310, renewal on 1 January 2027
<the message body, as written>
```

Team messages go in renewals-channel.txt, one line per message:

```
[Mon 16 Nov 2026 10:30] Christie Cline (Head of Underwriting): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the statements are tested word for word. Leave out
claimant details if a message holds them.

## If something is missing

| Missing | What to do |
|---|---|
| Schedule of sites | Stop. There is nothing to compare. Ask for the statement of values or the policy export. |
| Loss run | Stop. Ask for the claims system export with paid and outstanding amounts. |
| Premium by policy year | Carry on without a loss ratio, say so on the first page, and ask for it. |
| Guidelines in force | Use the defaults in renewal-rules.md, say so, and ask the user to confirm them. |
| Correspondence | Carry on. No statements are tested and the broker's date for terms is not known. |
| Last year's application or pack | Carry on. The comparator is the policy at inception, derived from the endorsements. |
| Head of Underwriting's name | Leave the approval name empty. The role is enough. |
````

## references/renewal-rules.md

````markdown
# Renewal rules the scripts apply

The scripts read the rules from the underwriting guidelines in force. When no guideline in force is found, they use
the defaults below and say so in the pack, in the checks and in the result card. Ask the user to confirm the defaults
or to supply the guidelines before the pack goes to the decider.

## Which guidelines apply

- Use the version that is in force on the renewal date. A document that says "draft", "for consultation" or "not in
  force" is set aside, and so is an older version when a newer one is in force. The pack names what was set aside
  and why, and shows what the draft would have changed so that nobody uses it by mistake.
- If two versions both look in force, stop and ask the user which one governs.

## Default rules (used only when the guidelines do not state them)

| Rule | Default | Where it is applied |
|---|---|---|
| Single-site limit without referral | 12,500 (US$ thousands) | Referral trigger |
| Three-year loss ratio trigger | above 65% | Referral trigger and pricing band |
| Large loss | a single claim above 250 incurred in the last three policy years | Referral trigger |
| Insured value movement | up more than 10% on the last application | Referral trigger |
| Unsprinklered site | above 5,000 | Referral trigger |
| Missing value | any included site with a blank building, contents or business interruption value | Referral trigger |
| Loss run age | valued no more than 90 days before the renewal date | Evidence rule |
| Survey age | every site above 5,000 surveyed within 24 months of the renewal date | Evidence rule |
| Statement of values | signed by the insured within 60 days of the renewal date | Evidence rule |
| Protection upgrades | count only with a completion certificate on file | Evidence rule |
| Pack date | 30 days before expiry | Timetable |
| Terms to the broker | 15 days before expiry, after approval | Timetable |

Pricing guidance by three-year loss ratio (defaults): up to 65% renew flat to plus 3 percent, above 65% and up to
85% plus 5 to plus 10 percent, above 85% refer for terms.

## Definitions

- Total insured value: building and improvements, plus contents and stock, plus business interruption, for every
  site included in the renewal. A closed site is excluded even if the schedule still marks it as included.
- Declared total: the total of the trading sites in the broker's schedule. The bridge from inception adds every
  endorsement's change in insured value to the value at inception and must reach the declared total.
- Three-year loss ratio: total incurred (paid plus outstanding reserve) for the last three policy years, including
  the expiring year to the valuation date, divided by the earned premium for the same years. Where the files give only
  annual premium, the scripts use it and say so.
- Reserve change after the valuation date: a change reported by the claims handler after the loss run was valued.
  The pack shows the loss ratio at the valuation date and, beside it, the ratio with the change.
- Repeat cause: two or more claims with the same cause at the same site in the loss run.
- Survey age: whole months from the last survey to the renewal date.

## Statements in broker and client mail

Each factual sentence from the broker or the client is tested against the records.

| Status | Use it when |
|---|---|
| Supported | The records show the same fact (an endorsement, the loss run, the bridge). |
| Partly supported | The records show part of it (an endorsement, but no certificate). |
| Unsupported | Nothing in the files shows it (a consultant's view with no report). |
| Conflict | The records show something different (open rather than settled, 82.9% rather than 63%). |
| Request | The broker or the client asks for something (a flat premium, a higher limit, a date). |
| Plan | The client describes a change that is not in the declared values yet. |

## Ranking the items for review

Items are ordered by severity (High when an item meets or hides a referral trigger, sets the price or puts the
timetable at risk), then by how directly the item decides the terms (the loss ratio and the claims behind it, then
exposure and the referral triggers, the timetable, evidence, requests and risk, then housekeeping), then by how much
it blocks a decision (conflicts and gaps, then decisions and risks, then unsupported and open items, then set aside
and passes), then by the value at stake.

## Privacy and confidentiality

- Claimant names, initials, contact details and injury or health notes are dropped when the files are read. The pack
  shows claim numbers, sites, causes, statuses and amounts only, and describes an injury claim as "a customer injury
  claim".
- The renewals calendar may list other insureds. Only this insured's row is read and no other insured is named.
- Nothing is sent. The renewal letter carries no price until the decider approves the terms.
````

## references/writing-the-pack.md

````markdown
# Writing narrative.json for the renewal pack

Start from `working/renewal-run/narrative_template.json` and save the result as `working/renewal-run/narrative.json`.
Fill it in two passes. In Step 5 write the pack: the headline, the summary, the sections, the findings, the
statements, the questions and the open items, then run `check --no-drafts`. In Step 6 write the letter, the note to
the decider, the requests, the manager note and the next steps, then run `check` without the option.
Read `evidence.md` in full first. It holds every fact you may use: the case and the dates, the key figures, each
finding with its facts and source locators, every broker and client statement with its test, the referral triggers
and evidence rules, what changed since last year, last year's open items, the timetable and the people.

## Rules

- Take every number from evidence.md. When you need a new figure (a difference, a share), compute it with Python and
  check it. Never do arithmetic in your head. The check fails any number that is not in the evidence.
- Amounts are US$ thousands. Write them as the evidence does ("410", "65,690") or as "US$410K" and "US$65.7M".
  Percentages keep one decimal ("82.9%").
- Put [S1] or [S2, S5] after each fact. Name the claim number, endorsement, site ID, clause or message that proves it.
- Keep each finding's id, title and status. Keep a statement's proposed status unless a fact in evidence.md shows it
  is wrong, and then say why in its comment.
- Never invent a reason, a date, a person or a document. If the files do not show something, say so and name who can
  confirm it (the owner given for the finding).
- Say plainly where sources disagree: the broker says one thing, the claims system another. Do not choose between
  them unless the evidence settles it (the claims system is the record for claims, the endorsements for the policy).
- Formal British English. Short sentences. Full stops rather than semicolons. No contractions. No adjectives such as
  "significant" without a number. No Markdown.
- Privacy: no claimant names or initials, no injury or health details, no other insured's name. Write "a customer
  injury claim at the Harbor Street cafe (CL-2026-017), open at 35".
- The pack is a draft for the decider. Never write that anything was sent, approved, agreed or bound. Write "for the
  Head of Underwriting to decide" rather than a decision.

## Fields

| Field | What to write |
|---|---|
| headline | One sentence: whether the renewal can be decided as asked, the figure that matters most, and who decides. |
| summary | Three sentences with citations: the claims position, the exposure position, and what must happen before terms. |
| sections.policy_summary | One paragraph: the policy, the period, the broker, the expiring premium, the limits and deductibles. |
| sections.changes | Two paragraphs: what changed since inception and last year's application (sites, values, protections, claims), then what the broker's schedule gets wrong. A one-sentence callout with the change that most needs attention. |
| sections.exposure | Two paragraphs: the sites and values, then the sites that need attention (missing values, unsprinklered, surveys). |
| sections.claims | Two paragraphs: the loss record by year and the three-year loss ratio, then the large, open and repeating claims. |
| sections.referral | One paragraph: which triggers are met and what that means for who decides. |
| sections.proposed_terms | Two paragraphs: the pricing guidance for the loss ratio (and after any reserve change), the broker's request, and what the decider must choose. Then two to five conditions the decider may attach (a survey, a certificate, corrected values). Never a premium figure. |
| findings[].what | Two to four sentences: what Cowork found, with numbers and citations. |
| findings[].why | One sentence: why it matters for the terms, the referral or the date. |
| findings[].action | One sentence: what should happen next and who does it. |
| statements[].status, comment | Keep or change the status. The comment is one sentence, only when you change it. |
| questions[] | Five to nine questions the underwriter must settle before terms, each with `answer` (what the files show, with citations), `who` (who decides or answers) and `sources`. |
| open_items[] | For each of last year's open items: status Closed or Carried forward, and a note of one sentence with a citation. |
| new_open_items[] | What must arrive before terms: item, owner, due date (ISO), status Open. |
| letter | The renewal letter to the broker, to stay unsent until the decider approves. See below. |
| note_to_decider | A short covering note to the Head of Underwriting that lists the decisions needed and by when. |
| requests[] | Short requests to colleagues (risk engineering, claims), as drafts. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |
| next_steps | Two or three steps to run the work for every renewal (the last asks the Copilot administrator for capacity). |

## The questions for the underwriter

Cover what the decider must settle, in this order when they apply: the basis for terms (the loss ratio at the
valuation date or after a reserve change), the large or open claims, the exposure the broker has not given (missing
values, closed sites), the sites that fail the evidence rules (surveys, certificates), the client's requests and plans,
and the timetable (what can go to the broker by its date). Each answer says what the files show, never the decision.

## The renewal letter (unsent)

- To the broker contact named in evidence.md. Subject with the insured, the policy number and the renewal date.
- Thank them for the submission, say the renewal is with the Head of Underwriting, and list what Contoso needs before
  terms can be confirmed, each with a date: a corrected schedule, the signed statement of values, missing values or
  lease terms, certificates, survey access, details of planned changes.
- State facts the broker should know without arguing them, such as "our claims system shows CL-2026-038 as open".
- Say terms will follow once they are approved, and by which date you aim to send them.
- No price, no premium figure, no percentage, no rating and nothing approved, agreed or promised. 150 to 250 words.
  Sign it with the user's name and role.

## Example (one finding and one question, from a different insured)

```json
{"id": "F2", "title": "The broker calls the warehouse flood settled at US$85K, but CL-2025-114 is open at US$160K incurred",
 "status": "Conflict",
 "what": "The loss run valued 30 September 2025 shows CL-2025-114 open with 160 incurred, of which 90 is reserved [S2]. The broker's mail of 6 October 2025 says it settled at 85 [S4]. The claims handler says 85 is the agreed stock loss only [S5].",
 "why": "At 160 the claim takes the three-year loss ratio above the referral trigger, so the broker's figure understates the case for the decider.",
 "action": "Ask the claims handler to confirm the open reserve before the referral meeting, and tell the broker the claims system shows the claim as open.",
 "owner": "Megan Bowen, Claims Handler", "confirm_with": "Megan Bowen, Claims Handler"}
```

```json
{"q": "Should terms rest on the loss ratio at the valuation date or after the reserve change?",
 "answer": "The guidelines use the loss run valued within 90 days, which gives 71.4% and a band of plus 5 to plus 10 percent [S2, S3]. With the reserve raised on 12 October 2025 the ratio is 88.0%, where the guidance is to refer for terms [S5].",
 "who": "Head of Underwriting", "sources": ["S2", "S3", "S5"]}
```

Then run `python3 working/renewal-skill/renewal.py check --work working/renewal-run` (with `--no-drafts` after the
first pass) and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/renewal.py, scripts/renewal_analyse.py, scripts/renewal_build.py, scripts/renewal_evidence.py, scripts/renewal_load.py

## What a good run on its sample files finds

1. The broker's mail of 3 November says the Northfield fire "settled at USD 190k and is closed", but the loss run shows CL-2026-038 open at 410 incurred (120 paid, 290 reserved). The claims handler says 190 is the agreed building repair only, and raised the reserve to 340 on 17 November (Conflict)
2. The three-year loss ratio is 82.9% (905 incurred on 1,092 earned premium, policy years 2024 to 2026), against the broker's "about 63 percent", which counts the fire at 190. It is above the 65% referral trigger and in the plus 5 to plus 10 percent band, and 87.5% (refer for terms) after the reserve change, while the broker asks for a flat renewal (Needs decision)
3. The closed Marketside cafe (S-12, removed by END-2605 from 30 September) is still marked as included, so the schedule adds up to 66,550 rather than the declared 65,690 (Conflict)
4. The Riverside warehouse (S-06) and the cold store annex (S-18) have no building value, which is a referral trigger. The 6.0% movement stays under the 10% trigger only on the values given: building values above 2,455 between them would take it past. Last year's pack carried the same open item (Gap)
5. The Eastside roastery (S-03) is unsprinklered at 6,000 (a referral trigger), its survey of 12 March 2024 will be 33 months old at renewal against a limit of 24, and the sprinklers committed to for 30 September 2026 in last year's application are not fitted (Gap)
6. The Northfield sprinkler upgrade rests on the client's word that a fire consultant "was happy with the new sprinklers". END-2606 updates the warranty, but the completion certificate asked for on 5 November has not arrived (Unsupported)
7. The statement of values is not signed, although the guidelines need it signed within 60 days of renewal (from Monday 2 November) (Gap)
8. Requests and plans for 2027 need a decision: a flat premium, a higher stock limit at Westgate, two new cafes in the first quarter and a roasting line at Lakeport, which is already at 10,400 of the 12,500 single-site limit (Needs decision)
9. Two storm claims hit the same roof section at the Lakeport roastery (CL-2024-006 and CL-2026-004, 70 in total), hidden in a record that is 45.3% without the fire, and the roof fixings recommendation RI-2024-03, due 31 March 2026, is still open (At risk)
10. Terms by the broker's date of Thursday 10 December are at risk: the Head of Underwriting is away from 2 to 4 December, the referral meeting is on Tuesday 8 December and the Eastside survey report would follow about Monday 14 December (At risk)
11. The 2027 guidelines (version 8) are a draft for consultation and are set aside, so version 7 applies. The draft would move the loss ratio trigger to 60% and fail two more surveys (Set aside)
12. Claimant initials and injury notes in the loss run and the claims handler's mail, and the other insureds in the renewals calendar, stay out of every output (Pass)

## What it gives back

- Renewal workbook: Opens on a one-page summary with claims against premium by year, what changed and the items to resolve before terms. Workbook.
- Renewal pack with changes highlighted: The pack in the order of the pack standard, with the underwriter questions, terms without a price and the unsent renewal letter draft. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
