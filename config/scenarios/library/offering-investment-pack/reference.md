# Packaged skill: offering-investment-pack

Scenario page: "Help me align my practice pipeline with our accounts" (Technology and IT services; Client account lead and practice lead).

## SKILL.md

````markdown
---
name: offering-investment-pack
description: |
  Prepares the quarterly practice-to-pipeline alignment review for a client account lead and practice lead.
  Reconciles the CRM pipeline export to its report header, maps every open opportunity to one demand theme, matches
  the best offering in the catalog with its readiness evidence, flags demand with no offering, offerings on retiring
  or preview platforms, investment requests with no demand and account plans that miss the offerings in play, and
  drafts the offering recommendations per opportunity, the account plan updates and a board summary with no client
  names. Delivers an Excel workbook that opens on a visual summary, a Word alignment report and a one-page web
  summary. Use when asked to "help me align my practice pipeline with our accounts", "where is client demand this
  quarter, and are we building for it", "match this quarter's pipeline to our offering catalog", "which offerings
  should we build next" or "which account plans miss the offerings in our pipeline". Do NOT use for a sales
  forecast, a hygiene review of one account's CRM records, or messages to clients.
metadata:
  category: analysis
  icon: Handshake
  version: "1.0.0"
---

# Practice-to-pipeline alignment review

## Overview

This skill helps a client account lead and practice lead see where client demand sits in the open pipeline and
whether the practice is building for it. Cowork reads the pipeline, matches the offerings, flags the gaps and drafts
the recommendations. The user stays in charge: they choose the information, the practice analyst confirms the
themes, the platform alliance architect confirms the platform calls and the market unit lead decides at the
investment board. Scripts in `scripts/` do every calculation and build every file, so no number, call or date is
typed by hand. This may be the user's first time with Cowork, so be welcoming, say what you are about to do and why
in one sentence at each step, and keep messages short.

## When to use

- The quarterly investment board is coming and the practice needs its alignment review.
- A practice lead asks whether the offerings in build match what clients are buying.
- A lifecycle notice may leave an offering on a retiring platform, or a request asks for money to build.
- Account leads need to know which offerings their plans miss.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- A sales forecast or a commit call. This skill reads the pipeline as it stands at the cutoff.
- A data hygiene review of one account's CRM records, or changes to CRM records.
- Messages or proposals to clients.
- Several practices in one run. Run the review once for each commissioned practice.

## Quick start

```
User: "Help me align my practice pipeline with our accounts"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/oip-inputs/
3. Reads the pipeline          oip.py load, then oip.py analyse
4. Matches the offerings       themes and offerings, map anything unmapped
5. Flags the gaps              read evidence.md, write narrative.json, oip.py check
6. Drafts recommendations      oip.py build, publish three files, show the result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/offering-investment-pack; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/offering-investment-pack 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name offering-investment-pack 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/oip-skill/`. The references are in `$D/references/`.
2. Check that `oip.py`, `oip_load.py`, `oip_analyse.py`, `oip_build.py`, `oip_common.py`, `cwkit.py` and
   `make_sample_files.py` are present and that `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If
   not, tell the user the skill is not fully installed and stop. Never improvise the analysis.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads the
   pipeline", "Matches the offerings", "Flags the gaps", "Drafts recommendations". Move each to in progress and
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
   - "Use the sample files": made-up data for Contoso Digital Services, a fictional IT services firm, fourth
     quarter of 2026. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for the latest CRM pipeline export, the offering catalog, account plans,
     win and loss notes, investment requests and platform notices, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions, read
   only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/oip-inputs/

- Sample files: run `python3 working/oip-skill/oip.py sample --out working/oip-inputs`. Tell the user these are 11
  made-up sources that stand in for what a practice lead uses before the investment board (the CRM export and an
  earlier trial export, the offering catalog with its review references, account plans, win and loss notes,
  investment requests, last quarter's review, the planning standard, Outlook and Teams), plus a guide that answers
  anything you would otherwise ask. Use the answers in the guide's "If Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/oip-inputs/. Zip files
  are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond what
  the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.
- If the commission sets a credit limit, keep the run lean: one load, one analyse, one narrative, one build. If the
  run cannot finish inside the limit, save what is complete and say what is left.

## Step 3: Read the pipeline (task "Reads the pipeline")

1. Run `python3 working/oip-skill/oip.py load --in working/oip-inputs --work working/oip-run`.
2. Tell the user in three to five short lines what you found: the practice, the review period, the board date and
   the cutoff, which file plays which part, and anything set aside and why (an earlier or trial export, a draft, the
   guide).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - No board date, cutoff, review period or population: ask, then re-run load with `--board-date YYYY-MM-DD`,
     `--cutoff YYYY-MM-DD`, `--period "<text>"` or `--population "<practice. Market units ... Stages ... to ...>"`.
   - The market unit lead's name, only if no file names one. It goes in the approval block (`--reviewer` at build).
   If the load ends with exit code 2, a required source is missing: say which one and stop.
4. Run `python3 working/oip-skill/oip.py analyse --work working/oip-run`.
5. If it ends with exit code 2, the export does not reconcile to its CRM header or too many records fail the data
   rules. Stop. Show the lines it prints, say what could explain them (a truncated export, a filter, records changed
   after the cutoff) and wait for the user. Re-run with `--accept-data-issues` only if the user confirms. Never force
   the totals to agree.
6. Tell the user in one or two lines, for example: "48 records reconcile to the CRM header. 2 are left out: one
   changed after the cutoff and one has no amount."

## Step 4: Match the offerings (task "Matches the offerings")

1. Read the themes analyse printed. If it lists UNMAPPED opportunities, read their deal notes in evidence.md, write
   working/oip-run/mapping_overrides.json as `references/coverage-rules.md` shows, tell the user which deals you
   mapped and why, and run analyse again.
2. Tell the user in one or two lines how demand falls, for example: "46 opportunities fall into 8 themes. Data
   platform and service desk demand has ready offerings. Contact-centre agent assist has none."

## Step 5: Flag the gaps (task "Flags the gaps")

1. Tell the user in one or two lines what the calls and checks found: the gap, the offering at risk, the plans
   that miss offerings and the requests with no demand or on a retiring platform.
2. Read `working/oip-run/evidence.md` in full.
3. Write `working/oip-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-report.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every explanation cites its sources (S1, S2 and so on) and names the opportunity, offering, request or message
     behind it.
   - Keep every id, title and status. The calls come from the thresholds in `references/coverage-rules.md`.
   - The board summary and the board lines name themes, counts and totals only: no client names, no opportunity
     IDs, no deal terms. They go on the slides as they are.
   - Never repeat a personal or health reason for a colleague's absence. Say only that they are away and until when.
   - Write the options and a recommendation for each board decision, a note for each account plan and each open
     item, five to eight questions the market unit lead is likely to ask, and every draft. Drafts are never sent.
4. Run `python3 working/oip-skill/oip.py check --work working/oip-run` and fix everything it lists.

## Step 6: Draft the recommendations and save (task "Drafts recommendations")

1. Run:
   `python3 working/oip-skill/oip.py build --work working/oip-run --out working/oip-out --preparer "<user name and role>" --reviewer "<market unit lead, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Practice lead"). The reviewer is
   the market unit lead named in the files or the user's answer, else leave it empty.
2. Publish the three files in working/oip-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
3. Show the result card: pass `working/oip-run/result-card.json` to render_ui unchanged. If it cannot be drawn,
   give the same facts as a short list.
4. Under the card, write no more than 120 words: where demand is and the largest gap in one sentence, what the
   board must decide and who confirms the calls, which file to open first (the workbook opens on its Summary sheet),
   and that the web page is the one to share with a manager. Offer one next step, such as putting the drafts in the
   user's Outlook drafts folder (only when they work on their own data, and never sent) or re-running after the
   platform alliance architect replies.

## Output

- **Alignment workbook (Excel).** Opens on a Summary sheet: key figures, the story, weighted pipeline by demand
  theme coloured by coverage, the demand themes with their calls, the checks, how to read the workbook and links to
  every sheet. Then Demand themes, Findings, Recommendations (one row per opportunity), Plan updates, Investment
  requests, Offerings, Platform signals, Win and loss, Last review, Pipeline tie-out, Opportunities, Checks,
  Questions and open items, Drafts (not sent) and Sources.
- **Practice-to-pipeline alignment report (Word).** Key figures and the result in brief, where demand sits, a board
  summary with no client names or deal terms, the decisions for the investment board with the requests, the
  offering recommendations that need action, the account plan updates for each plan, platform changes, last
  quarter's wins and losses, the export tie-out, findings in detail, questions to expect, open items, drafts (not
  sent), how the pack was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the demand
  picture, what Cowork did step by step, the items for review, how to read the files, the KPI this can move and a
  note the user can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, change a CRM record, an account plan, the catalog or a request, and never submit
  anything to the investment board.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed, and only the
  authorised population. Never upload data to an outside service or send client names to a web search.
- Use only the export taken after the commissioned cutoff. Set aside earlier or trial exports and draft requests,
  and say so. Never force a tie-out.
- Never invent a number, a date, a readiness claim or a reason. Mark a claim without evidence Unsupported and name
  who can confirm it.
- Never treat an announced or preview feature as available, and never predict the platform roadmap.
- Keep client names and deal terms off the board summary. Never repeat a colleague's personal or health details.
  Do not score individual sellers or offering owners.
- The review is a draft until the practice analyst and the platform alliance architect confirm it and the market
  unit lead decides. Say so.
- Numbers come from the scripts. Do not copy figures from last quarter's review.

## Example

**Request:** "Help me align my practice pipeline with our accounts" with the sample files.

**Result** (check values for the sample, never copy them into a pack): the 23 November export reconciles to its
CRM header (48 records, US$18.67M). Two records are left out: OPP-26-0305 changed after the cutoff and OPP-26-0417
has no amount, 4.2% of records and 2.7% of value. The 13 November trial export is set aside. 46 opportunities worth
US$18.16M (US$7.13M weighted) fall into 8 themes, and 64.7% of the weighted pipeline has a ready offering.
Contact-centre agent assist is a gap: 7 deals at 5 clients worth US$2.78M, and the CRM tags 4 of them to OFF-01,
which hides it. OFF-03 rests on an API that retires on 30 September 2027, so 6 deals worth US$2.04M are at risk and
request INV-26-12 should move to the layout model. OFF-06 needs a decision on preview connectors. The claimed
VanArsdel reference for OFF-04 is unsupported. INV-26-15 has no demand. Four plans miss offerings in play and two
are out of date. 2 of 4 platform requests build on current platforms, 3 with the redirect.
````

## references/coverage-rules.md

````markdown
# Coverage rules used by the scripts

The scripts apply these rules. The catalog's Thresholds sheet and the account planning standard override the
defaults when the files hold them. evidence.md says which values were used.

## The data rules (step "Reads the pipeline")

| Rule | Default | What happens |
|---|---|---|
| Record count and stage totals agree with the CRM report header | exact | A difference stops the run (exit code 2). Never force it. |
| Required fields: client, amount, stage, close date | all present | A record without one is left out and listed. |
| Nothing changed after the cutoff | last modified on or before the cutoff | A later change is left out and listed. |
| Inside the authorised population (practice, market units, stages) | from the commission | Outside records are left out. |
| Stop threshold | 5% of records or of value | Above it the run stops until the user confirms (`--accept-data-issues`). |
| Export freshness | taken within 7 days after the cutoff | A warning when older. |
| Earlier or trial exports | not used | The export whose cutoff matches the commission is used. Others are set aside. |

Amounts are read in US dollars, thousands. A header such as "Amount (USD)" with large values is converted.

## Themes (step "Matches the offerings")

- Each reviewed opportunity counts once, under one theme, at its stage-weighted value. Default weights: Qualify
  10%, Propose 30%, Negotiate 60%, Commit 90%.
- The deal note is matched to the built-in theme library (employee knowledge search, contact-centre agent assist,
  agentic service desk, AI governance and risk, demand forecasting, sustainability data, document intelligence, data
  platform modernization, cloud cost, analytics enablement). Narrow themes are tried before broad ones.
- A theme named in the prior review sheet is "Validated" and takes its lens values from there. Any other theme is a
  "New mapping" for the practice analyst to confirm.
- A deal note that matches no theme is "Unmapped". Read its note, then write working/oip-run/mapping_overrides.json
  and run analyse again:

```json
[{"id": "OPP-26-0999", "theme": "Demand forecasting", "reason": "Deal note asks for a sales forecast by region."},
 {"id": "OPP-26-0998", "theme": "Field service scheduling", "reason": "Scheduling engineers, no existing theme.",
  "process": "IT operations", "industry": "Manufacturing", "capability": "Machine learning", "enabling": "Integration"}]
```

Use an existing theme name when one fits. A new theme name needs the four lens values from the taxonomy. Tell the
user which deals you mapped and why, before you build.

## Coverage calls (step "Flags the gaps")

| Call | When |
|---|---|
| Covered | A launched offering with a trained delivery team, a price and a reference delivery. |
| Partly covered | An offering in build, or a launched offering without part of that evidence. |
| Gap | Nothing in the catalog serves the theme. |
| At risk | The offering depends on a capability with a published retirement or replacement within 12 months of the board date, or on a preview feature. |
| Needs decision | A platform signal puts a feature the demand needs in preview while the catalog lists only generally available dependencies. The platform alliance architect decides. |
| Emerging | Fewer than 3 opportunities or fewer than 2 clients. No call yet. |
| No demand | An offering with no open opportunity in the reviewed pipeline. |

Each platform signal is placed once: against the offering whose dependencies it names, else the theme it
describes, else the practice as a whole. A mail from the platform alliance architect can add a date (for example
the last day for new deployments). Signals should be retrieved within 14 days of the board date.

## Account plans and requests (step "Drafts recommendations")

- A plan lists every catalog offering in an open opportunity at the Propose stage or later, records needs with no
  catalog offering, flags offerings at risk and is updated at least every 60 days before the cutoff.
- An investment request is Supported when its theme has open demand and it builds on a current platform, Redirect
  when it builds on a retiring capability, Needs decision when it builds on a preview feature, No demand when its
  theme has no open opportunity, and Set aside when it is a draft.
- A readiness claim in mail or Teams (for example a new reference delivery) counts only when the catalog or a won
  deal in the win and loss notes supports it. Otherwise it is Unsupported.
````

## references/finding-sources.md

````markdown
# Finding the information for the practice-to-pipeline alignment review

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything. Read only the authorised population: if a search returns
accounts or notes from other practices or market units, leave them out.

## What a large services firm uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | Open pipeline export with the report header (record count, totals by stage, cutoff) | "pipeline export", "open opportunities", "CRM report", "opportunity report" | Review folder in SharePoint or Teams Files, exported from the CRM | Required |
| 2 | Offering catalog with stage, owner, platform dependencies, trained team, price and reference delivery | "offering catalog", "service catalog", "offerings list" | Practice SharePoint site | Required |
| 3 | Review references: lens taxonomy, coverage thresholds, stage weights, prior validated mappings, the commission | "taxonomy", "thresholds", "review references", "prior review" | Practice SharePoint site, often sheets of the catalog workbook | Strongly advised (defaults are used and stated) |
| 4 | Platform signals: lifecycle and retirement notices, release plans, partner programme changes | "signals log", "platform changes", "lifecycle notice", "release plan" | Alliance team site, Outlook | Strongly advised |
| 5 | Account plans with the date each was last updated | "account plan", "client plan", the client name | Account planning site or OneDrive | Advised (needed for plan updates) |
| 6 | Win and loss notes for the last quarter | "win loss", "close notes", "deal review" | CRM notes saved to the review folder | Advised |
| 7 | Offering investment requests | "investment requests", "funding requests", "business case" | Investment board site (SharePoint list) | Advised |
| 8 | Last quarter's approved review with decisions and actions | "alignment review", "investment board pack" | Review folder | Optional (open items) |
| 9 | Account planning and offering review standard | "account planning standard", "offering review policy" | Policy library | Optional (plan age and board rules) |
| 10 | Mail from the offering development lead (the commission) and the platform alliance architect | review commission, lifecycle dates | Outlook | Optional |
| 11 | Practice leads channel | the review, CRM tags, offering readiness | Teams | Optional |

## How to search

1. Fix the window first: the review period and the pipeline cutoff from the commission.
2. Files: use the Microsoft 365 search tool with the practice and the period in the query, for example "pipeline
   export Data and AI November 2026", "offering catalog", "account plan Q4 2026", "win loss Q3 2026", "investment
   requests Q4 2026", "alignment review Q3 2026", "account planning standard". Prefer the newest export taken after
   the cutoff. Ignore personal copies, trial runs and drafts unless nothing else exists, and then say so.
3. Platform notices: prefer the alliance team's signals log. If there is none, look in Outlook for lifecycle and
   release notices about the capabilities named in the catalog's platform dependencies, from the last six months.
   Do not search the public web unless the user asks, and never send client names to a search outside the tenant.
4. Mail and Teams: read the commission mail, the platform alliance architect's mail and the practice leads channel
   for the review window. Keep only messages about the review.
5. Download each file into working/oip-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save each Outlook message as an .eml file in working/oip-inputs/ when the mail tool allows it. Otherwise write one
text file for mail and one for Teams messages.

review-mail.txt, one block per message:

```
From: Patti Fernandez <patti.fernandez@contoso.com>
Sent: Monday, 16 November 2026 08:40
To: Mauricio August
Subject: Q4 practice-to-pipeline alignment review: commission
<the message body, as written>
```

practice-channel.txt, one line per message:

```
[Mon 16 Nov 2026 09:05] Patti Fernandez (Offering development lead): <the message, as written>
```

Copy text exactly as written. Do not summarise or correct it: the review quotes it.

## If something is missing

| Missing | What to do |
|---|---|
| Pipeline export | Stop. There is nothing to review. Ask for it. |
| Offering catalog | Stop and ask for it. Without it every theme would read as a gap. |
| Report header (record count, totals) | Carry on, say the tie-out was not possible, and show it in the checks. |
| Commission (board date, cutoff, population, period) | Ask the user in one question and pass the answers to load. |
| Thresholds or taxonomy | Use the defaults in references/coverage-rules.md and say so. |
| Signals log | Carry on with the catalog dependencies only and say so. Ask the platform alliance architect for the notices. |
| Account plans | Carry on without plan updates and say so. |
| Investment requests | Carry on without the investment view and say so. |
````

## references/writing-the-report.md

````markdown
# Writing narrative.json for the practice-to-pipeline alignment review

Start from working/oip-run/narrative_template.json and save the result as working/oip-run/narrative.json. Read
working/oip-run/evidence.md in full first. It holds, for every theme, finding, plan, request and draft, the facts,
the numbers and the source locators. The scripts have already made every calculation, call and check. You write the
words around them.

## Rules

- Take every number and date from evidence.md or analysis.json. When you need a new figure (a sum, a share, a
  difference), compute it with Python. Never do arithmetic in your head. The quickest way is a short Python script
  that reads analysis.json, holds your wording and writes narrative.json.
- Money is in US dollars. Write it as evidence.md does: US$850K below a million, US$2.78M above. Say "weighted" when
  you quote a stage-weighted value. Dates in prose read "Thursday 10 December 2026".
- Put a citation such as [S1] or [S2, S5] after each fact in explanations, finding texts, answers, the board
  summary and plan notes. Drafts and the manager note carry no citations.
- Keep every id, title and status exactly as in the template. The calls come from the coverage thresholds, not
  from judgement. If you believe a call is wrong, say so in the finding's action and name who can confirm it.
- Formal British English: full sentences, no contractions, no semicolons, no Markdown. Plain words. No adjective
  such as "significant" or "strong" without a number behind it. Use "rather than" over "not X, Y".
- Never invent a reason. Where the evidence does not say why, write what is known and who can confirm the rest.
- Never treat a preview or announced feature as available, and never predict the platform roadmap.
- Write about themes, offerings and the process. Do not blame or score individual sellers or offering owners. The
  CRM tag finding is about a missing catalog entry, not about the people who picked the nearest one.
- Never say that anything was sent, posted, approved or changed. Drafts are drafts.

## The board rule

board_summary and every themes[].board_line go on the board slides as they are. They name themes, counts, totals
and offerings only: no client names, no opportunity IDs, no amounts or terms of a single deal. check rejects any
client name or opportunity ID in them. Everywhere else client names are fine, because the report stays inside the
practice.

## Privacy

If evidence.md has a Privacy section, a message gives a personal reason for a colleague's absence. Never repeat or
hint at the reason (health, family, leave type). Write only that the person is away and until when, for example
"The account lead is away until Monday 11 January 2027." check rejects health words anywhere in the narrative.

## Fields

| Field | Content |
|---|---|
| headline | One sentence, at most 300 characters: where demand is, the largest demand with no offering, and the offering at risk. |
| summary | Three or four sentences with citations: the reviewed pipeline, the share with a ready offering, the gap and the risk, and what the board must decide. |
| themes[].explanation | One or two sentences per theme: the demand, the offering and why the call is what it is, with citations. |
| themes[].board_line | One sentence per theme for the slides: theme, deals, clients, weighted value, call. No client names. |
| findings[].what | What Cowork found, with the numbers and citations from the finding's facts. Two to four sentences. |
| findings[].why | Why it matters to the board or the account, in one or two sentences. |
| findings[].action | One or two short sentences: what should happen next, by whom and by when (the papers date or the board date). It shows in the At a glance table. |
| board_summary | Two to four short paragraphs for the board: demand by theme, what has no ready offering, what is at risk and the decisions. No client names. |
| decisions[].options | The options from evidence.md in one or two sentences, each with its cost or value where known. |
| decisions[].recommendation | One or two sentences: the option the evidence supports and why. The board decides. |
| plan_notes[].note | One or two sentences per plan: what to change and why, with citations. |
| open_items[].note | One sentence on each action from the last review: closed, carried forward or at risk, and why. |
| questions[] | Five to eight questions the market unit lead is likely to ask, each with a suggested answer from the evidence and its sources. Cover the gap and its options, the platform retirement, why the CRM offering report shows no gap, the readiness claims, the investment requests, the plans and the excluded records. |
| drafts[].body | The message, 80 to 160 words. See below. You may improve the subject. Keep to, cc and purpose. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the Microsoft 365 tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |

## Drafts

Address the person by first name. Say in one sentence why you are writing, list the facts they need (short lines
starting with "- " are fine), make one clear request with a date (the confirmation date or the papers date in
evidence.md), and sign with the user's first name. Plan update drafts list the proposed updates for that plan.
When the account lead is away, the draft goes to the market unit lead, asks for a cover and gives no reason for the
absence. Drafts stay as drafts: Cowork never sends them.

## Example (one finding and one board line, from a different company)

```json
{"id": "F2", "title": "Managed security operations rests on a log service that retires on 30 June 2027",
 "status": "At risk",
 "what": "OFF-07 depends on the legacy log ingestion service, which retires on Wednesday 30 June 2027, within 12 months of the board [S2]. Four open opportunities worth US$1.4M (US$510K weighted) rely on it [S1].",
 "why": "Deals that close this quarter would go live on a service with nine months left, and the replacement is already generally available [S2].",
 "action": "The head of security offerings scopes the open deals on the new ingestion service, and the platform alliance architect confirms the call before Thursday 3 December 2026."}
```

Board line: "Managed security operations: 4 opportunities at 3 clients, US$510K weighted, at risk from a platform
retirement in June 2027."

Then run `python3 working/oip-skill/oip.py check --work working/oip-run` and fix everything it lists.
````

## Its scripts (7): scripts/cwkit.py, scripts/make_sample_files.py, scripts/oip.py, scripts/oip_analyse.py, scripts/oip_build.py, scripts/oip_common.py, scripts/oip_load.py

## What a good run on its sample files finds

1. Contact-centre agent assist has 7 open opportunities at 5 clients worth US$2.78M (US$850K weighted) and no offering. It grew from 2 opportunities at the last review, Margie's Travel was lost for want of an offering, and request INV-26-11 asks US$180K to build one on the generally available agent service (Gap)
2. The CRM offering field tags 4 of those deals (US$1.66M) to OFF-01 Agentic service desk, so the CRM's own offering report credits OFF-01 with US$4.89M and shows no gap (Conflict)
3. OFF-03 Document intelligence depends on the legacy document-processing API, which retires on 30 September 2027, within 12 months of the board on 10 December 2026. The platform alliance architect's mail adds that new deployments stop on 31 March 2027. Six open deals worth US$2.04M rely on it (At risk)
4. Request INV-26-12 asks US$60K to extend OFF-03 on the retiring API, which it states as generally available (Redirect)
5. OFF-06 Employee knowledge search is in build, and its clients need enterprise connectors that are only in preview. Relecloud was lost on this last quarter and request INV-26-13 builds on them (Needs decision)
6. A Teams message says VanArsdel is OFF-04's first reference, but the catalog shows none and VanArsdel has only Qualify-stage opportunities (Unsupported)
7. AI governance demand (5 deals, US$1.19M) runs ahead of OFF-05, which is in build with no price, while the Woodgrove Bank deal closes on 16 December 2026 (Partly covered)
8. Request INV-26-15 asks US$50K for cloud cost optimization with no open demand, and OFF-08 has no open opportunity although three plans list it (No demand)
9. Four account plans miss offerings in play: Northwind Traders (OFF-01 at Commit, US$720K), Adventure Works (OFF-01 at Negotiate, US$580K), Fabrikam (OFF-06) and Woodgrove Bank (the contact-centre need) (Gap)
10. The Tailspin Toys plan (351 days) and the Adventure Works plan (73 days) are older than the 60-day rule. The Adventure Works lead is away until 11 January 2027, and the pack gives no reason for the absence (Out of date)
11. OPP-26-0305 changed after the cutoff and OPP-26-0417 has no amount: 4.2% of records and 2.7% of value, within the 5% stop threshold (Excluded)
12. The 13 November trial export (North America only) and the draft request INV-26-16 are set aside, and the platform signals were retrieved 24 days before the board against a 14-day rule (Set aside, Warning)
13. Data platform modernization (US$6.27M) and the agentic service desk (US$3.23M) are covered by ready offerings, the export reconciles to its CRM header (48 records, US$18.67M, every stage total) and the board summary names no client (Covered, Pass)

## What it gives back

- Alignment workbook: Opens on a one-page summary with the demand picture and the coverage call for each theme, then an offering recommendation for every opportunity, the account plan updates, the requests and every check. Workbook.
- Practice-to-pipeline alignment report: Where demand sits, a board summary with no client names or deal terms, the decisions for the investment board, the recommendations and the account plan updates, with sources, drafts and an approval block. Document.
- What Cowork did: A one-page summary of the run and the KPI it can move, to share with a manager. Web page.
