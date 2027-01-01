---
name: reimagination-studio-build-demo
description: >-
  Builds and delivers a Cowork demo. "Give me a demo for Contoso", "make me a demo for [organisation]" or
  "build a demo for [organisation]" needs only its name. Choose the work and return the plugin ZIP, PowerPoint
  deck with the movie embedded and sample files ZIP without asking questions. Also use for "I am meeting [team] at
  [organisation] and need a demo", a demo of a named task, "Do it all now", "Do everything", "retry the
  demo", "update the demo", "make a video and PowerPoint", an extra movie language or a build from the scenario
  library. Do NOT use to turn a team's own transcripts or documents into a plugin (reimagination-studio-reimagine), for
  suggestions only (reimagination-studio-suggest-demo), logging evidence
  (reimagination-studio-log-work) or fetching existing files (reimagination-studio-get-files).
metadata:
  version: "2.19.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: build the demo

Work through the Reimagination Studio connector as the signed-in user. Never claim a live run or install anything.

## A demo from just a name — take this route first

**“Give me a demo for [organisation]” is a build request.** With one organisation and no other direction, **do it all
now**. Do not show a picker, wait for a persona, ask for documents or pilot details, or use Work IQ
or the web. No guided pauses. This does not apply to asking for ideas, an existing workshop or files, a specific
task, supplied evidence or a request for guidance or research.

1. Call `get_studio_status`. Only a required sign-in interrupts the build: use `set_up_studio` and resume after
   connection. With `customer_demo`, call `build_customer_demo` once with `customer_name` exactly as given and a
   fresh UUID `client_request_id`. Reuse it for transport retries. This job does the selection and build on the
   Studio. Skip steps 0–9. Follow `get_job` with `wait_seconds: 25` until finished. Do not start a second job.
2. On success require `plugin.validation.passed`, no errors, `film.status: "made"`, `film.embedded_in_deck: true`,
   `deck` and `demo_documents`. Find this skill's helper as in step 0.4. Follow **step 10** for exactly those three
   files, then step 11 with `meeting` and `web_url` from the result. Label the selected job an illustration. Name
   the plugin, deck with embedded movie and sample ZIP as links to the actual outputs. No separate movie or brief.
3. If the job fails, give the reason and the next step. Keep its `workshop_id` to resume. A transfer failure is not
   a reason to rebuild: retry only missing files. Never call an incomplete pack ready or generate substitutes.
4. On older Studios without `customer_demo`, use `find_scenarios` to select one plausible, recurring file-based job
   from the published library. Use a transferable role if the industry is unclear. Use this as a hypothesis in the
   ordinary pre-workshop flow below, interactive size, do it all now. No account research or selection question.

## Other builds

For a specified task, guide the user through two checks by default. **Do it all now** skips pauses, not qualification or validation.

**Before the first meeting is a normal time to build.** A Studio workshop is a workspace, not a meeting that must have happened. Use `pre_workshop` for a first conversation or a hypothetical organisation. The user's description of the task or a chosen library example can define the work. Demonstrate it on labelled synthetic inputs. The pilot owner, baseline, measure, funding and review date are discovery questions, not prerequisites. Never claim the organisation confirmed the example or fabricate evidence to get past a check.

## Outputs of one run

Up to three files land in `output/` for qualifying work (step 0: **V** video and PowerPoint, **I** interactive, the default, **E** everything). Later evidence updates the same work. A useful recommendation not to build is a successful outcome too.

| Output | Sizes |
|---|---|
| The workshop in Reimagination Studio (`web_url`): the evidence, the goal, the process maps, the diagnosis, the case, the demo design and its movie, the skills and demo servers when made | V I E |
| **The deck** (PowerPoint, internal): the story and the case, the movie on its video slide, the demo with every prompt in the speaker notes, the process maps, the skills, Workshops 1 and 2 (agendas; questions in the notes) and the pilot plan | V I E |
| **The sample data** (zip): just the synthetic inputs needed to complete this task | I E |
| **The plugin** (zip): only checked Cowork skills and Autopilot routines, with demo connectors in E | I E when eligible |
| A one-minute story and a pilot decision. Keep detailed figures in the internal case unless asked | V I E |

Nothing else lands in `output/`. A Word brief, the video on its own or the movie in another language come only when the user asks (reimagination-studio-get-files, reimagination-studio-solution-brief).

## Rules

1. **Keep it short.** In guided mode show the actual proposal and its Studio link in the same visible chat reply as the question, then wait (`references/guided.md`). Never a bare confirmation or hidden progress note. Never guess a recipient, approval or data location.
2. **Sources:** follow the user's scope through every skill and call. Use Work IQ only when requested for this task. Use public research only when allowed; otherwise set `web_research: false` throughout and skip external research steps. A file or prior search is not consent. Only unencrypted General, Non-Business or Public material, roles not names, no contact details. Report refusals.
3. **Nothing leaves:** never send, share, post or publish anything outside the user's own Cowork folders. The deck is internal until the user has reviewed it.
4. **Few files, one next step:** only the files in the table above, one deck at most, no Word documents and no notes files; the reply ends with one next step.
5. **No duplicates:** reuse the process and the workshop when they exist; a workshop ID in brackets (`[w_…]`) is the one to use. Give every call that creates something a `client_request_id` (a new UUID); reuse it on a retry.
6. **Jobs:** follow each job with `get_job` (`job_id`, `wait_seconds: 25`) until it is `succeeded` or `failed`, calling again at once. Never start a step before the steps it needs have succeeded.
7. **Progress:** one short line at the start and at meaningful milestones or blockers. No transcript of tool calls.
8. **Failures:** report the error and its remediation; retry once only when the remediation says so (step 10: three attempts a file); otherwise carry on with what does not depend on it, and say what was skipped.
9. **Figures:** quote the case exactly as the Studio states it. Never invent a figure, and never change one to make the case look better.
10. **Style:** plain global English (or the user's language): short sentences, common words, no hype, names rather than codes.

## Companion files

Paths are relative to this skill's folder (`SKILL_DIR`). Read each at its step.

| Step | Files |
|---|---|
| 0 | `references/sizes.md`: the three sizes; `references/update.md`: updating the demo after new evidence |
| 4, 5 and 9 | `references/guided.md`: the two checks, do it all now, and the movie's style and languages |
| 0 to 10 | `references/run.md`: every tool call, its arguments, how long it takes, older Studios and each error |
| 6 | `references/case-check.md`: how to read and challenge the case and the diagnosis |
| 9 and 11 | `references/demo-pack.md` |
| 10 | `references/files.md`, `scripts/fetch_artifact.py`: bringing the deck, the documents and the plugin into `output/` |

## Step 0. Preflight

1. Call `get_studio_status`.
   - `setup.needed` (GitHub Copilot, which runs the Studio's models, is not connected): call `set_up_studio`, tell the user in one line to finish in its card, and carry on with steps 1 to 3. Before the goal's draft (step 4), wait for the card's message that the Studio is set up, then call `get_studio_status` again.
   - `setup.suggested`: call `set_up_studio` once and carry on without waiting.
   - An older Studio: follow "Older Studios" in references/run.md.
   - Note `features.demo_production`, `quotas.concurrent_jobs`, and the `capabilities` `output_scopes`, `scenario_fit`, `process_grounding`, `goal`, `goal_outcome`, `guided_analysis`, `film_styles` and `film_languages`.
2. **The size** (`references/sizes.md`): the **Interactive demo** unless the user's words choose **Video and PowerPoint** or **Everything**. Never ask; record the size as an assumption when you chose it.
3. **Guided or do it all now** (`references/guided.md`): guided, unless the user says "do it all now" (or "no questions", "just build it"), a skill hands over asking nothing, or the Studio lacks `guided_analysis`.
4. Find this skill's folder: `find / -path "*reimagination-studio-build-demo/scripts/fetch_artifact.py" 2>/dev/null` (`SKILL_DIR` is two levels up). Work in `working/rs-demo/<organisation-slug>/`; publish to `output/` only at the end.
5. Tell the user the plan and the time in two lines: the brief, the workshop, the two checks (guided), the analysis, the case check, their size's steps and the pack.
6. **Retry a stopped pre-workshop demo:** see "Resume a stopped demo" in `references/run.md`. Reuse the work. **Update after new evidence** from log-work: follow `references/update.md` instead of steps 1 to 6, then go on from step 7.

## Step 1. Gather the context

Read every attached file in full. From the user's words take the organisation, the team or business unit, whom they are meeting, by role ("the CFO"), when and for how long, any process, KPI or system they name, what success would look like for the team (the outcome they want, and any figure to move: today, the target, by when), what they expect to find, and any movie style or other language they ask for.

- From the scenarios app or a chosen library skill: `prepare_cowork_demo` with its `skill` and the user's details. Always pass `stage` and `look_in_microsoft_365` (false unless requested). Use `brief_inputs` and the labelled `evidence_file` (save its content as Markdown if needed). If the reference file is unavailable, say so and use the returned brief inputs, not a recreated file. No ZIP download is required for a tailored build.
- Otherwise, with `scenario_fit`, use `find_scenarios` for the job, industry and role. For a close `cowork` match use `prepare_cowork_demo` as above. Name a close `library` match. If neither fits, start from the user's description and permitted material.
- Only with the corresponding permission, consult relevant Work IQ material or public facts. If unavailable, use the supplied examples and label what remains unknown.
- `find_customer_processes` for the organisation. Reuse an existing workshop for the process, from step 4. Reuse an existing pack only when current, its targets and checks verified (references/run.md), and the user did not ask for a fresh one. A file listed by `list_artifacts` alone does not prove that.

## Step 2. Choose the process

Identify the operator, not just the buyer. Walk through a representative instance: trigger, inputs, rules, finished work and reviewer. Use the real example when available. For a guided choice, suggest a role and task and wait. Cowork fits repeatable work with linked steps and a checkable result. Explain what Chat would leave the person to repeat. If there is no material advantage, give the Chat prompt or better route instead.

## Step 3. The brief, for the Studio

Follow reimagination-studio-solution-brief **for the Studio** with the stage and source choices. Distinguish what the example demonstrates from what the team must confirm. Use only the checked copy to share in `working/`, not `output/`. Skip its step 8. If there is no qualifying job or the brief fails validation, report why and stop before upload.

## Step 4. The process, the workshop and the goal

1. Reuse the process from step 1 when its name matches; otherwise `create_customer_process` with the organisation, the process, the business unit, the industry and `account.tpid`, the account number, when known (one organisation for each number), with any other `account` links the user gave.
2. Reuse a workshop for the same process when it exists; otherwise `create_workshop`: title "<process> demo, <Month YYYY>", `stage` (`pre_workshop`, usual for a demo; `post_workshop` after meeting the team), the objective (a Cowork demo of the process for the people being met), and the buyer and the persona by role.
3. **What success looks like** (with `goal`). Guided: **check 1** of `references/guided.md`: draft the outcome and its measures with `set_goal`, with the ideas the user expects to find, show them, and confirm them with the user; the session's agenda only when a working session with the team is planned. Do it all now: `set_goal` only with what the user said. A reused workshop whose goal is confirmed (`goal.confirmed_at`) keeps it, unless it has no `outcome` (agreed before 2.18.0): then check 1 runs for it.

## Step 5. The evidence and the analysis

1. `add_evidence` with the brief's copy to share (`kind: "solution_brief"`, never the full brief), any labelled reference and the user's approved examples. Classify and describe each, using its `purpose` when supported (references/run.md). Report refused files. Carry exact locations, instructions and schedules into the notes, not the synthetic files.
2. The analysis: `depth: "full"`, `web_research` as authorised, and as `focus` the operator, trigger, inputs, method, result and reviewer. Before discovery include "Illustrative pre-workshop demo; synthetic inputs, pilot terms to confirm." Keep unattended work distinct.
   - **Guided:** **check 2** of `references/guided.md`: `analyse_workshop` with `scope: "today"`, show today's process and the verdict on each idea, then, once the user confirms it, `scope: "design"` with `confirm_today: true`. About 10 minutes each.
   - **Do it all now:** `analyse_workshop` with `scope: "all"` (no `scope` on a Studio without `guided_analysis`). About 10 to 15 minutes.
3. `get_workshop` with `include: ["analysis", "storyline", "suggestions", "case", "diagnosis", "grounding"]`. Apply **Check the route** in references/run.md. With a `qualification`, give its `reason` and `next` and stop. Otherwise summarise the problems, changes, sources, practice gaps, human decisions and proposed routes.

## Step 6. Check the case, and build the demo servers meanwhile

Start what the size needs, then wait for each (they do not depend on each other):

- `review_case` with the same `web_research` choice (about 8 minutes): the deck carries the case.
- **Everything** only: `build_mcp_servers` with `hosting: "demo"` and `hosting_days: 30` when the analysis suggested servers (10 to 25 minutes). When none was suggested, the demo runs on files: say so.

Then follow references/case-check.md. Report the case as the Studio states it, with your challenge where a check finds one. The organisation's own figures from the user (a team size, a volume, a baseline) go into the case with `adjust_case`: report what changed. A challenge with no figure from the user stays in words. Report each server with its `expires_at`.

## Step 7. The skills

**Interactive demo** and **Everything** only. After step 6, follow **Forge and verify** in references/run.md. By default omit `target` on `forge_skills` so each plan keeps its route. Preserve imports. Only a deliberate, explicitly requested supervised demo may override a named routine. Check actual targets, package checks, `kept`, `apps` and `failed` (5 to 10 minutes).

## Step 8. Before the pack

Never package a partial, mismatched or unchecked build as complete. Apply the fallback in references/run.md. Continue only with independent outputs; identify every omission. A deck and movie need no plugin.

## Step 9. The demo pack

`produce_demo` with the workshop, `scope` for the size (leave it out on a Studio without `output_scopes`), `plugin_audience: "customer"` when references/update.md says so, `film_style` and `film_languages` only when the user asked for them (references/guided.md), and a `client_request_id`. 5 to 15 minutes, a few more for each language. Follow the job with `get_job`; tell the user its step every few minutes.

Then read references/demo-pack.md, "Reading the result", for `deck`, `plugin` (report its `validation`), `demo_documents`, `film` (the deck is made either way), `film_languages` and `design`. The `video` and the movies in other languages stay in the Studio: the deck plays the movie.

`RATE_LIMITED` (the day's packs are used up) or `FEATURE_DISABLED`: follow "Without the demo pack" in references/demo-pack.md.

## Step 10. Bring the files back

Follow references/files.md for the deck, sample data and **only a plugin that passed validation** (references/demo-pack.md). Use `get_artifact`, `scripts/fetch_artifact.py` and `CopyArtifact`; confirm each file with Glob in `output/`. Publish nothing else.

## Step 11. Reply

**Give the user words they can say in a minute**, not a build report. Lead with any missing or failed part, how to fix it,
or a material assumption. Never call a generated pack a successful run. A supervised demo is not an enabled automation.

Use `design.meeting` (older Studio: `persona`, `premise`, first step's `documents`, `shows`, `value` and the case).
Link the title to `design.web_url`. Four short lines, roughly 100 words:

1. **The job:** who needs what by when and what is at stake. Name the input to open.
2. **Why a skill:** the two or three things it does with that input which a one-off prompt would leave the user to specify or repeat.
3. **Show the result:** name the finished work and exactly where to point. Explain the next human decision. Only discuss an exception if it changes that decision.
4. **Worth a pilot?** Give a sourced baseline and proposed target if known, and `estimated_credits` as a planning range, not a quote. Ask what change and credits per accepted result would justify continuing. Never invent a number.

Then one line linking only the files actually published, with their audience. One next action: upload the validated
plugin, unzip the samples and try the first ask in a fresh task, or view the concept movie for a concept-only demo.
After an update, say what changed. Keep further prompts, sources, pricing and checks in the Studio or notes unless requested.

## Guardrails

- Never change, round up or restate a figure differently from the Studio; challenge it in words instead.
- Always attempt verified delivery in Cowork. Never blame file size or use a short-lived download URL.
- Never claim the plugin is installed in the user's tenant: only the user, or their administrator, installs it there.
- Do not replace a stopped Studio job with a local generator or a generic pack. If the user wants the original library files, follow reimagination-studio-get-files and label them as generic.
- Never name a source, a practice or a review finding the Studio did not return (`grounding`, `diagnosis.practice_gaps`, `design.expert_review`).
- A job that runs for twice its estimate: stop waiting, give the user its `job_id` (`list_jobs` finds it later) and carry on with what does not depend on it.