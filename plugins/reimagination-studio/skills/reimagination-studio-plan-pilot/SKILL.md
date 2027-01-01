---
name: reimagination-studio-plan-pilot
description: >-
  Plans the pilot once Workshop 2 has given the team the plugin to test: a dated 30 to 90 day plan with the cohort by user type,
  the budget owner, the work in scope, the KPIs with their baselines and sources, a check-in each week and the readout, with the FinOps
  checklist for IT (billing, set-up and tracking). Records it in Reimagination Studio, where the one deck's pilot plan slide shows it,
  and logs "pilot agreed" when the sponsor has agreed. No new deck: the one deck comes back up to date only when asked. Use when the
  user says "Plan the pilot for [organisation]", "pilot plan for [organisation]", "the sponsor agreed the pilot for [organisation]" or "FinOps
  checklist for [organisation]". Do NOT use to add the pilot's findings (reimagination-studio-log-work) or to prepare a workshop
  (reimagination-studio-prepare-workshop).
metadata:
  version: "2.13.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: plan the pilot

After Workshop 2 the team tests the plugin on their own: a pilot the sponsor can agree, with dates, people, KPIs and their
baselines, and the checklist IT needs to be ready by day one. The Studio makes the plan from the engagement and the case; this skill
corrects it with what the user says. The plan goes into the one deck (its pilot plan slide) rather than a deck of its own.

## Rules

1. **Dates and figures from the user, the engagement or the case.** Where none is known, take the Studio's default (start two weeks
   after the next Monday, six weeks, five people) and list it as an assumption.
2. **Roles, never names**, and no contact details.
3. **"Pilot agreed" only when the user says the sponsor agreed.**
4. **No duplicates:** give every call that creates something a `client_request_id` and reuse it on a retry.
5. **Style:** plain global English (or the user's language): short sentences, common words; a short reply.

## Step 0. Preflight and the workshop

`get_studio_status` (needs `workshop_pack`). The workshop: a workshop ID in brackets (`[w_…]`, from the start card's Continue or the
skill that handed over) names it (`get_journey` with that `workshop_id`); otherwise `find_customer_processes` with the organisation, and with
several workshops one `AskUserQuestion`, the one with an engagement first and recommended. Say in one line where you are working:
"**Working in:** <organisation> › <work> › <workshop>", linked to its `web_url`; the reply starts with it too. No model runs.

## Step 1. The plan

Call `plan_pilot` with the workshop and what the user said: `start` and `weeks` (4 to 13) or `readout`; `cohort_size` and `user_type`;
`budget_owner_role`; `scope`; and `kpis` they corrected (each by its `name`, with `baseline`, `target`, `source`, `owner`). Only the
fields given change. When the user says the sponsor agreed, add `agreed: true` and call `record_outcome` with the workshop,
`event: "pilot_agreed"` and today's date.

The answer has the plan, the hypothesis in one sentence and the FinOps checklist.

## Step 2. The deck, only when asked

No deck by default: the one deck's pilot plan slide shows the plan (and, once agreed, the check-ins). When the user asks for the deck:
`create_presentation` with `style: "executive"`, `variant: "internal"` (a few minutes), or `variant: "customer"` when they want a copy
to send to the sponsor and IT (no speaker notes, nothing that prices the work, none of the internal pages).

Bring it back into `output/`, in parts (Cowork cannot reach the Studio's links, and keeps a ZIP as it is): `get_artifact`
with its `artifact_id` and `inline: false` (note `file_name`, `sha256`, `bytes`, `parts_arg`); `get_artifact` with `part: 1`, `part:
2` and so on, one at a time; then reimagination-studio-get-files' `scripts/fetch_artifact.py` (find it with `find / -path
"*reimagination-studio-get-files/scripts/fetch_artifact.py" 2>/dev/null`) with `--artifact-id`, `--sha256`, `--bytes`, `--parts` and
`--out "working/rs-pack/<organisation-slug>/<file_name>"`, plus `--look-in "<path>"` for any place Cowork said it saved a part. Do what
its last lines say (`PARTS MISSING`: those parts again; `DOWNLOAD BLOCKED`: everything again), three attempts in all. Publish it
with `CopyArtifact(surface="output", ...)` and confirm it with Glob in `output/`. Never tell the user to download a file from the
Studio or a link.

## Step 3. Reply

- The hypothesis in one sentence, and the dates: start, check-ins, readout.
- The cohort, the budget owner and the KPIs with their baselines (say which are still library estimates or to confirm).
- The FinOps checklist for IT before day one: pay-as-you-go and pre-purchase plans count toward an Azure commitment, credit packs do not; caps and
  policies for the cohort.
- The deck in `output/` when one was asked for; otherwise that "get me the deck for [organisation]" brings back the one deck with the plan.
- Whether "pilot agreed" was logged, and the assumptions made.
- **One next step**: "Add the pilot's findings for [organisation]" as the team reports them (reimagination-studio-log-work: they update
  the case and the plugin).
