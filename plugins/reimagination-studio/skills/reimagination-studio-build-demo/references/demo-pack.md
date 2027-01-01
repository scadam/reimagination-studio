# The demo pack

`produce_demo` makes the pack from one design: the person's work, the minimum synthetic inputs, a short ask,
the method, finished result and decision, and a narrated concept movie. Review the returned status. A live
Cowork run, installation or operating schedule is never implied by a generated file.

`scope` (2.7.0) sets what is made: `video_deck` (the movie as an MP4 and the deck), `interactive` (those and the demonstration documents, with the plugin when eligible) or `full` (everything, including a plugin). Without `scope`, a pack is `full`. Check the route and prerequisites in run.md first. Only Cowork and Autopilot skills go into the plugin.

| Part | Scopes | What it is |
|---|---|---|
| The deck (PowerPoint, internal) | all | The one deck: the team's own words, the movie embedded on its video slide (it plays in PowerPoint), the agent's process with the diagnosis (the problems found in today's process and what the redesign does about each), the demo flow with every prompt in full in the speaker notes, the case and the investment; then Workshop 1 (its opening slide with the agenda, the facilitator guide and each section's questions in the notes), Workshop 2 (its opening slide with the agenda, the charters, the build list, the tests, controls and FinOps) and the pilot plan; the pilot's results once measured; the appendix. Each part is a PowerPoint section. |
| The video (MP4) | all | The same movie on its own: the to-be process as a strip of stages lit as the movie moves through them, music, sound effects and the narration spoken by a neural voice. It stays in the Studio unless the user asks for it: the deck plays the movie. |
| The sample data (zip) | interactive, full | Synthetic inputs for the job, in the structure the skill expects. |
| The Cowork plugin (zip) | full; interactive when eligible | The workshop's Cowork skills and Autopilot routines, with demo connectors, as a new version. Internal unless `plugin_audience` is `customer` (2.14.0). Never include an Office skill or managed app as a plugin skill. |
| The movie | all | Embedded in the deck and in the video; also played on the workshop's Demo tab, in the same frame as the video. In the style the user asked for (`film_style`), and in each other language asked for (`film_languages`), beside the main one. |

## Reading the result

`build_customer_demo` is stricter than `produce_demo`: its result must have the checked plugin, deck **with**
the embedded movie and sample ZIP together. It returns `meeting` and `web_url` directly, not under `design`.
The movie is optional only for ordinary `produce_demo` runs.

Check `plugin.validation` before fetching **any** plugin, including a previous pack or a separate export (`validation`).
Require `passed: true`, no errors and, for a package to share, `customer_safe: true`. Report warnings. For a missing,
failed or unsafe plugin, withhold it and the installation advice. Say why and what to fix. Continue with independent
valid files, naming what is missing. An artifact ID or a job that succeeded is not a validation result.

- `deck`, `video`, `plugin` and `demo_documents`: each an artifact (`artifact_id`, `file_name`, `bytes`, `sha256`, a short-lived download link that Cowork cannot reach; step 10 brings the deck, the documents and the plugin back through `get_artifact` with `inline: false`, in parts, one at a time, and the video only when the user asked for it). `plugin` adds `plugin_version`, `plugin_name` and `validation` (the Studio's check against the Cowork upload rules: report any error). A part the scope does not make is absent.
- `film`: `status` is `made` (with `seconds`; `embedded_in_deck` is true), or `skipped` or `failed` with the `reason`. The deck is made either way, and step 10 brings it back either way; without the movie its video slide marks the movie's place and there is no `video`. Say so in the reply: once the movie is drawn (the workshop's Demo tab), "make me a fresh deck for [organisation]" brings back a new deck with it. Never treat a missing movie as a failed pack.
- `film_languages` (2.17.0, when asked for): each other language with its `status`, `made` (with its `video`), `skipped` or `failed` with the `reason`. The versions stay in the Studio's Demo and Downloads tabs; bring one back only when the user asks.
- `design.meeting`: `role`, `why`, `inputs`, `method`, `prompt`, `result`, `decision`, and the pilot question, with estimates where the case supports them. Use this for the short spoken story. `design.steps`, `documents`, `flow`, `narration`, optional `planted_issue` and `expert_review` are for follow-up. If there is no `meeting` use the persona, premise and first step. Do not describe the expected result as a successful live run.

## Before the demo

1. Unzip the demonstration documents into the Cowork task (or a OneDrive folder the task can read) before the session.
2. Install only a validated plugin (below), and check that its demo servers have not expired.
3. Rehearse from `design.meeting` or the speaker notes. Open a representative input, run the main ask and open the actual result. Explain which rules the skill reapplies and who can use the work next. `planted_issue` is optional; never make the demo a hunt for an error.

## Install the plugin in your own tenant

1. In Copilot Cowork, open Customize, then Plugins. If an older version of this workshop's plugin is installed, remove it first, or one copy of each skill hides the other.
2. Choose Upload and upload the plugin zip as it is (do not unzip it).
3. Choose who can use it, then start a new Cowork task and try the first prompt from the deck.
4. The demo servers hold synthetic data and expire on the dates the Studio gave (`set_demo_hosting` extends them). Uploading a plugin may need a Cowork administrator in your tenant.

## Workshops 1 and 2

One deck for the team's work: the deck already carries both workshops' agendas, with each slide's questions in its speaker notes, so
build-demo makes no workshop deck. After each workshop, adding its evidence ("Add the evidence from Workshop 1 for [organisation]")
refines the case and the skills and brings the same three files up to date (reimagination-studio-log-work, then "Update the demo").

## Without the demo pack

When `produce_demo` answers `RATE_LIMITED` (the day's packs are used up) or `FEATURE_DISABLED`:

1. `create_presentation` with `style: "executive"`, `variant: "internal"` and a `client_request_id` (a few minutes): the same deck, with the movie when the design and the movie already exist, otherwise with the movie's place marked.
2. **Interactive demo** and **Everything** only, after run.md's checks: `export_cowork_plugin` with the eligible `skill_ids` (never empty), `audience` matching the requested `plugin_audience` (default `internal`) and `include_connectors: true`. Check `validation` as above. Never replace a failed export to share with an internal one.
3. **Interactive demo** and **Everything** only: `get_demo_design` with `documents: true` for the documents zip when the workshop has a design; otherwise say that the documents come with the next pack, or from the workshop's Demo tab (Design the demo).
4. Bring each verified file back as in step 10 and say which parts are missing and why.

## Older Studios

A Studio with a contract older than 2.4.0 has no demo design: its `produce_demo` makes the plugin and the deck with a sizzle video and, where it was set up, a recording. Call it without options, report what it made, and tell the user that the demonstration documents and the prompts in full come with a newer Studio.
