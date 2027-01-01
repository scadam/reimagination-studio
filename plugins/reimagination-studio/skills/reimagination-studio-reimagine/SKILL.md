---
name: reimagination-studio-reimagine
description: >-
  Turns how a team works today into a working Cowork plugin. Takes transcripts, documents, spreadsheets, emails and notes, or a
  description in the user's own words. Maps today's process and what goes wrong in it, designs the new way with skills and tools,
  says where people still decide, writes the skills and brings back the plugin. Use when the user says "Reimagine our invoice
  process", "Reimagine [process] for [organisation]", "Update the plugin for [organisation]", "Turn this transcript into a plugin", "Turn these documents into skills", "Make
  this process agentic", "Here is how we do it today, build the agent for it" or "Reimagine a process". Do NOT use for a made-up
  demo from an organisation's name (reimagination-studio-build-demo), to add evidence to work that already has its skills
  (reimagination-studio-log-work), or to package skills that are already made (reimagination-studio-package-plugin).
metadata:
  version: "2.19.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: reimagine a process

The user has a process or a task, and something that shows how it is done today. They want an agent to do the routine part and people
to keep the decisions. One run takes their material all the way to a plugin they can use in Cowork, through the Reimagination Studio
connector, as the signed-in user.

## What one run gives

| Output | What it is |
|---|---|
| **The plugin** (zip) in `output/` | The checked skills, connected to the systems they use |
| The work in Reimagination Studio (`web_url`) | The evidence, today's process and its problems, the new way, what people still do, what it is worth, and the skills |

Nothing else lands in `output/`. A deck, a movie or sample files are for showing the work to others: only when the user asks for them,
reimagination-studio-build-demo makes them from the same workshop.

## Rules

1. **Their process, not a typical one.** Everything comes from what the user gave or said. What is missing is an open question, never
   a guess that reads like a fact.
2. **Sources.** Only what the user attached, picked or named. Work IQ only when they ask for it, for this work alone. Public research
   only when they ask: otherwise `web_research: false` in every call.
3. **What may be uploaded:** items classified General, Non-Business or Public, unencrypted. Leave out anything labelled Confidential or
   Highly Confidential, and say so. In notes you write, name people by role, without email addresses or telephone numbers.
4. **Three checks:** what better looks like, how it works today, and the new way. Each is one visible chat reply that holds the
   proposal, its link and the question together; then end the turn and wait. Do not use `AskUserQuestion` for them: Cowork can hide
   what comes before it. "Do it all now", "no questions" or "just build it" skips all three. Say in the reply that nobody checked them.
5. **People stay in charge.** A step that spends money, writes to someone outside or changes a record keeps a person's confirmation.
   Never design it away to make the result look smarter.
6. **Not every job needs a skill.** When the Studio answers with a `qualification`, that is the result: say why, and what to do instead.
7. **No duplicates.** Reuse the process and the workshop when they exist; a workshop ID in brackets (`[w_…]`) is the one to use. Give
   every call that creates something a `client_request_id` (a new UUID) and reuse it on a retry.
8. **Jobs.** Long work answers with a `job_id`: call `get_job` with `wait_seconds: 25` again and again until it has `succeeded` or
   `failed`. Never start a step before the one it needs has succeeded. One short line of progress at each milestone.
9. **Style.** Plain global English, or the user's language: short sentences, common words, no hype.

## Step 0. Preflight

Call `get_studio_status`. When `setup.needed` (GitHub Copilot, which runs the Studio's models, is not connected), call `set_up_studio`,
ask the user to finish in its card, and carry on with steps 1 and 2 meanwhile; step 3 waits for the card's message. Without
`guided_analysis` in `capabilities` (an older Studio) there are no checks: follow "Do it all now".

Tell the user the plan in two lines: you read what they gave you, show them how it works today, show them the new way, then build it.
It takes 30 to 60 minutes, most of it waiting, with three short checks from them.

## Step 1. Read what they gave

Read every item in full. Note what starts the work, who does it, the steps, the rules, the systems, what comes out, who checks it, what
goes wrong, and any figures.

- **Nothing given:** ask one thing: "Which process is it, and what shows how it is done today? A transcript, a document, a spreadsheet,
  or describe it in your own words." A description is enough to start: write it down as notes, marked as the user's own description.
- **A recording** (audio or video) cannot go through Cowork. The workshop's Evidence tab in the Studio turns it into text. Use the
  meeting's transcript here when there is one.
- **The user wants a suggestion,** or knows no process yet: hand over to reimagination-studio-suggest-demo, which finds work worth doing.

Turn each item into a file of its own as step 2 of reimagination-studio-log-work says: documents as they are, a transcript in order with
each speaker by role, one description each. With `work_evidence`, set `purpose` where it is clear: `input` for a file the work starts
from, `output` for a finished example, `source` for where the files are. Examples of finished work make the biggest difference to the
skills: when there is none, ask for one later, not now.

## Step 2. Find or start the work

The Studio files work under an organisation. That is whoever the process belongs to: the user's own company or department, or
the one they help. The tools' own names say `customer` for it; say "organisation" to the user. Take it from the material or their words. Ask only when neither says.

`find_customer_processes` with that name. Reuse the process and a workshop that fit; otherwise `create_customer_process`, then
`create_workshop` with the title "<process>, <Month YYYY>", `stage: "post_workshop"` when the material comes from the people who do the
work and `self_serve` when it is only the user's own description (never `pre_workshop`: that stage is for made-up demos), and the
objective in one sentence. Then say in one line: "**Working in:** <organisation> › <process> › <workshop>", linked to its `web_url`.

## Step 3. Check 1: what better looks like

`set_goal` with `draft: true` and what the user said: `outcome` (how it should be), `measures` (up to three, each with `name` and, when
known, `today`, `target` and `by`) and `expect` (what they think is wrong). Never make up a figure for today. When the short job is
done, show the outcome, each measure on a line, and the Goal link. End with: "Use this goal, change it, or do it all now without
confirming?" Wait. `confirm: true` only after they agree; their own words go in with another `set_goal`.

## Step 4. Check 2: how it works today

1. `add_evidence` with the files, at most `limits.max_files_per_call` a call. Keep the reason for each file that is refused.
2. `analyse_workshop` with `scope: "today"`, `depth: "full"` and, as `focus`, what starts the work, who does it and what comes out.
   About 10 minutes.
3. `get_workshop` with `include: ["analysis", "diagnosis"]`. Show at most eight short lines: today's steps in one line; the two or three
   problems that matter most, each with how firmly the evidence shows it; up to three open questions; the Today link, where they can
   correct the map themselves.
4. End with: "Is this how it works? Use it, correct it, or do it all now without confirming?" Wait. A correction goes in as evidence (one
   Markdown file of notes); then run this step again and say what changed.

## Step 5. Check 3: the new way

1. `analyse_workshop` with `scope: "design"`, `confirm_today: true` once they agreed to today, `depth: "full"` and the same `focus`.
   About 10 minutes.
2. `get_workshop` with `include: ["analysis", "suggestions", "case", "diagnosis"]`. With a `qualification`, give its `reason` and `next`
   and stop: no skill, no plugin. A failed or partial job is different: give the error and its remedy.
3. Show, in at most ten short lines:
   - **each skill:** what it does, in one line, who asks for it or what starts it, and where it runs (`routing`): in Cowork when a person
     asks for it, as an Autopilot routine for ongoing work, as an app, or inside an Office document;
   - **the tools:** the systems it reads, and those it changes;
   - **what people still do:** each decision that stays with a person;
   - **what it is worth:** the main measure from today to its target, and whether each figure comes from the evidence or is an assumption;
   - the With agent link.
4. End with: "Build it, change it, or stop here?" Wait. A change goes in as evidence, then design again.

## Step 6. Build it

1. **The tools.** Microsoft 365 is built in. When the analysis suggested servers for other systems, call `build_mcp_servers` with
   `hosting: "demo"` and `hosting_days: 30` (10 to 25 minutes). Each is a stand-in with made-up data, so that the skill can be tried today.
   Nothing reaches the real system.
2. **The skills.** `forge_skills` without `target`, so that each follows its plan, and without `suggestion_ids` when the user wants them
   all (5 to 10 minutes). Never name an imported skill: that replaces the team's own work.
3. **Check every one.** Account for each skill in `forged`, `kept`, `apps` or `failed`. Read `get_workshop` again with
   `include: ["suggestions"]` and compare each plan's `routing` with the actual `target` and its `package_check`. A failed or missing
   check is not a ready skill: report it and leave it out. A plan that runs as an app needs reimagination-studio-package-plugin.

## Step 7. The plugin

`export_cowork_plugin` with the `skill_ids` that passed (Cowork skills and Autopilot routines only, never an empty list),
`include_connectors: true` and `audience: "customer"`, which checks that nothing internal is in it. Continue only when
`validation.passed` is true, with no errors. When it fails only because the package holds an email address or an account number, say
which, and ask: take it out of the skill, or keep it for the user's own organisation (`audience: "internal"`). Never pass that one on to
anyone else.

Then bring the file into `output/` as "Bringing a file back" in reimagination-studio-package-plugin says, with
`working/rs-reimagine/<slug>/` in place of its folder. Confirm it with Glob before you say it is ready.

## Step 8. Reply

Lead with anything that failed or was left out. Then:

- **Your plugin:** `output/<file>`, and for each skill one line: what it does, and a sentence that starts it.
- **What you still do:** the decisions that stay with people.
- **Try it:** in Cowork, Customize, Plugins, Upload, shared with **Only you**. Start a new conversation and say "<a sentence that starts
  it>".
- **The systems:** which connections are stand-ins with made-up data, and until when. The live system replaces a stand-in in the Studio,
  under Build, Connections; then make the plugin again.
- **Before others use it:** run it on two or three finished cases and compare. A check of the package does not prove that the work is right.
- **One next step,** in bold: "Add real examples for <organisation>", with finished cases attached (reimagination-studio-log-work): they
  refine the skills. After that, a pilot with a figure to beat (reimagination-studio-plan-pilot).

## Do it all now

No checks. `set_goal` only with what the user said, never `confirm`. `add_evidence`, then `analyse_workshop` with `scope: "all"` (no `scope`
on a Studio without `guided_analysis`; 10 to 15 minutes), then steps 5.2, 6, 7 and 8. A `qualification` still stops the run.

## Update the plugin after new evidence

For "Update the plugin for <organisation> [w_…]", which reimagination-studio-log-work hands over once new evidence is in. Ask nothing: the user
should not have to do anything twice.

1. Work in the workshop in the brackets, and say so. `get_workshop` with `include: ["case"]` gives the figures before.
2. `list_jobs` with the workshop and `kind: "analysis"`: follow the job the evidence started. With none since the newest evidence, start
   `analyse_workshop` with `scope: "all"` and `depth: "full"`.
3. Read it as in step 5.2, and say what changed: today's process, the skills planned, and the figures before and after.
4. `forge_skills` with the `suggestion_ids` of the plans that changed or have new examples, never an imported one. Then steps 6.3, 7 and 8. Say
   which file the new plugin replaces: the user removes the old version in Cowork first.

## Guardrails

- Never say that the plugin is installed: only the user, or their administrator, installs it.
- Never send, share, schedule or publish anything. A routine for Autopilot is a proposal until someone sets it up.
- Never change a figure from the Studio, or call an estimate a result.
- When a job fails, give its reason and remedy, retry once if the remedy says so, and keep what is done: the workshop holds it.
