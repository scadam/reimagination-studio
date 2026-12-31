---
name: reimagination-studio-suggest-demo
description: >-
  Suggests work worth changing, by role and job, or browses the scenario library, without building. Use for "help me choose a process",
  "where should we start?", "what could Cowork do for our finance team?", "I am meeting [customer]'s CFO, what do you suggest?", "what
  demo should I show?", "show me the Cowork scenario library" or "find a scenario". Do NOT use for a request to make or deliver a demo, even when only a
  customer name was supplied. Send that straight to reimagination-studio-build-demo.
metadata:
  version: "2.18.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: suggest work worth changing

If asked to **give, make or build** a demo for a customer, hand over immediately to reimagination-studio-build-demo,
even without a role or task. The following steps are for ideas and browsing only.

The user knows the team, or whom they are meeting, but not which work to take on. The Copilot Cowork scenario library (https://aka.ms/cowork-scenario-library) holds ready-made Cowork skills: each starts from one prompt, is for one persona in an industry and a function, runs four tasks on made-up sample files and comes with a movie of Cowork doing the work and an example of what it makes. It is read live, so new skills show as soon as they are published. The Studio's scenario library holds reviewed packs ready to personalise. This skill says how closely they fit, opens the Copilot Cowork scenario library in the conversation, points to the skills that fit, and lets the user choose; when nothing fits closely it says so and offers a new customer-specific scenario. The build itself is reimagination-studio-build-demo.

## Rules

1. **Suggestions, not decisions.** The user may pick a skill, ignore them all, or bring their own documents and context. Never start building until they have chosen.
2. **The skills are references.** Their sample files and results are made up; never present them, or anything in them, as the customer's.
3. **Short.** One line to open the app, one line for each suggestion, then wait. Do not describe every skill.
4. **Style:** plain global English (or the user's language): short sentences, common words, no hype.

## Step 0. Preflight

Call `get_studio_status`. If `capabilities` lacks `cowork_scenarios`, this Studio has no scenarios app: ask the user what the people they are meeting care about, then hand over to reimagination-studio-build-demo with that. Note whether `capabilities` include `scenario_fit` (step 2). With `library_skills` the app and its tools are the Copilot Cowork scenario library and take a skill by its name (`skill`); a skill's `scenario_id` works everywhere, and is all an older Studio takes.

## Step 1. Read the request

If asked simply to browse, open the library at once. Otherwise start with the audience and the work, not a product.
Use the given material. Search the user's Microsoft 365 context only when they requested Work IQ, scoped to that account
and task. If it is unavailable, say so. Never treat a library example as customer evidence. Carry source restrictions
through every hand-off, including requests from an earlier card.

When the user knows neither the job nor the persona, ask one thing: "Which customer or team are you meeting, and what
do they want to improve?" A buyer is not necessarily the person doing the work. Use the answer, stated inputs and approved
sources to identify the operator, reviewer and budget owner. If evidence is thin,
offer hypotheses to confirm, not fictitious facts.

## Step 2. How closely the scenarios fit

When `scenario_fit` is there, call `find_scenarios` first, with the work or the pain in the user's words as `query`, the `industry` and the `persona_role`. Each result says how closely it fits (`fit`: `close`, `related` or `loose`, with the words it `matched`); the Copilot Cowork scenario library's skills are in `cowork_scenarios`, each with its `skill`. `best_fit` names the closest (`source`: `library` for the Studio's scenario library, `cowork` for a skill, with its `skill`) and `next_step` says what to do.

- **Something fits closely** (`best_fit` with `fit: "close"`): carry on to step 3, and lead with it.
- **Nothing fits closely** (no `best_fit`, or one that is only `related`): name the nearest if there is one. Offer **Build a new scenario for [customer]** or **Show me the nearest scenarios**. For the first, pass the chosen work, stage and permitted sources to reimagination-studio-build-demo. Before the first meeting, a description of the role, inputs, rules and checkable result can support a synthetic demo. No customer files or agreed pilot are required. For the second, continue to step 3.

## Step 3. Open the scenario library at the right place

Call `browse_cowork_scenarios` with what narrows it best: the `skill` of the best Cowork fit when there is one, else `industry` (for example `financial-services`) when the customer's industry is clear, else `function` (for example `finance` for a CFO, `risk-and-compliance` for a risk officer), or a `query` from what they care about ("variance commentary", "board papers"). The app opens in the conversation and can go full screen; its answer names the skills it opened at.

Recommend one role and recurring task, then at most two genuinely different alternatives. Each line: **role · input → finished work ·
why the buyer cares**. Name one source or label it a hypothesis. For the recommendation, say what makes a reusable method worthwhile
over a single prompt. If Chat suffices, say so and give a useful prompt. Never fill a quota or infer a role from the industry alone.
Use `find_scenarios` and the app's answer, not invented examples. If uncertain, ask what one input looks like and who checks the result. Before discovery, offer a representative example to confirm.

Tell the user in one line: watch a skill's movie, open it for its prompt, sample files and what it makes, and choose **Build this demo** on the one they want, or tell you what they have in mind instead. Then stop and wait.

If the app cannot show here (the tool answers but nothing appears), list the two or three suggestions with their `skill` and ask the user to choose one or to describe their own.

## Step 4. Hand over

- **The work is the user's own process:** follow reimagination-studio-reimagine with it. A skill they liked shows what good looks like; their own
  material says how the work is done.
- **The user chose Build this demo:** the app sends "Build a new Cowork demo from the Copilot Cowork scenario library skill "…" (skill: …; scenario_id: …; …)" as their next message. Follow reimagination-studio-build-demo with it.
- **The user named a skill in words:** follow reimagination-studio-build-demo with that `skill`, the customer and the people being met.
- **The user chose a new scenario, or gave their own documents, meetings or context instead:** follow reimagination-studio-build-demo with those; the skills were only suggestions.
- **The user wants to try a skill themselves:** the app's **Skill** and **Sample files** buttons download them (reimagination-studio-get-files brings them into the output folder too); in Cowork, Plugins > Add > Upload adds the skill, then a new conversation with the sample files and the skill's prompt runs it.
- **The user only wanted ideas:** stop. Remind them in one line that "reimagine [process]", with a transcript or documents, turns their own work into a plugin when they are ready, and "build a demo for [customer]" makes a made-up example to show.
