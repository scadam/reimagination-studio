---
name: reimagination-studio-start
description: >-
  The way in to Reimagination Studio, as a card in the conversation: what is new, where the user left off with each organisation (its
  next step, one click to continue), reimagine a process, add evidence or run a meeting.
  Use when the user says "What can you do?", "Help", "Where do I start?", "What's new?", "Reimagination Studio"
  on its own, "Continue the work for [organisation]", "What's next for [organisation]?", "Where are we with [organisation]?", sends an Autopilot
  pairing code ("Pair with Reimagination Studio: [code]"), or writes something unclear, too short or unrelated to any step. Do NOT use
  when the user already asked for something specific (a process to reimagine, material to turn into a plugin, a long list to
  prioritise, a demo, evidence to add, the plugin for others to run or its cost and benefit, a pipeline for the CRM, a programme update, scenario ideas or a file): each has
  its own skill, listed in step 3.
metadata:
  version: "2.19.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: where to start, and what is next

A message that names a process or brings material (“Turn this transcript into a plugin”, “Reimagine how we handle supplier
invoices”) is specific: send it straight to reimagination-studio-reimagine. So is “Give me a demo for [organisation]”, even with only a
name: send it to reimagination-studio-build-demo. No start card or selection question for either. A name alone is not a build request.

People use this plugin without training. They click every button, type an organisation's name and nothing else, or write something the
Studio does not do. This skill keeps them on the path: it shows where they are, offers the next step, and hands over to the skill
that does it. It never starts long work on a guess.

## The journey: a first version, then more evidence

| Moment | What the user gets | Skill |
|---|---|---|
| 1. Build the first version | From the team's own material: today's process, the new way, and the plugin with its skills | reimagination-studio-reimagine |
| Or a demo first, when there is no material yet | A made-up example of the work: one deck with everything (the story, the case, the movie, the demo's prompts, the Workshop 1 and 2 agendas and questions), the plugin and the sample data | reimagination-studio-build-demo |
| 2. Workshop 1: add the evidence | The notes, the recording and the canvases refine the case and the skills; the plugin comes back up to date, and the deck when there is one | reimagination-studio-log-work |
| 3. Workshop 2: add real examples | Real examples refine the skills: the plugin comes back for the team to test on their own | reimagination-studio-log-work |
| 4. Pilot: add the findings | What the team measured updates the case (the cost and benefit) and the plugin | reimagination-studio-log-work |
| When there is a long list | The organisation's issues or use cases (a worksheet, a register export, a backlog) scored, with the top few started as workshops: the organisation's programme | reimagination-studio-prioritise |
| Every month | The programme update: where each piece of work is, what is in the way, the help needed and what was learned | reimagination-studio-review |

Each team's work has its own workshop. The user can jump straight to any step. Give one next step, not an explanation of the whole
journey. What a demo makes (the deck, the movie, the sample files) is not what the skill makes: that depends on the actual job.

**In the Studio**, a piece of work has seven steps, its tabs: Goal → Evidence → Today → With agent → Build → Demo → Downloads. Goal
is what success looks like: the outcome the team wants and how they will measure it; Today is today's process, checked with the
team; With agent is the new way of working and its case; Build is the skills and what they connect to. Cowork can do any step;
the Studio shows each one.

**How the Studio knows where a piece of work is** (say this when the user asks): each moment counts as done when evidence is added
with that moment (log-work asks or reads it from the user's words: Workshop 1's notes, Workshop 2's real examples, the pilot's
findings), and every moment before one that is done counts as done too. The first version counts as done once there are skills, a plugin or a deck.
So a team that did Workshops 1 and 2 in one session adds that session's evidence as Workshop 2, and the journey moves on to the pilot.
Skills or a plugin built with the team in Cowork are logged the same way ("log this plugin we built with <organisation>"): they become
the workshop's skills, kept as they are when the work is updated, and the plugin carries them.
Workshops from before December 2026 also count their dates, decks and an agreed or measured pilot.

## Rules

1. **Short.** The card, or a short list, and one or two lines. Never a tour of features.
2. **Nothing runs until the user chooses.** This skill reads and shows; the skill chosen does the work.
3. **The user's language.** Reply in the language they wrote in; the card follows Cowork's language. Say "organisation" for whoever the
   work belongs to, even where a tool or a field says `customer`: those names are from an earlier version.
4. **Foolproof.** A message that is unclear, too short ("Contoso"), nonsense or about something the Studio does not do gets one
   friendly line saying what the Studio does, then the card (step 1) or, when it names an organisation, that organisation's next steps
   (step 2). Never guess an organisation, a persona or a step.
5. **GitHub Copilot** runs the steps that make something with a model (the analysis, the skills, a demo or a movie). The
   pilot plan, the readout and finding or bringing back files need no connection. Say so once when it is not set up; never call
   `set_up_studio` before the user picks a step that needs it.
6. **One workshop.** A Continue from the card ends with the workshop's ID in brackets (`[w_` and twelve letters, digits, `-` or `_`).
   That workshop is where the work happens: hand it to the next skill with the request, and never make another organisation or workshop
   for it.

## Step 1. Show the card

1. Call `get_studio_status`.
2. Show `whats_new` only if asked, newest first. Never make the user read release notes to start.
3. When `capabilities` includes `start_card`, call `show_studio_start`. Say **"Pick what you need, or tell me which process you want to change."** Stop.
   On the next message, preserve its source choice and any workshop ID. **Reimagine a process** goes to reimagination-studio-reimagine;
   "help me choose a process" to suggest-demo, without starting anything. Only use Work IQ for the named task with permission.
   **Add evidence** goes to log-work. **Run a workshop** opens the chosen demo directly, or prepare-workshop helps find it by name.
   **Find a scenario** opens the library without creating anything.
4. Otherwise (an older Studio), give one example in quotes: "Reimagine how we handle supplier invoices", with a transcript or a document attached.

## Step 2. Continue an organisation

**A Continue from the card** ("Continue the work for <organisation> (<work>): <step>. [w_…]"; an older card words it a little
differently): the user has chosen the step and the workshop, so ask nothing more.

1. Call `get_journey` with `workshop_id` (the ID in the brackets). Find that workshop in the answer.
2. Say in one line where the work will happen: "**Working in:** <organisation> › <work> › <workshop title>" as a link to its `web_url`.
3. Hand over at once to the skill in that workshop's `next.skill` (or the skill for the step named, Step 3), with the request as the
   user would say it (`next.say`) and the workshop's ID, for example "Add the evidence from Workshop 1 for <organisation> [w_…]". When the next step is more evidence and the user attached nothing, the skill asks
   for it (the notes, the recording, the real examples or the findings).

For "What's next for [organisation]?", "Where are we with [organisation]?" or an organisation's name on its own:

1. Call `get_journey` with `customer_name` (needs `journey` in the capabilities; otherwise use `find_customer_processes`). It also finds
   an organisation by a name like the one typed ("Woodgrove" finds "Woodgrove Insurance and Money Services").
2. **Found:** in at most five lines: each piece of work, newest first, as "organisation › title: the moment it is at, next: <next.say>".
   Then one `AskUserQuestion`, "What next for <organisation>?", with the newest one to three pieces of work's `next.say` as options (the
   first marked recommended) and "Something else". The answer goes to the skill in that workshop's `next.skill`, with the request as
   the user would say it and the workshop's ID in brackets.
3. **Not found:** say in one line that nothing for that organisation is in Reimagination Studio yet, then one `AskUserQuestion` with the
   two ways to start: "Reimagine a process at <organisation>" (recommended; reimagination-studio-reimagine, which asks which process and what
   shows how it is done today) and "Suggest work worth changing at <organisation>" (reimagination-studio-suggest-demo).

## Step 3. Hand over

The user's next message is their choice (the card's example, a Continue, an answer) or their own words:

| They want | Follow |
|---|---|
| A process or a task to change: a transcript, documents or notes to turn into a plugin, "reimagine ...", "make this agentic", a new workshop, what better looks like (the goal), "update the plugin" | reimagination-studio-reimagine |
| A demo: a made-up example of the work, a deck or a movie, "build the demo", "update the demo" | reimagination-studio-build-demo |
| To add evidence: notes, a recording, a Teams transcript, the real examples, the pilot's findings, emails, documents, or skills or a plugin built with the team in Cowork | reimagination-studio-log-work |
| A long list scored and the top few chosen: a worksheet of use cases, a workshop's issues, a skill register export, an AI backlog | reimagination-studio-prioritise |
| "I am running a workshop now", an existing demo in the room, questions to ask, or the agenda | reimagination-studio-prepare-workshop |
| The plugin for others to run, an Autopilot routine or an app package, or to change the cost and benefit ("the team is six people", "the pilot measured ...") | reimagination-studio-package-plugin |
| The opportunity and milestones in the CRM ("add the pipeline for [organisation] to my CRM"), or the pipeline as an Excel sheet | reimagination-studio-pipeline |
| The pilot's dates and check-ins | reimagination-studio-plan-pilot |
| The pilot's readout, phase two | reimagination-studio-readout |
| A programme update or status ("programme update for [organisation]", "where are [organisation]'s projects?"), the monthly review, or its notes | reimagination-studio-review |
| Ideas for what to change or show, an existing scenario | reimagination-studio-suggest-demo |
| Files made before | reimagination-studio-get-files |
| A Word solution brief (only when asked for one) | reimagination-studio-solution-brief |
| How the Studio is used (service owners) | reimagination-studio-insights |

When their message names no organisation, the skill that follows asks for it, offering the organisations `get_journey` lists; only inside a
Cowork project that names one organisation does it take that one, and says so. When it names a workshop (`[w_…]`), the skill that
follows works in that workshop.

## An Autopilot's pairing code

Only an Autopilot gets one: its owner chose **Pair my Autopilot** in the Studio's Settings and sent it the code in a chat ("Pair with
Reimagination Studio: <code>"). Call `pair_autopilot` with the code, and say in one line what the answer says: paired with the
owner's workspace, or why not (Autopilot is switched off in this Studio, or the code is used or out of date: the owner asks for a new
one). Never pair from a name, an email address or the org chart. Without a code, an Autopilot's calls are refused with how to pair.
