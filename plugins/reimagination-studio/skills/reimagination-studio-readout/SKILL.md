---
name: reimagination-studio-readout
description: >-
  Records the pilot check-ins and its readout: each KPI's result against the baseline, the use (active people in the cohort,
  runs on the workshop's work and on people's own work, credits against the budget), phase two (the rest of the team and the next
  personas from the library) and the decision on who funds it. Records the figures in Reimagination Studio, brings the case's cost and
  benefit up to date with the measured results and logs "usage reported"; the one deck then shows the results. No new deck: the one
  deck comes back up to date only when asked. Use when the user says "Readout for [organisation]", "pilot readout for [organisation]", "log the
  pilot check-in for [organisation]" or "phase two for [organisation]". When the decision is to scale, it hands over to
  reimagination-studio-package-plugin. Do NOT use to plan the pilot (reimagination-studio-plan-pilot), to add the pilot's findings
  (reimagination-studio-log-work) or to add other evidence.
metadata:
  version: "2.13.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: the readout

The pilot ends with a decision: scale it, add the next work, or stop and rethink. The readout shows the KPIs against their baselines,
how the pilot used Cowork and what phase two would be: once recorded, the one deck's readout slides show them. At a weekly check-in,
the same skill records the figures.

## Rules

1. **Measured figures only.** Each result and each usage figure comes from the user, a file they give (a usage export, a tracker) or
   their own Microsoft 365 content, with its source. Never estimate a result; a KPI not measured yet stays "not measured".
2. **Roles, never names**, and no contact details.
3. **Your own figures stay internal:** how the work is funded and sold appears only in the reply, never in the deck for the sponsor.
4. **No duplicates:** give every call that creates something a `client_request_id` and reuse it on a retry.
5. **Style:** plain global English (or the user's language): short sentences, common words; a short reply.

## Step 0. Preflight and the workshop

`get_studio_status` (needs `workshop_pack`; the readout deck runs no model). The workshop: a workshop ID in brackets (`[w_…]`, from the
start card's Continue or the skill that handed over) names it; otherwise `find_customer_processes` with the organisation, and with several
workshops one `AskUserQuestion`, the one with a pilot plan first and recommended. `get_workshop` with the workshop to read its pilot.
Say in one line where you are working: "**Working in:** <organisation> › <work> › <workshop>", linked to its `web_url`; the reply starts
with it too.

## Step 1. The figures

From the user's words and any file they give: each KPI's result (by the plan's KPI names), and the use: active people, runs on the
workshop's work (focused), runs on people's own work (free), credits used and the credit budget, and the date they were read.
When nothing measured is given, ask one `AskUserQuestion` for the headline KPI's result and the active people, with "Not measured yet"
as an option.

## Step 2. Record them

1. `plan_pilot` with the workshop, `kpis` (each `name` with its `actual`) and `usage` (`active_users`, `focused_runs`, `free_runs`,
   `credits_used`, `credits_budget`, `at`).
2. `record_outcome` with the workshop, `event: "usage_reported"`, today's date and `metrics` (`cowork_users`, `tasks_per_month`,
   `returning_users` when known). At the start of the pilot, `event: "pilot_live"` instead.

A weekly check-in ends here: reply with what was recorded and what moved since the last one.

3. **The cost and benefit, at the readout:** when a KPI's result was measured and `get_studio_status` lists `case_adjust`, call
   `adjust_case` with an `instruction` that gives each measured result with its baseline and who measured it, by role ("Pilot result,
   measured by the operations lead over six weeks: on-time recovery 83% against a baseline of 61%"), and follow it with `get_job` and
   `wait_seconds: 25` (2 to 4 minutes; it runs on the user's GitHub Copilot). The case's money, cost and return then rest on what was
   measured. A KPI not measured yet stays as it is.

## Step 3. The deck, only when asked

No deck by default: the one deck's readout slides (what moved, the use, phase two and the decision) show what step 2 recorded. When
the user asks for the deck: `create_presentation` with `style: "executive"` and `variant: "customer"` for the sponsor and the CFO (no
speaker notes, nothing that prices the work, none of the internal pages), or `variant: "internal"` for your own team.

Bring it back into `output/`, in parts (Cowork cannot reach the Studio's links, and keeps a ZIP as it is): `get_artifact` with
its `artifact_id` and `inline: false` (note `file_name`, `sha256`, `bytes`, `parts_arg`); `get_artifact` with `part: 1`, `part: 2`
and so on, one at a time; then reimagination-studio-get-files' `scripts/fetch_artifact.py` (find it with `find / -path
"*reimagination-studio-get-files/scripts/fetch_artifact.py" 2>/dev/null`) with `--artifact-id`, `--sha256`, `--bytes`, `--parts` and
`--out "working/rs-pack/<organisation-slug>/<file_name>"`, plus `--look-in "<path>"` for any place Cowork said it saved a part. Do what
its last lines say (`PARTS MISSING`: those parts again; `DOWNLOAD BLOCKED`: everything again), three attempts in all. Publish it
with `CopyArtifact(surface="output", ...)` and confirm it with Glob in `output/`. Never tell the user to download a deck from the
Studio or a link.

## Step 4. Reply

- Each KPI: baseline, target, result and whether it reached the target, moved towards it or not yet.
- The use: active people of the cohort, focused and free runs, credits against the budget.
- The case as it now stands, when step 2 brought it up to date: the money a year, the first-year cost and the return, exactly as
  the Studio states them, and what changed.
- Phase two: the rest of the team, and the next personas from the library (`get_question_bank` gives the library scenario; its related
  scenarios are the next work), each with its packaged skill when it has one.
- The decision to take, and who takes it (the budget owner).
- The deck in `output/` when one was asked for; otherwise that "get me the deck for [organisation]" brings back the one deck with the
  results. For your own team only, in a few lines: the case's internal figures.

## Step 5. The decision

- **Scale:** follow reimagination-studio-package-plugin for this workshop: the plugin, one zip, and the case.
- **Stop:** `record_outcome` with `event: "no_go"`.

Then one `AskUserQuestion`, "What next?": "Make the plugin for <organisation>" (recommended when the decision is to scale) →
reimagination-studio-package-plugin; "Add the pipeline for <organisation> to my CRM" (when the decision is to scale and `capabilities` has
`pipeline`) → reimagination-studio-pipeline; "Build a demo for <organisation>: <first of phase two>" → reimagination-studio-build-demo, at
the Interactive demo, in a new workshop for that team's work; "Launchpad for the pilot cohort" (each
person finds more work for Cowork in their own job); "Nothing for now". Reply in the user's language.
