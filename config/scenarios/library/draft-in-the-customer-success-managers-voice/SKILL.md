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
