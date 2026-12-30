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
