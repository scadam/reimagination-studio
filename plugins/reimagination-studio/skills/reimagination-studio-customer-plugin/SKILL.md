---
name: reimagination-studio-customer-plugin
description: >-
  Makes what the customer runs from a workshop, each piece of work where it fits: a Cowork plugin with the skills (and Autopilot
  routines, written to run on their own) and connectors to the systems they use, and an app package for work many people share in a
  web app on Copilot Managed Runtime. Keeps the cost and benefit up to date: the customer's own figures, or what the pilot measured, go
  into the case in Reimagination Studio. Use when the user says "Make the plugin for [customer]", "[customer]'s plugin", "Make the app
  package for [customer]", "Make [work] an Autopilot routine", "Update [customer]'s cost and benefit: ...", "Update [customer]'s cost
  and benefit with the pilot's findings", "Update the case for [customer] with ..." or "The pilot measured ... for [customer]", and
  when reimagination-studio-log-work hands over the pilot's findings. Do NOT use to build or update the demo
  (reimagination-studio-build-demo) or to add evidence (reimagination-studio-log-work).
metadata:
  version: "2.16.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: what the customer runs, and its cost and benefit

At the right stage two things matter most: what the customer can run, each piece of work in the place that fits it, and a cost and
benefit that stay true. After Workshop 2 the customer tests the plugin on their own; the pilot's findings then come back here to
update the case. This skill does both. Asked only to update the cost and benefit, it makes no file at all.

## Where each piece of work runs

`get_workshop` gives the planned `routing` and, when built, the actual `target`. A supervised demo can differ from
the intended customer version. The seller changes the plan on the Studio's Build tab; forging is not a change of plan.

| Where it runs | `routing` | Fits when | What this skill makes |
|---|---|---|---|
| Cowork skill | `cowork` | One role delegates recurring work across evidence or linked steps. It has rules, exceptions and a checkable result. A person decides | A skill in the plugin |
| Autopilot routine | `autopilot` | Regular work nobody asks for each time: a watch, a triage, a weekly pack | A skill in the plugin, written to run on its own (no questions while it runs; set points where a person approves), with its profile `autopilot.md`: when it runs, what it remembers, the approvals, and the identity and permissions it needs |
| App | `cmr` | Many people share screens and data: forms, queues, dashboards, approvals | An app package (step 4): the brief, a ready prompt for Cowork's app builder or Copilot Code, and sample data. It runs on Copilot Managed Runtime |
| Office app skill | `app` | A repeatable specialised procedure entirely in an open Word, Excel or PowerPoint document | A separate Office skill in the Studio's Downloads tab, never in the plugin |

An ordinary lookup, summary or rewrite does not need a skill. Count neither files nor outputs. A recommendation for
Copilot Studio is a separate process design, not a plan to forge into a plugin.

## Rules

1. **Few files:** the plugin zip, and one app package for each plan that runs as an app. The case goes in the reply; nothing else
   lands in `output/`.
2. **Figures from the user, their files or the pilot's measured results**, each with where it comes from. Never invent or round a
   figure; quote the case exactly as the Studio states it.
3. **Roles, never names**, and no contact details (the Studio refuses them).
4. **For the customer:** the plugin is made for the customer (`audience: "customer"`): synthetic data only, installation notes for
   their administrator, and no account identifiers. The Studio checks it.
5. **No duplicates:** reuse the workshop; give every call that creates something a `client_request_id` and reuse it on a retry.
6. **Style:** plain global English (or the user's language): short sentences, common words; a short reply.

## Step 0. Preflight and the workshop

1. `get_studio_status`. Updating the case needs `case_adjust` (2.12.0); Autopilot routines and app packages need `app_package`
   (2.17.0). If unsupported, report that and skip only that part. Never substitute Cowork or create an unrequested file.
   Steps 1 and 2 run on the user's GitHub Copilot: when
   `setup.needed`, call `set_up_studio` and wait for the card's message.
2. **The workshop:** a workshop ID in brackets (`[w_…]`, from the start card or the skill that handed over) names it (`get_journey` with
   that `workshop_id`). Otherwise `get_journey` with the customer; with several workshops, one `AskUserQuestion`, "Which work?", the
   ones with skills first, the newest recommended.
3. Say in one line where you are working: "**Working in:** <customer> › <work> › <workshop>", linked to its `web_url`.
4. Wait for any current analysis with `get_job` and `wait_seconds: 25`, then `get_workshop` with `include: ["analysis",
   "suggestions", "case"]`. A `qualification` is an answer: give its evidence-based `reason` and `next` and stop.
   `chat` means use ordinary Copilot; `clarify` means ask for the missing fact; `person` means keep judgement or fix the
   process first; `copilot-studio` means design the governed service, conversation and escalation there. No plugin,
   app package or new case on that basis. A failed or partial analysis is different: give the error and remedy, not old results.

## Step 1. The cost and benefit

Run this step when the message gives figures ("the team is six advisers", "cancellations are 12% today"), names measured results ("the
pilot reached 83% on-time recovery"), or the workshop's pilot holds results (`get_workshop`: `pilot.kpis` with an `actual`) that the
case does not show yet.

`adjust_case` with the workshop, a `client_request_id` and an `instruction` that gives each figure with where it comes from, by role
("Measured in the six-week pilot by the operations lead: on-time recovery 83% against a baseline of 61%"). For a hand-off from
reimagination-studio-log-work, find the current job in step 0 with `list_jobs` for this workshop and `kind: "analysis"`. Follow
`adjust_case` with `get_job` and `wait_seconds: 25` (2 to 4 minutes). Keep the result's `case`, `note` and `changed`.

Only figures to update, nothing to make: go to step 5.

## Step 2. The skills, each where it runs

Check the planned inputs, locations, outputs and any `routine` against the latest examples. A Monday 08:00 run that
delivers to a group and counts replies daily for a week needs a schedule, time zone, exact audience, approval, thread
tracking, daily totals and a stop date. A packaged Autopilot profile is a proposal, not an enabled workflow.
With `work_evidence`, use `approved_asset_ids` only on a separate `forge_skills` call for one named suggestion
after the user confirms the specific logo or blank template can be distributed with it. Never include originals
of evidence or output examples. Inspect the completed output in the expected format before recommending rollout.

Check **each** requested `suggestions.skills` entry. One forged skill does not mean the others exist. If there are no plans
and no requested, verified imports, do not forge or export. Explain `analysis.next_step` or ask for the job to qualify.

1. Set `cmr` aside for step 4. Check `app` separately. For each skill compare `routing` with the actual `target`, `skill_id`
   and `package_check`. Reuse a matching, checked build. Do not infer the target from `status: "forged"` or a previous
   demo. If an older Studio does not report it, verify in Build or stop that part.
2. Preserve `imported` skills, including `suggestions.unplanned_skills` with no matching plan. Never name an import in
   `suggestion_ids` without explicit approval to replace it. If its target differs or its check fails, hold it back and
   explain the choice: keep the import and align the plan, or approve a replacement. Never retarget it silently.
3. Only for a user's explicit switch ("make the weekly report an Autopilot routine"), use a separate call with just the
   named `suggestion_ids` and `target: "autopilot"` or `target: "cowork"`. Explain that the plan stays as it was unless
   changed in Build. Do not sell a supervised demo override as an unattended routine.
4. For the rest, collect all **missing or mismatched** non-imported plans, including a supervised demo of an Autopilot job.
   Call `forge_skills` with just those `suggestion_ids`, **omit `target`** so each follows its plan. Skip the call if the
   list is empty. Never send `app` or `cmr` as a `target`. Follow each job with `get_job` (`wait_seconds: 25`).
5. A successful job can be partial. Account for every requested ID in `forged`, `kept`, `apps` or `failed`; report
   `security_scan` failures and `package_check` errors and warnings. Re-read `get_workshop` with `include: ["suggestions"]`
   and check the actual build against the intended route. A missing ID, wrong target, absent check or failed check is not a
   ready skill. Do not fall back to a previous build for a failed ID. Report `independent_review` separately: a review
   or a package check does not prove that the customer has run and accepted the skill.

## Step 3. The plugin

1. Include only the intended, checked Cowork skills and Autopilot routines, including matching imports. For unplanned
   imports confirm their place before including them. Never add Office skills, managed apps or Copilot Studio packages.
   If no eligible skills remain, skip export. For a partial result, report what is missing and hold the plugin unless the
   user explicitly accepts the independent subset. Continue with any independent app packages.
2. `export_cowork_plugin` with `skill_ids` (the eligible **built** IDs, never an empty array), `audience: "customer"`,
   `include_connectors: true` and a `client_request_id`. Omit `version` to make the next one. Follow with `get_job`
   and `wait_seconds: 25`.
3. Only bring the plugin into `output/` when `validation.passed` and `validation.customer_safe` are both **true**,
   with no errors. Report warnings. Otherwise withhold it and installation advice; give the errors and remediation.
   Never substitute an internal package. A job ID or artifact does not prove the package passed.

## Step 4. The app package, for each plan that runs as an app

For each requested plan with `routing: "cmr"` (including those returned under `apps`, once per ID): `export_app_package` with the workshop and `plan_id` (the plan's
`suggestion_id`). It answers at once, with no model, with the `artifact`: a zip with README.md, app-brief.md (who uses the app, its
screens, its data, the connections, permissions and measures), prompt.md (a ready prompt for the app builder) and sample data. Bring it
back into `output/` as "Bringing a file back" says.

## Bringing a file back

Cowork cannot reach the Studio's links, and keeps a ZIP as it is, so every file comes back in parts: `get_artifact` with its
`artifact_id` and `inline: false` (note `file_name`, `sha256`, `bytes`, `parts_arg`); `get_artifact` with `part: 1`, `part: 2` and so
on, one at a time; then reimagination-studio-get-files' `scripts/fetch_artifact.py` (find it with `find / -path
"*reimagination-studio-get-files/scripts/fetch_artifact.py" 2>/dev/null`) with `--artifact-id`, `--sha256`, `--bytes`, `--parts` and
`--out "working/rs-plugin/<customer-slug>/<file_name>"`, plus `--look-in "<path>"` for any place Cowork said it saved a part. Do what
its last lines say (`PARTS MISSING`: those parts again; `DOWNLOAD BLOCKED`: everything again), three attempts in all. Publish it with
`CopyArtifact(surface="output", source="working/rs-plugin/<customer-slug>/<file_name>", destination="<file_name>")` and confirm it
with Glob in `output/`. Never tell the user to download it from the Studio or a link.

## Step 5. Reply

- **Working in:** the line from step 0.
- **The plugin** (only when verified and published): `output/<file>`, its version, and in one line each: the skills (what each does, and which are Autopilot
  routines), and what it connects to. Connectors point to the Studio's demo servers with synthetic data until the customer connects
  its own system; a plugin with no connector runs on Microsoft 365 alone. To install: Customize, Plugins, Upload, after removing an
  older version; the customer's administrator may need to allow it. An Autopilot routine is set up from its `autopilot.md`: when it
  runs, its approvals, and the identity and permissions it needs.
- **Each app package** (when made): `output/<file>`, and in one line: build it with Cowork's app builder or Copilot Code from
  prompt.md, then publish it on Copilot Managed Runtime, where people sign in with their work account.
- **Separate skills:** name only verified Office or existing Copilot Studio packages in Downloads. For anything skipped,
  failed or different from plan, give the intended and actual route, why, and the remedy.
- **The case in four lines**, when available, exactly as the Studio states it: the hero KPI from its baseline to its target; the money a year after the
  risk adjustment; the first-year cost; the return and the payback. Then what changed in step 1 (`changed`), and what is still open.
- **For the team that runs it**, when the customer scales it: each KPI with its baseline, result and owner (role); who starts each
  skill and how often; the approvals; the open risks; the workshop's `web_url` for the evidence and the case.
- **One next step**, in bold: the workshop's `next.say` from `get_journey` (after the pilot's findings, more of them as the customer
  reports them), or "Update <customer>'s cost and benefit: ..." when the customer has figures to give. When the customer scales the
  work, "Add the pipeline for <customer> to my CRM" (reimagination-studio-pipeline) puts its opportunity and milestones in the CRM. After the
  pilot, Launchpad for Cowork (on the workshop's Downloads tab) helps each person find more work for Cowork in their own job.