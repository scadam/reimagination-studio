---
name: reimagination-studio-prepare-workshop
description: >-
  Prepares Workshop 1 or Workshop 2 of a team's work: the agenda and the questions that matter most, in the reply, from the one deck
  that already carries both workshops (each slide's questions in its speaker notes). It makes no workshop deck: the deck comes back up
  to date only when the user asks for it. In the room, it suggests what to ask next from the running notes. Use when the user says
  "Prepare the workshop for [organisation]", "prepare Workshop 1 (or 2) for [organisation]", "the questions for Workshop 1", "the agenda for
  Workshop 2", "I am running a workshop now", "open the existing demo" or, with notes, "what should I ask next?". Do NOT use to build or update the demo (reimagination-studio-build-demo)
  or to add the evidence from a workshop (reimagination-studio-log-work).
metadata:
  version: "2.16.3"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: prepare the workshop

## Live meeting shortcut

When the user is in the room, skip preparation. Use the workshop ID or find the organisation and team's workshop with
`get_journey`. If ambiguous, show short choices by team; never pick the newest on a guess. Read `get_demo_design`
without `documents`. Give its **Open Demo** link, then at most four spoken lines from `meeting`:
the role and job; the inputs and why the repeatable skill matters; the finished result to open and who decides;
one question about the outcome and credits per accepted result. If `meeting` is absent use `persona`, the first
step's files, `shows` and `value`. Name a target as a target, never a result. The concept movie illustrates the work;
only a live run proves the output. Never show internal account figures.

If missing or stale, say so. Link to the existing workshop and ask what a completed case looks like. Do not run
analysis, regenerate anything, upload evidence, record attendance or move the journey on. Then stop.

One person leads each workshop and another records. They may be hours apart. Workshop 1 gathers the evidence;
Workshop 2 refines the skills with real examples, so that the team leaves with a plugin to test on their own.
Both run from the one deck the demo made: its Workshop 1 and Workshop 2 sections carry the agendas, and each slide's speaker notes
carry its questions. This skill says what matters most for the session, and during it suggests the next question.

## Rules

1. **One deck, no new files.** The deck the demo made carries both workshops: present it in Presenter view and hide the slides the
   room does not need (each workshop is a PowerPoint section that opens with its agenda). Bring it back only when the user asks for it.
2. **The guardrails of the room:** one headline outcome and one owner; never hours saved; money only if the sponsor asks (the case goes
   to the sponsor afterwards); roles, not names; every figure says where it comes from.
3. **No duplicates:** the workshop continued (a workshop ID in brackets, `[w_…]`) is the one to prepare, never another.
4. **Say where you are working:** "**Working in:** <organisation> › <work> › <workshop>", linked to the workshop's `web_url`.
5. **Style:** plain global English (or the user's language): short sentences, common words; a short reply.

## Step 0. Which workshop, and which session

1. `get_studio_status`: it needs `workshop_pack` in `capabilities`.
2. **Live in the room:** when the user gives running notes and asks what to ask next, go to "In the room" below.
3. **The workshop:** with a workshop ID, `get_journey` with that `workshop_id`. Otherwise `get_journey` with the organisation: several
   workshops, one `AskUserQuestion` ("Which work?").
4. **No demo yet** (the journey's `demo` moment is not done): hand over to reimagination-studio-build-demo, "Build the demo for
   <organisation> [w_…]": the deck it makes carries both workshops. Stop here.
5. **Which session:** Workshop 2 when the user says so or the journey's `current` is `workshop_2`; otherwise Workshop 1.

## Step 1. What matters most

`get_question_bank` with the workshop. Write no file. For the reply take, roles only:

- **What success looks like,** when the workshop has a goal (`get_workshop`: `goal`): the `outcome` in one line and each of its
  `measures` (today → target, by when), and whether the user confirmed it. It frames the session: a measure with no figure for
  today is a question for Workshop 1. A goal from before contract 2.18.0 has no outcome: give its objective in one line instead.
- **Workshop 1:** the three sponsor questions that matter most (`questions.sponsor`) and the three steps of today's work with the most
  to learn (`kit.steps`), each with what to listen for; the agenda in one line (`questions.workshop1`: the sections and their minutes).
- **Workshop 2:** what to settle (`questions.settle`), what is still open (`questions.open`) and the real examples to ask the team
  to bring (a few of each file the skills read and write: `kit.documents`; redacted is fine, the layouts matter, not the contents).

## Step 2. The deck, only when asked

When the user asks for the deck, or none is in `output/` from the demo: `create_presentation` with `style: "executive"`,
`variant: "internal"` and a `client_request_id` (a few minutes; follow it with `get_job` and `wait_seconds: 25`), then bring it back
into `output/` in parts as reimagination-studio-get-files does (its `scripts/fetch_artifact.py`), and publish it with
`CopyArtifact(surface="output", ...)`. Never tell the user to download a deck from the Studio or a link.

## Step 3. Reply

- **Working in:** the line from rule 4.
- The session's part of the deck in one line ("Workshop 1 starts at its agenda slide; each slide's questions are in its notes").
- What matters most, from step 1.
- In the room: "Paste your notes and ask what to ask next" suggests the next question as the session goes.
- **One next step**: after Workshop 1, "Add the evidence from Workshop 1 for [organisation]"; after Workshop 2, "Add the real examples from
  Workshop 2 for [organisation]" (reimagination-studio-log-work: they refine the case and the skills and bring the deck and the plugin up
  to date).

## In the room: what to ask next

The user pastes the session's running notes (roles, not names) and asks what to ask next.

1. Call `next_questions` with the workshop, the notes and `limit: 3`. It answers in milliseconds, with no model, and stores nothing.
2. Reply in a few lines: the three questions to ask next, each with why (a step nobody has mentioned, a probe not yet answered, a KPI
   with no baseline, a role not yet named); then one line on what is covered (steps spoken about, KPIs with a figure, roles named).
3. Do not log the notes: after the session, "Add the evidence from Workshop 1 for [organisation]" adds them as evidence, de-identified.
