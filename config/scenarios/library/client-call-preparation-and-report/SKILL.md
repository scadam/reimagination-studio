---
name: client-call-preparation-and-report
description: |
  Prepares a relationship manager for one client call and handles the follow-up. Reads the CRM record, the lending
  system exposure, service cases, the last call report, client mail and Teams, reconciles them in the bank's source
  order, tracks every open next step against the five-business-day rule, and writes a one-page call brief in which
  every line cites its source, with follow-up drafts and proposed CRM changes for approval. After the call it turns
  the approved notes into the call report and the client follow-up. Delivers an Excel next-step tracker that opens
  on a visual summary, a Word call brief and a one-page web summary. Use when asked to "help me prepare for client
  calls and handle the follow-up", "prepare me for this client call and handle the follow-through", "pull the
  account history and reconcile it with email, Teams, KYC and prior call notes", "write the call report and the
  follow-up from my meeting notes" or "which next steps for this client have stalled". Do NOT use for a periodic
  KYC review, a credit application or a pipeline review across a whole portfolio, and never to send mail or change
  a CRM record.
metadata:
  category: sales
  icon: Handshake
  version: "1.0.0"
---

# Client call preparation and follow-up

## Overview

This skill helps a relationship manager in commercial banking prepare for one client call and follow it through.
Cowork reads the account, finds the context, drafts the one-page brief and drafts the follow-ups that move every
stalled next step. The relationship manager stays in charge: they choose the information, approve each draft and
each CRM change one at a time, and the head of commercial banking decides anything sensitive, such as what may be
said about a renewal. Scripts in `scripts/` do every calculation and build every file, so no figure is typed by
hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why in one
sentence at each step, and keep messages short.

## When to use

- A client call is in the calendar and the relationship manager wants a brief with sources before it.
- Next steps from earlier calls have stalled and need an owner, a date and a chaser.
- A relationship has just changed hands and the new relationship manager needs the full picture.
- The call has happened and the approved notes must become the call report, the client follow-up and the CRM
  changes.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A periodic KYC review or a refresh of the client file.
- A credit application, a limit increase or pricing approval. Those follow the credit process.
- A pipeline review across a whole portfolio. This skill handles one client and one meeting at a time.

## Quick start

```
User: "Help me prepare for client calls and handle the follow-up"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/ccp-inputs/
3. Reads the account        ccp.py load
4. Finds the context        ccp.py analyse, then report the next steps that wait
5. Drafts the brief         read evidence.md, write narrative.json, ccp.py check
6. Drafts follow-ups        ccp.py build, publish three files, show the result card
After the call: add the approved notes, run load, analyse, check and build again for the call report
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/client-call-preparation-and-report; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/client-call-preparation-and-report 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name client-call-preparation-and-report 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/ccp-skill/`. The references are in `$D/references/`.
2. Check that `ccp.py`, `ccp_load.py`, `ccp_analyse.py`, `ccp_build.py`, `ccp_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not,
   tell the user the skill is not fully installed and stop. Never improvise the calculations.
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
   - "Use the sample files": made-up data for Contoso Financial Services, a client call on 1 December 2026. Your own
     files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the client's CRM record and exposure report, the last call report,
     recent client mail and Teams messages, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/ccp-inputs/

- Sample files: run `python3 working/ccp-skill/ccp.py sample --out working/ccp-inputs`. Tell the user these are 12
  made-up sources that stand in for what a relationship manager uses before a call (the CRM, the lending, credit and
  KYC systems, loan servicing, the client folder, Outlook, Teams, the calendar and the call standard), plus a guide
  that answers anything you would otherwise ask. In the sample, the user is Isaiah L., who took over Wide World
  Importers on 23 November. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/ccp-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Find the meeting first, then the sources for that one client.
  Show the user what you found and ask them to confirm before you use it. If the Dynamics 365 Sales plugin is
  connected, you may read the account, contacts, activities and opportunities from it, read only.

## Step 3: Reads the account (task "Reads the account")

1. Run `python3 working/ccp-skill/ccp.py load --in working/ccp-inputs --work working/ccp-run`. With the user's own
   files, add `--as-of <today, YYYY-MM-DD>` so that business days count to today. With the Contoso sample files
   (Wide World Importers), leave it out: the scripts then count to the newest export in the files.
2. Tell the user in three to five short lines what you found: the client and the meeting, who attends, which file
   plays which part, the relationship manager (and any handover), and anything set aside and why (a draft memo, a
   guide file).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The client name matches more than one account: list them and ask which, then re-run load with `--client`.
   - No meeting found, no meeting time, or the purpose is marked "inferred": ask, then re-run load with
     `--meeting "2026-12-01 10:00"` and `--purpose "<purpose>"`.
   - Client attendees, or the preparation and close-out deadlines, when neither the invitation nor the request
     gives them: `--attendees "Jordan P., Sam T."`, `--prep-deadline`, `--closeout-deadline`.
   If load ends with exit code 2, a required source is missing (the CRM record). Stop and say what is needed.

## Step 4: Finds the context (task "Finds the context")

1. Run `python3 working/ccp-skill/ccp.py analyse --work working/ccp-run`.
2. It merges the last call's actions, open CRM tasks and opportunity next steps, client requests in mail and chat,
   commitments made by the bank, open service cases, the credit checklist and expired KYC documents into one ranked list
   of next steps, counts business days against the call rules and reconciles the sources. Tell the user in one or
   two lines, for example: "11 next steps are open and 6 have waited more than five business days. The client has
   waited 38 business days for the euro pricing, and the CRM shows that opportunity as lost."

## Step 5: Drafts the brief (task "Drafts the brief")

1. Read `working/ccp-run/evidence.md` in full.
2. Write `working/ccp-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never from memory.
   - Every brief line, finding and answer cites its sources ([S3]). Client drafts carry no source tags or internal
     references.
   - The brief fits on one page: short lines, three or four points to raise, three or four questions to ask.
   - Nothing on the do-not-raise list appears anywhere: undisclosed credit decisions or terms, figures from a draft,
     another client's name or deal, health or family details about client staff.
   - Keep the finding statuses the analysis set. Where sources disagree, give both values with their dates.
   - Write four to eight questions the client is likely to ask, with suggested answers inside the call rules.
3. Run `python3 working/ccp-skill/ccp.py check --work working/ccp-run` and fix everything it lists.

## Step 6: Drafts follow-ups and save (task "Drafts follow-ups")

1. Run:
   `python3 working/ccp-skill/ccp.py build --work working/ccp-run --out working/ccp-out --preparer "<user name and role>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Relationship manager").
2. Publish the three files in working/ccp-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/ccp-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: the result in one sentence, the item that needs the user today,
   which file to open first (the call brief for the meeting, the workbook for the tracker) and that the web page is
   the one to share with a manager. Offer one next step: on the user's own data, to put the approved drafts in
   their Outlook drafts folder one at a time (never sent), or to write the call report once the call has happened.

## After the call

1. Ask for the relationship manager's approved notes (a file, or text they paste). Never write a call report from
   the calendar, the brief or memory, and use a transcript only when the client consented to the recording. With the
   sample files, run `python3 working/ccp-skill/ccp.py sample-notes --out working/ccp-inputs`.
2. Save pasted notes as `working/ccp-inputs/approved-call-notes.txt`: a title line "Approved call notes: <client>",
   a line such as "Tuesday 1 December 2026, 10:00 to 11:05. Notes approved by Isaiah L. on 1 December 2026.", a line
   "Attendees: ...", then one numbered point per topic ("4. Documents. Jordan P. will send ...").
3. Run load, analyse, check and build again into a new run folder (`working/ccp-run-2`, `working/ccp-out-2`). The
   template now asks for `call_report`, `followup_email` and `internal_drafts` in place of the brief and the
   findings. Quote amounts and dates exactly as noted, and write "Not stated" where the notes give no owner or
   date. The checks say whether the dates agreed on the call still meet the renewal paper date: say so in the
   headline when they do not, and draft a note to the credit analyst.
4. Show the call report, the follow-up with its exact recipients and each proposed CRM change, and take each
   approval separately. Apply nothing yourself. On the user's own data, create an Outlook draft only for an email
   the user approved, and never send it.

## Output

- **Next-step tracker (Excel).** Opens on a Summary sheet: key figures, the story, a chart of how long each open
  next step has waited against the five-day mark, the next steps with their status, the checks and how to read the
  workbook. Then Next steps (the tracker, ranked, with the follow-up that moves each step), Findings, Call brief,
  Exposure (with the revolving line's use over time), Account history, Opportunities, Service cases, Proposed CRM
  changes, Sector news, Checks, Questions and open items, Drafts (not sent) and Sources.
- **Call brief (Word).** Page 1 holds the key figures and the result in brief. Page 2 is the one-page call brief to
  take into the meeting (objective, what we know with a source on every line, what to raise, questions to ask, do
  not raise). Then the chart of waiting next steps, the findings at a glance, the next steps, the CRM changes to
  approve, what the call report will need, findings in detail, questions to expect, the follow-up drafts (not
  sent), how the pack was prepared, sources and approval. After the call, page 2 is the call report and the pack
  holds the client follow-up and the internal drafts.
- **What Cowork did (web page).** The run on one page, to share with a manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send, post or forward a message, never change a CRM record or a source file, and never contact
  the client. Drafts stay drafts until the relationship manager sends them.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Never mention a credit decision, proposed limit, margin or pricing that the client has not been told in writing,
  and never use figures from a draft or unapproved document.
- Never name another client or repeat its figures. Never repeat health or family details about client staff, and
  refer to client staff by first name and initial.
- Never invent a figure, a commitment, a date or an attendee. Write "Not stated" or "Not available" and name who
  can confirm it.
- Exposure comes from the lending system. Where sources disagree, show both values with their dates rather than
  choosing one silently.
- If the client cannot be matched to one CRM record, stop and ask rather than merge two histories.
- The relationship manager approves every draft and every CRM change, one at a time. The head of commercial
  banking decides escalations and anything said about a renewal before the credit committee.

## Example

**Request:** "Help me prepare for client calls and handle the follow-up" with the sample files.

**Result** (check values for the sample, never copy them into a pack): Wide World Importers owes US$15.18M of
US$19.75M in limits (76.8%), but the revolving line is 91.4% used, peaked at 97.6% on 30 October and matures on 29
January 2027, 59 days after the call. The CRM still shows US$13.98M from 31 August. Of 11 open next steps, 6 are
late: the euro forward pricing promised for 2 October is 38 business days late while the CRM shows that
opportunity closed lost, and the letter of credit discrepancy WWI-4471 has had no client update since 9 November.
The renewal paper is due on 3 December without the Q3 management information and with the beneficial ownership
certification expired. Sam T.'s question on renewal terms needs Joni S.'s decision. The draft memo, another
client's deal and a health detail are kept out. Six follow-ups and nine CRM changes wait for approval.
