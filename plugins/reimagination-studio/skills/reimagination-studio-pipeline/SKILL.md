---
name: reimagination-studio-pipeline
description: >-
  Puts a piece of work's pipeline in the CRM: an opportunity for the work and a milestone for each wave of the case's rollout, from
  Reimagination Studio. Reads what the CRM already holds for the account with the connected CRM tool (for example Dynamics 365 Sales or Salesforce),
  shows the Studio's proposal next to it, and writes nothing until the user approves. Then it writes one record at a time and keeps
  each result in the Studio. When no CRM tool is connected, or a write fails, the user gets an Excel sheet to enter by hand. Use when
  the user says "Add the pipeline for [organisation] to my CRM", "Create the opportunity and milestones for [organisation]", "Put [organisation]'s
  rollout in the CRM", "Draft the pipeline for [organisation]", "I approve pipeline proposal [id]" or "Send me pipeline proposal [id] as an
  Excel sheet". Do NOT use to change the case and its rollout (reimagination-studio-package-plugin).
metadata:
  version: "2.13.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: the pipeline in the CRM

When an organisation scales a piece of work, the user may need it in a CRM: an opportunity for the work, and a milestone for each wave of the
rollout, with its date and its use a month. The Studio proposes them from the workshop's case. Cowork writes them with the user's
own CRM tool, and only after the user says yes. When a write fails, nothing is lost: the user gets an Excel sheet.

## Rules

1. **Never write without approval.** Write to the CRM only after the user approved this proposal in this conversation: the app's
   **Approve and add to your CRM** button, or their own clear yes ("Yes, add it to my CRM"). A question, a "maybe" or no answer is not a yes.
2. **Write only what the Studio's journal says.** Create or update only the records in `to_do`, with the fields given. Never delete,
   close or change any other record.
3. **One write at a time,** the opportunity first. Keep each result in the Studio before the next write.
4. **Never guess a result.** After a timeout, an unclear answer or an answer with no record ID, read the CRM again before any retry.
5. **Keep the reference.** Each description ends with "Ref: rs:…". Write it exactly as given: it is how the Studio finds the record
   again.
6. **Internal.** The pipeline is for your own team. It never goes in anything you share.
7. **No duplicates:** give every call that creates something a `client_request_id` (a new UUID) and reuse it on a retry.
8. **Style:** plain global English (or the user's language): short sentences, common words; a short reply.

## Step 0. Preflight and the workshop

1. `get_studio_status`. It needs `pipeline` in `capabilities` (contract 2.17.0). Without it, say in one line that the Studio needs
   updating, and stop. No model runs, so GitHub Copilot is not needed.
2. **The workshop.** A workshop ID in brackets (`[w_…]`: from the app's message, the start card or the skill that handed over) names
   it: `get_journey` with that `workshop_id`. Otherwise `get_journey` with the organisation. With several pieces of work, ask one
   `AskUserQuestion`, "Which work?", the ones with a case first, the newest recommended.
3. Say where you are working: "**Working in:** <organisation> › <work> › <workshop>", linked to its `web_url`.

## Step 1. Find the CRM tool, and what it can do

Look at the tools you have in this conversation. Find one that reads and writes opportunities in the user's CRM:

| CRM tool | Reads | Writes |
|---|---|---|
| Dynamics 365 Sales MCP server | its tool that reads or searches records | its tools that create and update records |
| Any other CRM's MCP server (for example Salesforce) | its query or search tool, on opportunities and whatever it keeps milestones as (opportunity products, schedules, tasks or a custom record) | its create and update tools |

1. Note what the tool can do: read opportunities, read milestones, create an opportunity, create a milestone, update a milestone.
   Take the field names from the tool itself (its own description of the record). Never guess a tool or a field name. When the CRM keeps
   no milestones, say so: the opportunity can still be written, and the milestones go to the Excel sheet.
2. When the tool needs a sign-in, ask the user once to sign in.
3. **No CRM tool,** or one that cannot write: say so in one line. Go on to step 3 without `existing`. The user can still approve
   (step 4, item 5) or ask for the Excel sheet (step 5); either way they enter the pipeline by hand.

## Step 2. Read what the CRM holds for the account

With the CRM tool, read the account's open opportunities and their milestones: the account from `get_journey` (its CRM account ID
or account number), at most 100 opportunities and 200 milestones, the newest first. Keep them as `existing`:

- `opportunities`: each with `id`, `number`, `name`, `due` (its estimated close, yyyy-mm-dd), `status` and `description`;
- `milestones`: each with `id`, `number`, `name`, `due` (yyyy-mm-dd), `monthly` (its use a month, in US dollars), `workload`,
  `status`, `commitment`, `description` (or its comments) and `opportunity` (its opportunity's ID or number).

Leave out any field you do not have. Keep `existing` exactly as it is: steps 3 and 4 pass the same.

## Step 3. Show the proposal, and ask

1. `get_pipeline_proposal` with the workshop and `existing` (leave it out with no CRM tool: every line is then
   new). It opens the **Pipeline for your CRM** app in the conversation: what Cowork would add or change, next to what
   the CRM holds, each line **New**, **Update**, **Already there** or **Check**, with the totals against the account's target. Nothing is
   written.
2. Say in one or two lines what it would add: the opportunity, how many milestones, and the use a month at full use. Name each line
   marked **Check** (a conflict: the CRM has a record that may be the same work, or a closed one) and why. When the rollout is the
   Studio's first fill from the case (`filled`), say to check its numbers first.
3. Then wait for the user. The app sends their choice as their next message:
   - "I approve pipeline proposal <id>. Add it to my CRM. [w_…]": step 4.
   - "Send me pipeline proposal <id> as an Excel sheet. [w_…]": step 5.
   - The app does not show: one `AskUserQuestion`, "Add this to your CRM?", with "Yes, add it", "Send me an Excel sheet" and
     "Not now".
   - **Lines marked Check:** ask in the same question whether to add each one anyway. Put its key in `include` only when the user
     says yes to it.
   - **Other numbers** ("make wave 2 in March"): the numbers come from the case's rollout. Change them on the Studio's Case (under
     With agent), or with reimagination-studio-package-plugin ("Update <organisation>'s cost and benefit: ..."). Then show the proposal
     again.
   - **Not now:** stop. Nothing was written.

## Step 4. Approve, then write one record at a time

1. `approve_pipeline_proposal` with the workshop, the `proposal_id` the user approved, the same `existing` as in step 3, `include`
   and a `client_request_id`. `CONFLICT` (the proposal changed since it was shown): read the CRM again (step 2), show the proposal again
   (step 3) and ask again. The answer is the journal: the `operations` and `to_do`, the opportunity first.
2. For each operation in `to_do`, in order:
   1. Write it with the CRM tool: `create` a new record, or `update` the one in `record`. Use the fields of its `line` as given:
      the name, the date (`due`), the use a month in US dollars (`monthly`), the `workload`, the commitment ("Uncommitted") and the
      `description`, exactly as given. A milestone goes under its opportunity: `parent`, the opportunity's ID or number in the CRM. The
      Studio gives `parent` once the opportunity is in the CRM; a milestone without it cannot be written yet, and goes to the Excel sheet.
   2. `record_pipeline_result` with the workshop, the `proposal_id` and one result: its `key` and `state`:
      - `committed`, with `crm_id`: the record's number or its ID;
      - `failed`, with `error`: what the CRM tool said;
      - `unknown`: no clear answer.
   3. Take the next operation from the answer's `to_do`. While `to_do` has operations, the answer's `excel_needed` is true: carry
      on writing. The sheet matters only at the end.
3. **A timeout or an unclear answer:** never write again at once. Read the CRM again, and look for the operation's reference ("Ref:
   rs:…") in the records' names and descriptions. Found: record it `committed` with its number or ID. Not found: write it once more.
   Still not clear: record it `unknown` and go on to the next.
4. **A refusal that stops every write** (no access, signed out, a field the CRM needs that the line does not have): record that
   operation `failed` with the message, write nothing more, and go to step 5.
5. **No CRM tool, and the user approved:** after 1, call `record_pipeline_result` once, with every operation in `to_do` `failed`
   and the `error` "No CRM tool is connected". The approval is kept, and the answer has the Excel sheet: step 5.

## Step 5. The Excel sheet

When the last answer of `record_pipeline_result` says `excel_needed: true` and nothing is left to try, its `excel` is the sheet.
With no CRM tool, or when the user asked for the sheet, call `record_pipeline_result` with the workshop and `results: []`: nothing is
recorded, and the sheet comes back (`excel`).

Bring it back into `output/` as "Bringing a file back" says. The sheet has one row for the opportunity and one for each milestone,
each line's state ("Saved in the CRM", "Not confirmed: check the CRM", "Not saved yet") and the reference
to paste into each description. Its second sheet says how to use it: enter the opportunity first, then each milestone under it.

## Bringing a file back

Cowork cannot reach the Studio's links, so a file comes back in parts: `get_artifact` with its `artifact_id` and `inline: false`
(note `file_name`, `sha256`, `bytes`, `parts_arg`); `get_artifact` with `part: 1`, `part: 2` and so on, one at a time; then
reimagination-studio-get-files' `scripts/fetch_artifact.py` (find it with `find / -path
"*reimagination-studio-get-files/scripts/fetch_artifact.py" 2>/dev/null`) with `--artifact-id`, `--sha256`, `--bytes`, `--parts` and
`--out "working/rs-pipeline/<organisation-slug>/<file_name>"`, plus `--look-in "<path>"` for any place Cowork said it saved a part. Do
what its last lines say (`PARTS MISSING`: those parts again; `DOWNLOAD BLOCKED`: everything again), three attempts in all. Publish
it with `CopyArtifact(surface="output", source="working/rs-pipeline/<organisation-slug>/<file_name>", destination="<file_name>")` and
confirm it with Glob in `output/`. Never send the user to the Studio or a link to download it.

## An Autopilot

Only a person approves a pipeline. The Studio refuses `approve_pipeline_proposal` and `record_pipeline_result` to an Autopilot
(`FORBIDDEN`). When the Studio refuses a call, say in one line that the Autopilot's owner does this in their own Cowork conversation,
and stop.

## Step 6. Reply

- **Working in:** the line from step 0.
- **In the CRM now:** each record written, with its number, and whether it is new or updated; and the lines the CRM already had.
- **Not in the CRM:** each line not written, with its state and why, and the Excel sheet in `output/` to enter them by hand.
- **One next step,** in bold: the workshop's `next.say` from `get_journey`, or "Add the pipeline for <organisation> to my CRM" again once
  the case's rollout changes.

Reply in the user's language.
