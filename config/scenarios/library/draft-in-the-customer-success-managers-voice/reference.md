# Packaged skill: draft-in-the-customer-success-managers-voice

Scenario page: "Help me re-engage at-risk users on our data platform" (Financial services; Customer success manager).

## SKILL.md

````markdown
---
name: draft-in-the-customer-success-managers-voice
description: |
  Re-engages at-risk users on a data platform for a customer success manager. Reads the week's usage signals,
  entitlements, service cases, customer feedback, contact history, approved content and the outreach rules, lists
  the users at risk with the reason for each, drafts a personal note to each eligible user in the manager's own
  voice with only approved content the user is entitled to, and tracks who came back after earlier outreach.
  Delivers an Excel workbook that opens on a visual summary, a Word account health summary with every draft (none
  sent) and a one-page web summary. Use when asked to "help me re-engage at-risk users on our data platform",
  "write the outreach for this signal", "list the users at risk in my book this week", "draft personal notes in my
  voice for the users at risk" or "who came back after our outreach". Do NOT use for marketing campaigns to many
  recipients, replies on pricing, contract terms or complaints, or sending and queueing messages.
metadata:
  category: writing
  icon: Mail
  version: "1.0.0"
---

# At-risk users and outreach

## Overview

This skill helps a customer success manager (CSM) at a data platform win back users whose use has fallen. Cowork
reads the usage data, lists the users at risk with the reason for each, drafts a personal note to each eligible user
in the CSM's own voice and tracks who came back after earlier outreach. The CSM stays in charge: they choose the
information, review and send every note themselves, and the head of customer success approves the account plans.
Scripts in `scripts/` apply every rule, do every calculation and build every file, so no number is typed by hand.
Cowork writes only the words: the drafts and the account health text. This may be the user's first time with Cowork,
so be welcoming, say what you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- The week's usage signals have arrived and the CSM wants a reviewed, personal note ready within two working days.
- The CSM asks for the outreach for one signal or one user. The pack still covers the book, and the reply leads
  with that draft.
- The head of customer success asks which accounts that renew soon have users at risk.
- Someone asks whether users came back after earlier notes.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Marketing campaigns to many recipients. They belong to marketing and its own approvals.
- Replies on pricing, discounts, contract terms or service complaints.
- Sending, scheduling or queueing messages, or changing CRM records. This skill only drafts.

## Quick start

```
User: "Help me re-engage at-risk users on our data platform"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/outreach-inputs/
3. Reads usage data           outreach.py load, answer what the files do not settle, outreach.py analyse
4. Lists users at risk        read the list, the holds and the accounts that need a plan
5. Drafts personal outreach   read evidence.md, write narrative.json, outreach.py check
6. Tracks who returns         outreach.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/draft-in-the-customer-success-managers-voice; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/draft-in-the-customer-success-managers-voice 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name draft-in-the-customer-success-managers-voice 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/outreach-skill/`. The references are in `$D/references/`.
2. Check that `outreach.py`, `outreach_load.py`, `outreach_analyse.py`, `outreach_build.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the rules or the calculations.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads usage
   data", "Lists users at risk", "Drafts personal outreach", "Tracks who returns". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Financial Services, one customer success manager's book on
     23 November 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this week's signal and usage export, the CRM export, service cases, the
     content library and recent customer success mail and Teams messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/outreach-inputs/

- Sample files: run `python3 working/outreach-skill/outreach.py sample --out working/outreach-inputs`. Tell the
  user these are 13 made-up sources that stand in for what a CSM draws on each week (the signal engine and usage
  warehouse, the service desk, the CRM, the content library with the playbook and the voice profile, the licensing
  system, the renewal tracker, the outreach standard, last week's review, account notes, Teams and Outlook), plus a
  guide that answers anything you would otherwise ask. The load step reads the guide's "If Cowork asks" answers.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/outreach-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose. The four files offered on the scenario page (usage and entitlements, service cases and
  feedback, client history and contacts, content and release notes) are enough for a run.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the usage data (task "Reads usage data")

1. Run `python3 working/outreach-skill/outreach.py load --in working/outreach-inputs --work working/outreach-run`.
2. Tell the user in three to five short lines what you found: whose book, the run date and the signal type, which
   file plays which part, what is missing and what that means (the lines that start with MISSING), and anything set
   aside and why (the guide, signals from another book or of another type).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions. The load
   names them after "ASK THE USER:".
   - `run_date`: ask which Monday the run is for and propose the date the load printed. Re-run load with
     `--run-date YYYY-MM-DD --run-id YYYY-MM-DD-01`.
   - `csm`: ask whose book to work. Re-run load with `--csm "<name>"`.
   - `signal_type`: ask which signal type to work. Re-run load with `--signal-type "<type>"`.
   - The head of customer success, only when no file names one: add `--head-cs "<name>"` to load.
   If load ends with exit code 2, the signal export or the CRM contacts are missing. Stop and say what is needed.
4. Run `python3 working/outreach-skill/outreach.py analyse --work working/outreach-run`. If it prints a line that
   starts with "GATE:", the book has no single voice profile or auto-draft is off. Say so in one line: the list, the
   account health and the tracking are still built, and no drafts are written.

## Step 4: List the users at risk (task "Lists users at risk")

The analysis applies the outreach rules in the playbook's order (eligibility, holds, skips, entitlement and approved
content), gives the reason for each user from the data, finds users the signals missed in the daily activity, rolls
each account up against its renewal date and ranks the list by renewal date, then severity. Tell the user in one or
two lines, for example: "20 users are at risk across 14 accounts. 9 can have a personal note today, 9 are held or
skipped by the rules, and 4 accounts that renew within 90 days need an account plan." Name the account to act on
first and say why in one sentence.

## Step 5: Draft the personal outreach (task "Drafts personal outreach")

1. Read `working/outreach-run/evidence.md` in full.
2. Write `working/outreach-run/narrative.json` from `narrative_template.json`, following
   `references/writing-outreach.md`. In short:
   - One draft for each signal in the template, in the order given, in the CSM's voice: the greeting, sign-off and
     signature exactly as the voice profile writes them, a phrase to use where it fits and never a phrase to avoid.
   - Open with the customer's own words, quoted exactly with their month, where there are any. Otherwise open with
     their role and what they use. Never present a drop in use as a failing.
   - One suggestion in the approved wording of one content item the user may receive, then the playbook's call to
     action and one closing question. Short means at most the word count in evidence.md. A user who asked for no
     calls is offered the guide.
   - Never mention prices, discounts, contracts, renewals, other users or clients, cases on other topics, health or
     personal circumstances, confidential comments or internal identifiers.
   - Then the account notes, the decisions for the head of customer success, the tracking paragraph, last week's
     open items, five to eight questions with suggested answers and sources, the headline, the summary and the note
     for a manager. Every number comes from evidence.md, never from mental arithmetic.
3. Run `python3 working/outreach-skill/outreach.py check --work working/outreach-run` and fix everything it lists.

## Step 6: Track who returns and save (task "Tracks who returns")

1. The analysis has measured who came back after earlier outreach: active again means three or more active days on
   the capability within 30 days of the signal, split by the outreach each user received. Tell the user in one line,
   for example "2 of 14 earlier users came back within 30 days, both after a personal note within two working days".
   With no daily activity in the files, say that the return cannot be measured yet and that every new note has a
   check date 30 days after its signal.
2. Run:
   `python3 working/outreach-skill/outreach.py build --work working/outreach-run --out working/outreach-out --preparer "<user name>" --source-choice "<the sample files, files you chose, or a search of your Microsoft 365>"`
   The preparer is the signed-in user's name from their profile, else "Customer success manager". Add
   `--reviewer "<name>"` only when the user names the head of customer success who approves the account plans.
3. Publish the three files in working/outreach-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
4. Show the result card: pass `working/outreach-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
5. Under the card, write no more than 120 words: the result in one sentence, the account to act on first, how many
   drafts wait for review and by when, which file to open first (the workbook opens on its Summary sheet) and that
   the web page is the one to share with a manager. Offer one next step, such as placing the drafts in the user's
   Outlook drafts folder when they work on their own data (only after they say yes, and never sent), or shortening a
   draft.
6. When the user asks to change a draft (shorter, another approved item, a different opening), edit it in
   narrative.json, run check and build again, and publish the new files with " v2" before the extension.

## Output

- **At-risk users workbook (Excel).** Opens on a Summary sheet: key figures, the story of the week, a chart of the
  users at risk by how soon their account renews, the users to work first with their status, the checks and how to
  read the workbook. Then At-risk users (every user with the reason, the rule that applies and the next step),
  Findings, Account health, Who returns, Weekly use, Content, Draft checks, Checks, Questions and open items, Drafts
  (not sent) and Sources.
- **Account health summary (Word).** Key figures, the result in brief, the findings at a glance, the accounts to act
  on first, every user at risk with the reason and the next step, who came back after earlier outreach, the decisions
  for the head of customer success, findings in detail, questions to expect, open items, every draft (not sent), how
  the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, what Cowork did
  step by step, the items for review, how to read the files, the KPI this work moves and a note the CSM can send to
  their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, schedule or queue a message, never change a CRM record, a case or a source file, and never
  post anything.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Drafts are drafts. Place them in the user's Outlook drafts folder only when the user asks, and only from their own
  data.
- Apply the outreach rules as the files state them. Write no note for a user who is held or skipped, and say when
  the hold lifts.
- Use only approved content that is still valid and that the user's plan and region include. Never suggest a
  capability the user is not entitled to, and never use content that is expired or still in review.
- Never quote a comment marked confidential, never repeat a personal circumstance (write only that an absence is
  recorded), and never mention other users or clients in a note.
- Never invent a number, a reason or a source. Mark a claim the files do not support, such as a CRM health note,
  and name who can confirm it.
- No prices, discounts, contract terms or roadmap dates in any note.
- The CSM reviews and sends every note, and the head of customer success approves the account plans. Say so.

## Example

**Request:** "Help me re-engage at-risk users on our data platform" with the sample files.

**Result** (check values for the sample, never copy them into a pack): on Monday 23 November 2026, Maya T.'s book has
20 users at risk across 14 accounts: 18 with a Low Adoption signal and 2 found in the daily activity (Lin W. never
logged in, and Ruth P. stopped using dashboards after the Workspace change). One more user is set aside because an
absence is recorded. Nine personal drafts are ready, each opening with the customer's own words. Nine signals are
held, skipped or not eligible, for example Lena S. (open export case), Tess O. (do-not-contact), Leo P. (no approved
dashboards content: AC-501 and AC-502 expired, AC-503 still in review) and Mia T. (a campaign on 3 November, and the
confidential call note is never quoted). Four accounts that renew within 90 days need an account plan by Friday 27
November 2026. The CRM calls Blue Yonder Airlines fully adopted, which usage does not support, and Northwind Traders
renews on 29 January 2027 in the tracker but on 26 February 2027 in the CRM. Of 14 users flagged in September and
October, 2 were active again within 30 days, both after a personal note within two working days. With only the four
files from the scenario page, the run finds 18 users at risk, 9 drafts and 3 account plans.
````

## references/finding-sources.md

````markdown
# Finding the information for the at-risk users and outreach pack

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large company uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Signal and usage export: this week's open signals, active days by user and capability for 30 and 90 days, entitlements by user (plan, region, capabilities), and daily activity where the warehouse provides it | "usage and entitlements", "adoption signals", "health signals", "product usage export" | Customer success team folder, exported every morning from the signal engine or the product analytics warehouse | Required |
| 2 | CRM export: contacts with their preferences, accounts with renewal dates, do-not-contact and escalation flags, contact history for 90 days and the outreach queue | "client history and contacts", "CRM export", "accounts and contacts", "outreach queue" | CRM report saved to the team folder | Required |
| 3 | Content library, release notes, playbook, eligibility rules and the customer success manager's voice profile | "approved content", "release notes", "playbook", "voice profile", "messaging library" | Customer Success Enablement site | Required (no voice profile, no drafts) |
| 4 | Service cases and the voice of the customer: open and closed cases with their capability, and dated comments from surveys, calls and reviews with a confidential flag | "service cases", "support tickets", "feedback", "survey comments", "VoC" | Service desk and survey tool exports | Strongly advised (holds and the customer's own words) |
| 5 | Licensing register: plans, plan changes and seat assignments | "licensing", "entitlement register", "subscriptions", "seats" | Licensing or subscription system export | Advised |
| 6 | Renewal tracker | "renewal tracker", "renewals Q4", "renewal pipeline" | Sales operations site | Advised (renewal dates are checked against the CRM) |
| 7 | Outreach policy with numbered clauses | "outreach standard", "client contact policy", "customer success standard" | Policy library | Advised (else the playbook's rules and the stated defaults apply) |
| 8 | Last week's at-risk review with its open items | "at-risk review", "weekly review" | Team folder | Optional |
| 9 | Account notes from calls and reviews | "account notes", "call notes", "meeting notes" | OneNote or Word in the team folder | Optional |
| 10 | Customer success channel messages | Content changes, renewal dates, account plans, releases | Teams | Optional |
| 11 | Mail about content, renewals and account plans | From Enablement, account executives and the head of customer success | Outlook | Optional |

## How to search

1. Fix the window first: the run date (usually today, a Monday) and the 90 days before it.
2. Files: use the Microsoft 365 search tool with words from the "Usual names" column and the month, for example
   "usage and entitlements November 2026", "client history and contacts", "approved content playbook voice
   profile", "service cases feedback November 2026", "renewal tracker Q4 2026", "outreach standard", "at-risk
   review". Prefer the newest file of each kind in the team folder. Ignore personal copies and drafts unless nothing
   else exists, and then say so.
3. Mail: search for messages in the window about approved content, renewal dates, account plans and the users or
   accounts in the signals. Read each message in full.
4. Teams: read the customer success channel for the same window. Keep only messages about content, releases,
   renewals, accounts and account plans.
5. Download each file into working/outreach-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Write one text file for mail and one for Teams messages in working/outreach-inputs/.

customer-success-mail.txt, one block per message:

```
From: Lee Gu <lee.gu@contoso.com>
Sent: Thursday, 19 November 2026 14:15
To: Maya T.
Subject: Northwind Traders renewal date
<the message body, as written>
```

customer-success-channel.txt, one line per message:

```
[Thu 19 Nov 2026 14:15] Lee Gu (Account Executive, EMEA): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the pack quotes it and dates each fact from it.

## If something is missing

| Missing | What to do |
|---|---|
| Signal and usage export | Stop. There is nothing to work from. Ask for it. |
| CRM contacts | Stop. Without contacts, preferences and history no rule can be applied. Ask for the export. |
| Voice profile, or auto-draft switched off | Carry on with the list, the account health and the tracking, write no drafts, and say why. |
| Content library | Carry on, write no drafts (no approved content), and say so. |
| Service cases and feedback | Carry on, say that holds for open cases were not checked, and open drafts with the user's role and use. |
| Licensing register or renewal tracker | Use the CRM alone and say the dates and plans were not cross-checked. |
| Daily activity | Use the 30 and 90-day summary, and say that users the signals missed and the return within 30 days cannot be measured. |
| Outreach policy | Use the playbook's eligibility rules, or the stated defaults, and say which. |
````

## references/writing-outreach.md

````markdown
# Writing narrative.json: the drafts and the account health text

Start from `working/outreach-run/narrative_template.json` and save the result as `working/outreach-run/narrative.json`.
Read `evidence.md` in full first. It lists, for every draft to write, the user, the signal, the reasons, the
playbook entry, the approved content the user may receive, the customer's own words and what must not be said.

The quickest way is a short Python script that loads the template, fills in your wording and saves the file. Never do
arithmetic in your head: every number comes from `evidence.md` or `analysis.json`.

## The drafts (one per signal in the template, in the order given)

Apply the voice profile in this order: declared voice, learned tone, greeting, sign-off, phrases to use and avoid,
signature. Where the profile and the customer's guidance pull apart, the customer's guidance wins (a chatty voice and
a user who asked for short emails gives a short email).

Shape of every body, as plain text with a blank line between paragraphs:

```
<greeting with the first name, exactly as the profile writes it>

<opening paragraph>

<suggestion paragraph, ending with one clear question>

<sign-off, exactly as the profile writes it>
<signature, exactly as the profile writes it>
```

- Opening: when the user has their own words on file, open with them, quoted exactly between curly quotes, with the
  month they said them ("In July you told us, “I still have to rebuild the same filters every time I export.”").
  Otherwise open with their role and what they use. Mention what was noticed in one neutral clause at most. Never
  present a drop in use as a failing, and never use internal words such as signal, at risk, low adoption or churn.
- Suggestion: one suggestion only, in the approved wording of ONE content item from the user's allowed list, copied
  exactly as a full sentence. Put its identifier in `content_ids`. Then offer the playbook's call to action for the
  capability (a walkthrough, a how-to guide or the bulk load guide) and end with one clear question.
- Use a phrase from the profile's "phrases to use" where it fits. Never use a phrase to avoid.
- Length: count the words between the greeting and the sign-off. Short means at most the number in evidence.md
  (79 in the sample). Standard means 80 to 150 words.
- A user who asked for no calls gets no call, meeting or walkthrough: offer the guide.
- Refer to the user's own closed case only by what the case record says ("your case about Monday exports was closed
  on 21 October"). Never claim a fix the record does not state, and never mention an open case on another topic.
- Never mention prices, discounts, contracts, renewals, invoices, licences or roadmap dates, other users or other
  clients, health, leave or personal circumstances, confidential comments, or internal identifiers (S-, SC-, D-,
  AC- numbers). At most one link, and none is needed.
- Subject: specific to the suggestion, under 60 characters, no phrase to avoid.

Example (a different company, a user who asked for short emails):

```json
{"signal": "S-901", "user": "Sam R.", "to": "sam.r@fabrikam.com",
 "subject": "One place for your team's reports",
 "body": "Hello Sam,\n\nIn May you told us, “Our reports end up scattered across folders.”\n\nReport folders keep each team's views together. A short guide shows the steps. Shall I send it this week?\n\nBest regards,\nKai L., Customer Success Manager, Fabrikam Data",
 "content_ids": ["RC-12"], "opens_with": "own words", "angle": "Show team folders"}
```

## The account health text

| Field | Content |
|---|---|
| headline | One sentence: how many users are at risk, how many drafts are ready, and the account that needs attention first and why. |
| summary | Two to four short sentences with [S#] citations, about 80 words in all so that the first page of the summary holds the chart: the drafts and what holds the rest, the accounts that need a plan, what the files contradict, and the return rate. |
| accounts[].note | Two or three sentences for each account in the template, soonest renewal first: the renewal, who is at risk and why, and what should happen this week, with [S#] after each fact. |
| decisions[].text | One or two sentences for each decision: what the head of customer success is asked to decide, by when, and the facts that matter most. |
| tracking | Three or four sentences: who came back after earlier outreach and what they had in common, open windows worth watching, and when this week's notes will be checked. Say plainly when numbers are small. |
| open_items[] | Each of last week's items: status "Closed" or "Still open" and one sentence on what happened, from the facts in evidence.md. |
| questions[] | Three to eight questions the head of customer success is likely to ask, each with a suggested answer from the evidence and its sources. Cover the account plans, any claim the files do not support, conflicting dates, held users, late signals and the return rate. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the Microsoft 365 tenant and nothing was sent, and a plain request for more Cowork capacity. Never turn time saved into money. |

## Rules for all text

- Formal British English, full sentences, no contractions, no semicolons, no Markdown or HTML.
- Dates like "Friday 27 November 2026". Money as US$ with thousands or millions as stated.
- Cite sources as [S1] or [S2, S5]. Use only source ids listed in evidence.md.
- Never invent a number, a reason or a source. Say what the files do not settle and who can confirm it.
- Personal circumstances are never repeated: write "an absence is recorded" and nothing more.
- Confidential feedback is never quoted. It may be referred to internally as a confidential note.
- Nothing has been sent, approved or changed: drafts are drafts.

Then run `python3 working/outreach-skill/outreach.py check --work working/outreach-run` and fix everything it lists.
````

## Its scripts (6): scripts/cwkit.py, scripts/make_sample_files.py, scripts/outreach.py, scripts/outreach_analyse.py, scripts/outreach_build.py, scripts/outreach_load.py

## What a good run on its sample files finds

1. Four accounts renew within 90 days with two or more users at risk and need an account plan approved by the head of customer success by Friday 27 November 2026: Blue Yonder Airlines, Fabrikam, Northwind Traders and Woodgrove Bank (Needs decision)
2. The CRM calls Blue Yonder Airlines Green, "fully adopted, all four users active", but Hugo V. and Dara L. have Low Adoption signals, Lin W. has not logged in since the seat was assigned on 5 October and case SC-7740 questions the seat count. The account renews in 46 days (Unsupported)
3. Ivy C.'s signal is on the screening tool, which Tailspin Toys' Standard plan has not included since 1 October. Access stayed on until 6 November, and the account renews on 18 December (Needs decision)
4. Jude F.'s signal of 18 November was due on 20 November. Draft D-2287 for Raf D. has waited in review since 16 November, and that signal is now outside the 7-day window (Late)
5. Woodgrove Bank's active days rose 46% because two new analysts started on 2 November, while the four long-standing users' active days fell 32%. Ruth P. has not used dashboards since 30 October and no signal was raised (At risk)
6. Northwind Traders renews on 26 February 2027 in the CRM but on 29 January 2027 in the renewal tracker after co-terming. The earlier date is used, which brings the account inside 90 days (Conflict)
7. Version trap: AC-501 expired on 31 October and AC-502 on 30 June, and the new wording AC-503 still awaits compliance approval, so Leo P. (Adventure Works, dashboards) gets no draft (Hold)
8. Mia T.'s call note of 20 October is marked confidential and is never quoted. The user is on hold anyway: a screening campaign went out on 3 November, so the next note can go from 3 December (Hold)
9. The rules hold or skip six more signals: Lena S. (open export case SC-7714), Tess O. (account flagged do-not-contact), Kai N. (draft D-2291 waiting, and it uses AC-301, which does not cover APAC), Sana M. (contacted on 13 November), Raf D. (signal older than 7 days) and Nina G. (renewal closed) (Hold, with a warning on D-2291)
10. The account notes record the reason for Uma R.'s absence. The detail is withheld everywhere and the user is set aside rather than contacted (Set aside, privacy check passes)
11. Nine drafts in Maya T.'s voice, each opening with the customer's own words and using one approved, valid item the user is entitled to. Noah B., Zara K. and Omar H. get short notes as they asked, Zara K. is offered a guide rather than a call, and Ava R. gets AC-101 because AC-102 is not on the Standard plan (Draft ready, every draft check passes)
12. Of 14 users flagged from 8 September to 21 October, 2 were active again within 30 days, both after a personal note within two working days. None of the 3 who received only a campaign and none of the 8 who received no note came back (Info)

## What it gives back

- At-risk user list with reasons: Opens on a one-page summary with the users at risk by renewal window, the reason for each and what happens next. Workbook.
- Personalised outreach drafts (unsent): One note per eligible user in the manager's voice, opening with the customer's own words and using only approved content. Email drafts in the document and the workbook.
- Account health summary: The accounts to act on first, the decisions for the head of customer success and who came back after earlier outreach. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
