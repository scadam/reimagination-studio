# Packaged skill: prepare-shortage-exception-brief

Scenario page: "Help me with my shortage and S&OP exception brief" (Manufacturing; Production and materials planner).

## SKILL.md

````markdown
---
name: prepare-shortage-exception-brief
description: |
  Prepares the daily shortage brief and the S&OP exceptions for a production and materials planner. Uses the newest
  supplier date for every purchase order, nets stock week by week against the work orders in the production
  schedule, finds the parts that will stop a line, ranks them by the value of customer orders at risk, tests
  alternates, other plants, supplier offers, partial builds and resequencing, and drafts the expedite requests and
  the approval request without sending them. Delivers an Excel workbook that opens on a visual summary, a Word S&OP
  exceptions summary and a one-page web summary. Use when asked to "help me with my shortage and S&OP exception
  brief", "build today's shortage brief", "which shortages will stop a line", "rank the shortages by the customer
  orders at risk", "prepare the S&OP exceptions for the supply review" or "draft the expedite requests".
  Do NOT use for running MRP, changing purchase orders, sales orders or the schedule, capacity planning or a full
  S&OP demand review, or sending messages to suppliers.
metadata:
  category: operations
  icon: VehicleTruckProfile
  version: "1.0.0"
---

# Shortage and S&OP exception brief

## Overview

This skill helps a production and materials planner catch shortages before they stop a line. Cowork reads the
planning exceptions, ranks the shortages by impact, sets out the options and drafts the expedite requests. The
planner stays in charge: they choose the information, colleagues answer the drafts, and the VP supply chain approves
any premium freight or price premium. Scripts in `scripts/` do every calculation and build every file, so no
quantity, date or amount is typed by hand. This may be the user's first time with Cowork, so be welcoming, say what
you are about to do and why in one sentence at each step, and keep messages short.

## When to use

- Every morning after the MRP run, to see which parts will stop a line in the coming weeks.
- Before the weekly S&OP supply review, to bring the exceptions, the options and the premium costs for decision.
- A supplier has moved a date or offered air freight and the planner needs to know what it changes.
- Someone wants to try the scenario with the Contoso sample files.

## When NOT to use

- Running MRP or changing purchase orders, sales orders or the production schedule. The skill reads only.
- Capacity planning, a full demand review or a new S&OP plan. The brief covers material exceptions.
- Sending expedite requests or approving premiums. The drafts stay drafts until people act on them.

## Quick start

```
User: "Help me with my shortage and S&OP exception brief"
0. Set up the scripts and the four progress tasks (silent)
1. Welcome card, then choose the information: sample files, files you choose, or a search of Microsoft 365
2. Gather the information into working/shortage-inputs/
3. Reads planning exceptions   shortage.py load
4. Ranks shortages by impact   shortage.py analyse
5. Sets out the options        read evidence.md, write narrative.json
6. Drafts expedite requests    add the drafts, shortage.py check, shortage.py build, publish, result card
```

## Step 0: Set up (do not narrate)

1. Find this skill's folder. If the skill tool showed its location, use that. Otherwise run:
   `D=/mnt/user-config/skills/prepare-shortage-exception-brief; [ -d "$D/scripts" ] || D=$(ls -d /mnt/shared/plugins/*/*/skills/prepare-shortage-exception-brief 2>/dev/null | sort -V | tail -1); [ -n "$D" ] || D=$(timeout 90 find /mnt/user-config /home /tmp /opt -maxdepth 8 -type d -name prepare-shortage-exception-brief 2>/dev/null | head -1); echo "$D"`
   Copy `$D/scripts/*.py` to `working/shortage-skill/`. The references are in `$D/references/`.
2. Check that `shortage.py`, `sb_load.py`, `sb_engine.py`, `sb_analyse.py`, `sb_build.py`, `sb_common.py`,
   `sb_mail.py`, `cwkit.py` and `make_sample_files.py` are present and that
   `python3 -c "import openpyxl, xlsxwriter, docx, pptx"` works. If not, tell the user the skill is not fully
   installed and stop. Never improvise the netting or the ranking.
3. Create four tasks with these exact names, so the user sees the same steps as on the scenario page: "Reads
   planning exceptions", "Ranks shortages by impact", "Sets out the options", "Drafts expedite requests". Move each
   to in progress and completed as you go.

## Step 1: Welcome and choose the information

1. Show the welcome card: pass `references/welcome-card.json` to render_ui as a raw Adaptive Card, unchanged. If
   files or a folder came with the request, change only the text of the last TextBlock (id `start`) to "I will use
   the files you attached." (or name the folder).
2. If the request already says where the information comes from (files or a folder attached, "use the sample
   files", or "search my Microsoft 365"), change only the last TextBlock to say so, for example "I will use the
   sample files.", and go to Step 2. Do not ask.
3. Otherwise ask one question with AskUserQuestion (header "Information", question "Which information should I
   use?"):
   - "Use the sample files": made-up data for Contoso Manufacturing, a fictional maker of industrial pumps, for the
     planning run of 22 November 2026 and weeks 48 to 53. Your own files are not touched.
   - "Use files I choose": attach files or a folder, or name a SharePoint or OneDrive folder.
   - "Search my Microsoft 365": I look for this week's MRP exception report, the supplier confirmations and mail,
     the production schedule and the open customer orders, and show you what I find before I use it.
   Add one line under the question: everything stays in your Microsoft 365 tenant. I work with your permissions,
   read only what you choose or confirm, and nothing is moved, shared or sent.

## Step 2: Gather the information into working/shortage-inputs/

- Sample files: run `python3 working/shortage-skill/shortage.py sample --out working/shortage-inputs`. Tell the user
  these are 12 made-up sources that stand in for what a planner uses after the weekly MRP run (the ERP MRP report
  and order book, the scheduling system, the supplier portal log, Outlook, the PLM bill of materials and engineering
  register, the stock overview, the expedite log, the planning procedure, the plant's Teams channel and last week's
  S&OP summary), plus a guide that answers anything you would otherwise ask. Use the answers in the guide's "If
  Cowork asks" table.
- Files the user chose: copy every attached file (look in input/ and grounding/) into working/shortage-inputs/. Zip
  files are fine. For a named SharePoint or OneDrive folder, list it and download every file. Do not search beyond
  what the user chose.
- Search: follow `references/finding-sources.md`. Show the user what you found and ask them to confirm before you
  use it.

## Step 3: Read the planning exceptions (task "Reads planning exceptions")

1. Run `python3 working/shortage-skill/shortage.py load --in working/shortage-inputs --work working/shortage-run`.
2. Tell the user in three to five short lines what you found: the company and plant, the planning run and the
   horizon, the run date, which file plays which part, the supply review and the decider if the files give them,
   and anything set aside and why (an older confirmation log, a guide, a duplicate).
3. Ask only for what the files do not settle, in one AskUserQuestion call with at most three questions:
   - The run date is unclear: ask, then re-run load with `--as-of YYYY-MM-DD`.
   - No S&OP supply review date: ask when the next one is (the user may skip), then re-run load with
     `--review "YYYY-MM-DD HH:MM"`.
   - The VP supply chain's name, only if no file names one. It goes in the approval block (`--reviewer`).
   If the load ends with exit code 2, a required source is missing (the MRP exception report or the production
   schedule): say which one and stop.

## Step 4: Rank the shortages (task "Ranks shortages by impact")

1. Run `python3 working/shortage-skill/shortage.py analyse --work working/shortage-run`.
2. Tell the user in one or two lines what the ranking shows, for example: "5 of 17 parts run short and put
   US$649,700 of customer orders at risk. MRP did not flag 3 of them. Bearings rank first because A. Datum moved
   PO-4468 to 8 December."

## Step 5: Set out the options (task "Sets out the options")

1. Tell the user in one or two lines which decisions are needed and which cannot wait for the supply review, for
   example: "Six decisions are needed. Two cannot wait: the scheduler needs an answer on WO-5201 by 14:00 today, and
   Trey Research holds the air freight only until Tuesday at 12:00."
2. Read `working/shortage-run/evidence.md` in full.
3. Write `working/shortage-run/narrative.json` from `narrative_template.json`, following
   `references/writing-the-brief.md`. In short:
   - Every number and date comes from evidence.md, analysis.json or a Python calculation, never mental arithmetic.
   - Every fact cites its sources (S1, S2 and so on) and names the purchase order, work order or message behind it.
   - Write a note for each shortage: why it is short, the suggested option and its effect, who decides by when.
   - Keep the finding statuses. Write why each finding matters and what to do next, by whom.
   - Close or keep open each of last week's actions, with the message or record that shows it.
   - Write five to nine questions the VP supply chain is likely to ask, with suggested answers and sources.
   - Write the headline, the summary and a short note the planner can send to their manager.
   - Keep personal details out: capacity in shifts only, no employee IDs, no reasons for an absence.
   `references/planning-rules.md` explains how the dates, the netting, the ranking and the options work.

## Step 6: Draft the expedite requests and save (task "Drafts expedite requests")

1. Add the drafts to `narrative.json`, one for each line under "Drafts to write" in evidence.md: the expedite
   requests to suppliers (to go only after the VP supply chain approves any premium), the approval request to the
   VP supply chain with each deadline, the answers to colleagues and the chase to any supplier whose reply gave no
   date or quantity. They are drafts and are never sent.
2. Run `python3 working/shortage-skill/shortage.py check --work working/shortage-run` and fix everything it lists.
3. Run:
   `python3 working/shortage-skill/shortage.py build --work working/shortage-run --out working/shortage-out --preparer "<user name and role>" --reviewer "<VP supply chain, if known>" --source-choice "<one sentence on the information the user chose>"`
   The preparer is the signed-in user (name and job title from their profile, else "Production and materials
   planner"). The reviewer is the VP supply chain named in the files or the user's answer, else leave it empty.
4. Publish the three files in working/shortage-out/ to the output folder with CopyArtifact, one call per file,
   create-only. If a name is taken, add " v2" before the extension. Confirm each copy succeeded.
5. Show the result card: pass `working/shortage-run/result-card.json` to render_ui unchanged. If it cannot be
   drawn, give the same facts as a short list.
6. Under the card, write no more than 120 words: the result in one sentence, the decision that cannot wait and who
   takes it, which file to open first (the workbook opens on its Summary sheet), that the S&OP exceptions summary is
   for the supply review and the web page is the one to share with a manager. Offer one next step, such as putting
   the drafts in the user's Outlook drafts folder (only when they work on their own data, and never sent) or
   running the brief again when a supplier replies.

## Output

- **Shortage list with impact and options (Excel).** Opens on a Summary sheet: key figures, the story, a chart of
  the orders at risk by short part coloured by who decides, the ranked shortages with their status, the checks, how
  to read the workbook and links to every sheet. Then Shortage list, Findings, Options (every option re-run through
  the allocation), Supplier dates (MRP, portal and mail, and the date used), Customer orders, Weekly position (with
  the MRP view against the supplier dates), Work orders (plan changes since the baseline), All parts, Checks,
  Questions and open items, Drafts (not sent) and Sources.
- **S&OP exceptions summary (Word).** Key figures and the result in brief, the decisions for the supply review with
  their deadlines, the shortages ranked, the options side by side, where MRP and the suppliers disagree, demand and
  supply by pump family, inventory and service, last week's actions, findings in detail, questions to expect, open
  items, the drafts (not sent), how the brief was prepared, sources and an approval block.
- **What Cowork did (web page).** One page in the style of the Cowork scenario pages: the result, the orders at
  risk by short part, what Cowork did step by step, the items for review, how to read the files, the KPI this work
  moves and a note the planner can send to their manager.
- **Result card** in the chat, and a short message.

## Guardrails

- Read only. Never send a message, place, change or cancel an order, change the schedule, approve a premium or
  change a source file or a system.
- Stay inside the user's tenant and permissions. Read only what the user chose or confirmed. Never upload data to an
  outside service.
- Use the newest supplier date for every purchase order and say where it came from. Never count a supplier
  statement without a date and a quantity. Set aside older confirmation logs and say so.
- Never use an alternate that is not released for the product, or a deviation that is out of date.
- Never invent a quantity, a date, a cost, a reason or a person. Mark what is not known and name who can confirm it.
- Count each customer order once and query duplicates with customer service.
- Keep personal details out of every output: capacity in shifts only, no employee IDs, no reasons for an absence.
- Premium freight and price premiums need the VP supply chain. The brief is a draft until the VP supply chain
  approves it. Say so.
- Numbers come from the scripts. Do not copy figures from last week's summary.

## Example

**Request:** "Help me with my shortage and S&OP exception brief" with the sample files.

**Result** (check values for the sample, never copy them into a brief): 5 of 17 parts run short and put US$649,700
of customer orders at risk across 7 orders, 2 with a penalty clause. MRP flagged only 2 of them. Bearings CM-BR-205
rank first: A. Datum moved PO-4468 from 27 November to 8 December, so WO-5202 on Line 3 is 180 short in week 49
(SO-7713, US$158,700), and air freight of 300 on 1 December for US$2,400 covers it. The scheduler needs an answer
on WO-5201 before 14:00 today, and the approved alternate CM-TB-195 covers the 90 terminal boxes short. Trey
Research holds air freight for 2 control panels (US$1,800) only until Tuesday 24 November at 12:00, before the
review, or SO-7731 for Alpine Ski House ships 5 working days late with a US$6,200 penalty. Seals look covered over
the horizon but are 14 short in week 50 after a partial shipment. Litware's newer mail leaves 20 motors short in
week 51, and the shutdown pushes those orders into January unless the US$960 premium is approved. SO-7716 repeats
SO-7714 and is counted once, the expired deviation DV-0412 rules out the alternate seal, a vague supplier reply is
not counted and last week's confirmation log is set aside. The premium to approve is US$5,160. With only the app's
three files, the same five shortages rank in the same order. Needs then fall at the start of each work order, the
panel air freight shortens the delay rather than removing it, and the penalties and the motor premium are not
priced.
````

## references/finding-sources.md

````markdown
# Finding the information for the shortage and S&OP exception brief

Read this when the user chooses "Search my Microsoft 365" or names a folder. Everything stays inside the user's
Microsoft 365 tenant: search and read with the user's own permissions, save copies only in the task's working
folder, and never upload, share, move or send anything.

## What a large manufacturer uses, and where it usually lives

| # | Source | Usual names | Usual home | Needed? |
|---|---|---|---|---|
| 1 | MRP exception report: stock, safety stock, weekly needs, open purchase orders and exception messages | "MRP exceptions", "planning exceptions", "stock and requirements list", "MRP list" | Planning folder in SharePoint or Teams Files, exported from the ERP | Required |
| 2 | Production schedule: work orders, product, line, quantity, start, baseline, previous and current finish | "production schedule", "build plan", "master schedule", "work order list" | Planning folder, exported from the scheduling system | Required |
| 3 | Open customer orders: value, due date, priority, supplying work order, penalty clause and terms | "order book", "open sales orders", "backlog" | Planning or customer service folder, exported from the ERP | Strongly advised |
| 4 | Supplier confirmation log by purchase order | "PO confirmations", "order acknowledgements", "supplier portal export" | Planning or purchasing folder | Strongly advised |
| 5 | Supplier mail about dates, partial shipments and expedite offers | Messages from suppliers to the buyer and the planner | Outlook | Advised |
| 6 | Planning rules and approved alternates | "planning rules", "approved alternates" | Planning folder | Advised |
| 7 | Bill of materials with quantity per and the build day on which each part is fitted | "BOM export", "bill of materials", "routing" | PLM system or ERP | Optional |
| 8 | Engineering alternates and deviations with their validity | "alternates register", "deviation log", "ECN register" | PLM system or engineering site | Optional |
| 9 | Stock at the other plants | "stock overview", "stock by plant" | ERP | Optional |
| 10 | Expedite log | "expedite log", "expedite tracker" | SharePoint list | Optional |
| 11 | Materials planning and expedite procedure | "materials planning procedure", "expedite procedure" | Document management system | Optional (the defaults in planning-rules.md are used and stated) |
| 12 | Plant supply or scheduling channel | Messages about shortages, capacity and decisions | Teams | Optional |
| 13 | Last week's S&OP exceptions summary with its open actions | "S&OP exceptions", "supply review" | S&OP folder | Optional |

## How to search

1. Fix the window first: from the last full MRP run to today, and the planning horizon from the Monday after the
   run (six weeks unless the procedure says otherwise).
2. Files: use the Microsoft 365 search tool with the week in the query, for example "MRP exceptions week 48",
   "PO confirmations week 48", "production schedule week 48", "open customer orders", "bill of materials",
   "alternates and deviations", "stock by plant", "expedite log", "materials planning procedure" and "S&OP
   exceptions summary week 47". Prefer the newest file of each kind in the planning folder. Keep an older
   confirmation log only to show what changed, and say it is set aside.
3. Mail: find supplier messages about open purchase orders since the last confirmation log. Search words: the PO
   numbers in the MRP report, "delivery", "shipment", "confirm", "partial", "air freight", "expedite". Include
   colleagues' questions about work orders that are running. Read each message in full.
4. Teams: read the plant's supply or scheduling channel for the same window. Keep only messages about parts,
   capacity, customers and decisions.
5. Download each file into working/shortage-inputs/ with the file tool. Keep the original file names.
6. Before reading in depth, show the user the list (file names, and mail and messages by sender and date) and ask
   them to confirm. Drop anything they remove.

## Saving mail and messages so the scripts can read them

Save single messages as .eml files where you can (.msg files cannot be read). Otherwise write one text file for
mail and one for Teams messages in working/shortage-inputs/.

supplier-mail.txt, one block per message, with a blank line between blocks:

```
From: A. Datum customer service <orders@adatum.com>
To: Megan Bowen <megan.bowen@contoso.com>
Date: 2026-11-20 10:45
Subject: PO-4468 bearings, shipment date moved
<the message body, as written>
```

channel-messages.txt, one line per message:

```
[Mon 23 Nov 2026 07:05] Nestor Wilke (Production scheduler): <the message, as written>
```

Copy the text exactly as written. Do not summarise or correct it: the brief quotes dates, quantities and costs from
it. Leave out quoted earlier messages.

## If something is missing

| Missing | What to do |
|---|---|
| MRP exception report | Stop. There is nothing to net. Ask for it. |
| Production schedule | Stop. Shortages cannot be tied to work orders and lines. Ask for it. |
| Customer orders | Carry on, rank by the first week short, and say that the value at risk is not known. |
| Confirmation log | Carry on with the MRP due dates and the supplier mail, and say so. |
| Bill of materials | Carry on: needs fall at the start of each work order. Say so. |
| Alternates register | Use the approved alternates in the planning file. Without them, say that no approved alternate was found. |
| Procedure | Use the rules in planning-rules.md and say so. |
| Penalty terms | Say the penalty cost is not known and name customer service to confirm the terms. |
| Supply review date | Ask the user once, or carry on and use the default decide-by times. |
````

## references/planning-rules.md

````markdown
# Planning rules the scripts apply

These are the rules `sb_engine.py` and `sb_analyse.py` follow. When the user's planning procedure or planning rules
say something different, the procedure wins: tell the user, and say which rule the brief used.

## The dates that count

1. A supplier-confirmed date replaces the MRP due date on the purchase order.
2. The newest supplier statement counts. A mail sent after the portal confirmation replaces it, and a portal
   confirmation made after a mail replaces the mail. On the same day, the mail counts.
3. A statement without a date and a quantity ("we are doing our best", "as soon as we can") is not a confirmation.
   The last confirmed dates stay, and the statement is reported as Unsupported.
4. A purchase order with no supplier date keeps its MRP due date, and the brief says so.
5. Of several confirmation logs, the newest extract is used. Older logs are set aside and listed as such.

## Netting and allocation

1. Free stock is on hand less allocated stock. Stock in quality inspection or blocked is not free.
2. Needs fall on the work order's start, or on the build day the part is fitted when the bill of materials gives it
   (a part is never needed after the work order's finish). Without a bill of materials, the quantity per product is
   worked out from the MRP weekly needs, and the brief checks that the rebuilt needs equal the MRP needs.
3. MRP plans in weekly buckets (Monday to Sunday), so a delivery on any day of a week counts for that week's work
   orders.
4. Each week, work orders still waiting from earlier weeks are served first. Then the week's own work orders are
   kitted in this order: the best customer priority of their orders (A, B, C), the earliest customer due date, the
   need date and the work order number. Only full kits are issued.
5. A work order that cannot be kitted in its need week is short, and its line waits. Its delay is the number of
   working days from the need date to the day the part arrives. It finishes that many working days late, ships the
   next working day, and each of its customer orders is late when the new ship date is after the order's due date.
6. Working days are Monday to Friday, less any plant shutdown or holiday that the planning rules give.
7. Each customer order is counted once. An order that repeats another order's customer reference, product,
   quantity and work order is a duplicate: it is counted once and queried with customer service.
8. A part that falls below safety stock without a shortage is a watch item. MRP cancel and reschedule-out messages
   are checked by projecting the stock without that purchase order.

## Ranking

Shortages are ranked by the value of the customer orders at risk, then by the first week short, then by orders with
a penalty clause. A penalty is priced only when its terms are known (for example 1% of the order value per working
day late, up to 10%). Otherwise the brief says the terms are not known.

## Options, in the order the procedure gives

1. An approved alternate, only when it is released for the product of the short work order, or covered by a
   deviation that is in date, and only from free stock.
2. Free stock at another plant, arriving after the transfer time, at standard freight.
3. Supplier offers in mail: an earlier or split delivery, air freight or a price premium. The cost is the amount
   quoted, or the premium times the quantity times the unit price. Without a unit price the cost is "not priced".
4. Asking the supplier for the shortfall. It is not counted until the supplier confirms a date and a quantity.
5. A partial build: the pumps that the free parts allow are built on time and the rest follow when the part arrives,
   which splits the customer order.
6. Resequencing: moving a lower-priority work order without a penalty that uses the same part in that week.
7. Waiting for the confirmed date, which shows the cost of doing nothing.

Every option is tested by running the same allocation again. Covers means every short work order is kitted in its
need week and no other work order becomes short. Partly covers means fewer units or fewer days are late. Covers,
moves the gap means another order becomes late instead.

The suggested option covers on time without making another order late, at the lowest premium and with the fewest
approvals. When nothing covers, it is the option that leaves the least order value late, then the shortest delay.
The planner and the decider choose: the suggestion is never a decision.

## Who decides (defaults when no procedure is supplied)

| Action | Who decides |
|---|---|
| Ask a supplier to bring a date forward at no extra cost | Planner or buyer |
| Premium freight or a price premium, any amount | VP supply chain |
| Use an approved alternate | Planner, telling the production scheduler |
| Change the build sequence | Production scheduler with the planner |
| Partial or late delivery to a customer | Customer service manager, after agreeing it with the customer |
| Transfer stock between plants at standard freight | The planners of both plants |
| Renew or create a deviation | Manufacturing engineering and quality |

## When to decide

The decide-by time is the earliest of: a supplier's deadline for an offer, a colleague's request about the work
order (for example "tell me before the 14:00 shift handover") and the next S&OP supply review. When the files give
none of these, a supplier offer is decided by the next working day and any other option by the working day before
the part is needed. A deadline that falls before the supply review is flagged, because it cannot wait for the
meeting.

## Personal data

Planning papers state capacity in shifts only. They never name an employee's absence, give its reason or quote an
employee ID, even when a message in the files does.
````

## references/writing-the-brief.md

````markdown
# Writing narrative.json

Start from `working/shortage-run/narrative_template.json` and save the result as
`working/shortage-run/narrative.json`. Read `evidence.md` in full first. It holds every shortage with its work
orders, customer orders, options and decide-by time, every finding with its facts, the decisions for the supply
review, last week's open actions with the messages that relate to them, the people and the drafts to write.

The quickest way is a short Python script that reads `analysis.json` for the numbers, holds your wording and writes
`narrative.json`. Then run `shortage.py check` and fix everything it lists.

## Rules

- Take every number from `evidence.md` or `analysis.json`. Never do arithmetic in your head. The check stops any
  number that is not in the evidence.
- Cite the sources after each fact as [S1] or [S1, S3], using the ids in `evidence.md`.
- Dates in prose like "Tuesday 1 December". Money as US$2,400 or US$158,700. Quantities as plain numbers.
- Formal British English, short full sentences, no contractions and no semicolons. Plain text only: no Markdown,
  no bullets inside a field, no bold.
- Use "due date" for a customer's date. The check reads "promise" and "guarantee" as commitments.
- Never say that anything was sent, approved, ordered or placed. Drafts are drafts, and the VP supply chain
  approves premiums.
- Never invent a reason, a date, a cost or a person. Where the files are silent, say what is not known and who can
  confirm it.
- Keep personal details out: no employee IDs, no names of people who are absent and no reasons for an absence.
  State capacity in shifts only.
- Keep the finding statuses as the analysis gives them.

## Fields

| Field | What to write |
|---|---|
| headline | One sentence, at most about 300 characters: how many parts run short, the value of customer orders at risk, and the decision that cannot wait. |
| summary | Two to four sentences with citations: what MRP did not show and why, the decisions and their premium, what happens if nobody acts. |
| findings[].title | Optional. A plain title that states the point, under about 120 characters. Leave the analysis title if it already reads well. |
| findings[].why | One or two sentences: what it means for the line, the customer, the penalty or the plan. |
| findings[].action | Who does what, by when, named from `evidence.md` (for example "Patti Fernandez to approve the air freight by Tuesday 24 November at 12:00"). Leave it empty only for Pass and Set aside. |
| shortage_notes[].note | Two or three sentences for the S&OP exceptions summary: why the part is short, with its source, the suggested option and its effect, and who decides by when. |
| previous_actions[] | Each of last week's open actions: status "Closed" or "Still open", and a note on what happened, with its source. |
| questions[] | Five to nine questions the VP supply chain is likely to ask, each with a suggested answer and its sources. Cover why MRP did not flag the shortages, what waiting would cost, which decisions cannot wait for the review, why an alternate cannot be used, the duplicate order and the customers affected. |
| drafts[] | The messages listed under "Drafts to write" in `evidence.md`: `to`, `cc`, `subject`, `purpose` and `body`. |
| manager_note | Four or five sentences in the user's voice: what Cowork did, the result, that everything stayed in the tenant and nothing was sent, and a plain request for more Cowork capacity. Never money for time saved. |

## Drafts

- Write one expedite request to each supplier whose offer is suggested. Say what you accept (quantity, date, cost)
  and that you will confirm once the VP supply chain approves the premium. Premium requests go out only after
  approval.
- Write the approval request to the VP supply chain: each premium with its cost, the orders it protects and the
  supplier's deadline. Say which deadlines fall before the supply review.
- Write the answers colleagues are waiting for (the production scheduler about a work order that is running), the
  query to customer service (a duplicate order, a split delivery) and the request to the other plant's planner
  for a transfer.
- Write the chase to a supplier whose reply gave no date or quantity, asking for a firm date and quantity.
- Each body: a greeting with the first name (or the team for a supplier desk), two to five short sentences with the
  facts and the ask, the reply-by time, and the user's first name. Purchase order and work order numbers in full.
- Use the addresses in `evidence.md`. When the files give only roles, address the role ("Production scheduler").

## Example (one shortage note and one draft, from a different plant)

```json
{
  "shortage_notes": [{"item": "CM-VL-410", "note": "Valve bodies run 60 short in week 3 because Fabrikam moved PO-5520 from Monday 18 January to Monday 25 January, which MRP still plans on the old date [S1, S3]. Air freight of 60 on Wednesday 20 January for US$1,450 covers WO-6120 on Line 2 and protects SO-8810 (US$96,000) [S3]. The VP supply chain decides at the supply review on Wednesday 13 January [S10]."}],
  "drafts": [{"to": "Fabrikam order desk <orders@fabrikam.com>", "cc": "Megan Bowen", "subject": "PO-5520 valve bodies: air freight for 60 on Wednesday 20 January", "purpose": "Accept the air freight offer once the VP supply chain approves it", "body": "Hello Fabrikam team,\n\nThank you for the new schedule for PO-5520. We would like to take the air freight offer: 60 valve bodies on Wednesday 20 January for US$1,450, with the other 140 on Monday 25 January.\n\nWe will confirm by Thursday 14 January at 12:00, once the cost is approved. Could you hold the space until then?\n\nKind regards,\nAlex"}]
}
```
````

## Its scripts (9): scripts/cwkit.py, scripts/make_sample_files.py, scripts/sb_analyse.py, scripts/sb_build.py, scripts/sb_common.py, scripts/sb_engine.py, scripts/sb_load.py, scripts/sb_mail.py, scripts/shortage.py

## What a good run on its sample files finds

1. Bearings CM-BR-205: A. Datum moved PO-4468 from 27 November to 8 December, which MRP does not show. WO-5202 on Line 3 is 180 short in week 49 and SO-7713 (US$158,700) is at risk. Air freight of 300 on 1 December for US$2,400 covers it (Needs decision)
2. Terminal boxes CM-TB-190 are 90 short in week 48 for WO-5201, already running on Line 3 (US$151,800). The approved alternate CM-TB-195 covers it, and the scheduler needs an answer before 14:00 today (Needs decision)
3. Seals CM-SL-130 look covered over six weeks, but the partial shipment leaves WO-5203 14 short in week 50 (SO-7714, US$147,200). Ten seals from Birch and 124 of 128 pumps on time leave US$4,600 late (Needs decision)
4. Control panels CM-CP-700 for penalty order SO-7731 (Alpine Ski House, US$124,000): waiting costs a US$6,200 penalty, and Trey Research holds the US$1,800 air freight only until Tuesday 24 November at 12:00, before the review (Needs decision)
5. Motors CM-MOT-030: the portal shows 60 on 1 December, Litware's newer mail says 40 on 1 December and 20 on 22 December. 20 are short in week 51, and the shutdown pushes SO-7707 and SO-7708 into January unless the US$960 premium is approved (Conflict)
6. SO-7716 repeats SO-7714 (reference NT-88412). Counted once, else seals would show US$294,400 and rank first (Query)
7. Wide World Importers is "doing our best" on the PO-4475 balance, with no date or quantity, so it is not counted (Unsupported)
8. The alternate seal CM-SL-135 cannot be used: deviation DV-0412 expired on 31 October and covers P-500 only (Gap)
9. Last week's confirmation log (16 November) still shows the old dates and would hide the seal shortage (Set aside)
10. O-ring set CM-OR-170 falls to 30 in week 48 against a safety stock of 150, with no work order short (Watch)
11. A Teams message gives employee IDs and absence reasons. Only "Line 3 runs one shift" is used (Pass)
12. 12 of 17 parts are covered, and the cancel and reschedule-out messages for PO-4480 and PO-4479 agree with the stock (Pass)

## What it gives back

- Shortage list with impact and options: Opens on a one-page summary with the orders at risk by part and the ranked shortages. Workbook.
- Expedite request drafts (unsent): Expedite requests, the approval request and answers to colleagues, never sent. In the document and workbook.
- S&OP exceptions summary: The decisions for the supply review, options side by side and where MRP and suppliers disagree. Document.
