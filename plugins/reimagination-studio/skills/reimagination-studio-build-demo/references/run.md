# Running the demo through the connector

Every tool belongs to the Reimagination Studio connector (contract 2.4.0; 2.5.0 returns a large file in parts; 2.6.0 adds the setup card; 2.7.0 grounds the analysis in how the process works, says how closely each scenario fits, makes a pack of the size asked for with the movie as an MP4, and adds the start card; 2.12.0 adjusts the case in plain words; 2.17.0 adds the session's goal, the analysis in two steps, the movie's style and languages, and app plans; 2.18.0 leads the goal with what success looks like, the outcome and its measures). Tools that do long work answer at once with a `job_id`; follow the job with `get_job` and `wait_seconds: 25`: the Studio waits for the job to finish (up to 25 seconds) before it answers, so call again as soon as it answers with the job still `running`, until `status` is `succeeded` (read `result`) or `failed` (read `error.message` and `error.remediation`). Every call answers within 30 seconds, which keeps Cowork's own limit.

## Resume a stopped demo

When the seller explicitly asks to retry an earlier pre-workshop demo stopped for lack of customer confirmation:

1. Use the supplied workshop ID or find the same work with `find_customer_processes`. Resolve ambiguity.
   Read `get_workshop` including `analysis`, `evidence` and `suggestions`.
   Check `list_jobs` first; follow an active analysis instead of duplicating it. If there is later workshop or pilot
   evidence, follow `update.md` instead. Keep any real decision for Chat, a person or another service.
2. With an existing brief or selected reference and a concrete, recurring job, **reuse** that material. Do not
   reword assumptions as facts or upload duplicate notes. Keep the source restrictions. For a fresh, explicit retry
   of an old pilot-readiness refusal, run one new full `analyse_workshop` job with a new `client_request_id`.
   With an existing current map (`today_at` and `analysis.as_is_steps`), use `scope: "design"`; otherwise use
   `scope: "all"`. Reuse the request ID only for a transport retry of the same call. Do not set `confirm_today`
   just because a retry was requested. Give the step 5 pre-workshop focus.
3. Check the new result as in step 5, then continue at step 6 if it qualifies. Respect any remaining qualification.
   No repeated jobs to force a skill. If the job itself is unclear, ask for the missing task detail instead.

## The sequence

Source choices travel with the task. `web_research` is true only when public research is allowed. If the user
chose supplied files and library only, use false on every analysis and case review and `look_in_microsoft_365: false`.
Never invoke Work IQ to fill gaps without the user's choice. Ask for a missing example or mark the gap instead.

| Step | Tool | Arguments | Kind | About |
|---|---|---|---|---|
| 0 | `get_studio_status` | none | answer | at once |
| 0 | `set_up_studio` | none (only when `setup.needed` or `setup.suggested`); it opens the setup card | answer | at once; the user then connects and chooses in the card |
| 1 | `find_scenarios` | `query` (the work in the user's words), `industry`, `persona_role` (2.7.0: each result has `fit`; `best_fit` and `next_step` say what to do) | answer | at once |
| 1 | `prepare_cowork_demo` | `skill` (2.16.0; else `scenario_id`), `customer_name`, `persona_role`, `business_unit`, `notes`, `stage`, `look_in_microsoft_365` (for a request from the scenarios app, or a skill of the Copilot Cowork scenario library that fits closely) | answer | at once |
| 1, 4 | `find_customer_processes` | `customer_name`, `tpid` when known | answer | at once |
| 4 | `create_customer_process` | `customer_name`, `process_name`, `business_unit`, `industry`, `account` (the account number as `tpid`, opportunity numbers), `client_request_id` | answer | at once |
| 4 | `create_workshop` | `process_id`, `title`, `stage`, `objective`, `buyer`, `persona`, `client_request_id` | answer | at once |
| 4 | `set_goal` | `workshop_id`, and `outcome`, `measures` (`[{name, today, target, by}]`, up to three, the whole list) and `expect` (the ideas to check), with `minutes` and `attendees` only for a planned session, and `draft: true` to draft the outcome, the measures and the session plan (a job); then `confirm: true` once the user agrees, or the changed `outcome`, `measures` or `expect`, or the session plan's `objective`, `agenda` (`[{minutes, item}]`), `minutes` or `attendees` (2.18.0, `goal_outcome` in the capabilities; with only `goal`, 2.17.0, no `outcome` or `measures`: guided.md; never `draft` and `confirm` together) | job with `draft`, otherwise answer | under a minute |
| 5 | `add_evidence` | `workshop_id`, `items` (each the workspace `file`, `file_name`, `kind`, `classification`, `description`) | answer | seconds |
| 5 | `analyse_workshop` | `workshop_id`, `depth: "full"`, explicit `web_research` choice, `focus`; with `guided_analysis` (2.17.0) `scope`: `today`, then `design` with `confirm_today: true`, or `all` (do it all now; the default) | job | 10 minutes a step; 10 to 15 for `all` |
| 5 | `get_workshop` | `workshop_id`, `include`; it always returns `stages` (each step done, and the next) and, once set, `goal`, `verdicts`, `today_at` and `today_confirmed_at` | answer | at once |
| 6 | `review_case` | `workshop_id`, explicit `web_research` choice (false unless permitted), `client_request_id` | job | 5 to 10 minutes |
| 6 | `adjust_case` | `workshop_id`, `instruction` (the user's own figures in plain words, each with where it comes from; roles only), `client_request_id`. Only when the user gave figures; needs `case_adjust` in the capabilities (2.12.0) | job | 2 to 4 minutes |
| 6 | `build_mcp_servers` | `workshop_id`, `hosting: "demo"`, `hosting_days: 30` (Everything only) | job | 10 to 25 minutes (each server's MCP App views are written and checked in a browser) |
| 7 | `forge_skills` | `workshop_id`, normally no `target` or `suggestion_ids` (Interactive demo and Everything); see “Forge and verify” | job | 5 to 10 minutes |
| 9 | `produce_demo` | `workshop_id`, `scope` (`video_deck`, `interactive` or `full`), `client_request_id`; `film_style` and `film_languages` when asked (2.17.0, guided.md); `redesign: true` only when the user asks for a new design | job | 5 to 15 minutes, a few more for each language |
| 10 | `get_artifact` | `artifact_id` and `inline: false`; then `artifact_id` and `part` for each of the `parts` it lists, one at a time, each part a ZIP that Cowork keeps as it is; references/files.md | answer | at once |

`analyse_workshop` without public research sizes the case from supplied evidence and general knowledge. Distinguish assumptions from observed facts.

With `web_research`, a Studio with `process_grounding` first finds how this kind of process works in general: its stages and who does each, its terms and rules, the real documents and data it uses with their fields, and recommended practice, from regulators, government, standards and professional bodies, and Microsoft Learn for Microsoft's own products. It keeps that primer in its grounding library, written without naming the customer, so a later workshop of the same kind of process reuses it. The analysis, the demo design, its documents, the movie and the skills are made from it.

`produce_demo` keeps the demo's design while the analysis is unchanged, so making the pack again is quicker and the prompts stay the same; after a new analysis it designs the demo again. `get_demo_design` reads the design (and, with `documents: true`, the documents zip) without making anything.

## Older Studios

- No `setup` in `get_studio_status` (older than contract 2.6.0): when `github.status` is `not_connected` or `expired`, give the user `github.connect_url` in one line, and call `get_studio_status` again before the analysis.
- `contract_version` older than 2.4.0: the older demo pack; follow "Older Studios" in demo-pack.md at step 9.
- No `output_scopes` (older than 2.7.0): sizes.md, "Older Studios".
- No `goal` or `guided_analysis` (older than 2.17.0): no goal and no checks. `analyse_workshop` without `scope`, as do it all now, and say in the reply that the guided checks need a newer Studio.
- `goal` without `goal_outcome` (2.17.0): the goal is the session's objective and agenda, as at the end of check 1 in guided.md. Never send `outcome` or `measures`: that Studio refuses them.
- No `film_styles` or `film_languages`: leave `film_style` and `film_languages` out, and say that the movie's style and languages need a newer Studio.

## Evidence items

With `work_evidence` (2.19.0) set `purpose` when known. `input` preserves the incoming schema, `output` is the
accepted result to match, `source` records the exact location and selection rule. `automation` names the trigger,
time zone, delivery group, approval, what to monitor, how to count replies, the reporting cadence and stop.
Omit purpose for general context. A diagram may be a PNG or JPEG. Never package a populated example.

Mark only a real logo (`logo`: PNG, JPEG or WebP) or blank Office template (`template`: docx, xlsx, pptx).
This alone does not package it. If the user explicitly approves distribution in a named skill, keep the accepted
`evidence_id` and pass it in `approved_asset_ids` (up to five) with **one** plan ID in `suggestion_ids` to
`forge_skills`. Exclude that plan from any subsequent batch. Check the result; flag omissions. Do not overwrite an
import. If approval is missing, leave the asset out and tell the seller. With no `work_evidence`, describe file roles
in `description` and use Build in the Studio for approved files. No unsupported parameters.

- `kind`: `solution_brief` for the customer copy of a brief, `document` for procedures, process maps, reference scenarios and the customer's own documents, `transcript` or `notes` for meetings, `workshop_summary` or `task_canvas` for what was confirmed with the customer, `other` otherwise.
- `classification`: `general`, `non_business` or `public`, from the file's own label; never upload a file labelled Confidential or Highly Confidential, or an encrypted one.
- `file`: the workspace file itself; `file_name` with its extension (docx, xlsx, pptx, pdf, md, txt, csv, json or eml); `description`: one sentence on what it holds.
- Up to `limits.max_files_per_call` files a call; split larger sets. The result lists each file as `accepted` or `rejected` with the reason.

## Reading the analysis

`get_workshop` with `include: ["analysis", "storyline", "suggestions", "case", "diagnosis", "grounding"]` returns:

- `analysis`: the headline, today's steps and the steps with Cowork, the evidence gaps, and whether the process maps and the case exist (`next_step` says what to run when they do not).
- `storyline`: the title, the persona, today's steps, the steps with Cowork and the benefit measure.
- `suggestions`: the plans (`skills`) and MCP servers with their status. `routing` is the plan; `target` is what was actually made. `unplanned_skills`, when present, have no matching plan.
- `case`: the outcome case in figures (see case-check.md).
- `diagnosis`: what goes wrong today, how firmly the evidence shows it and what the redesign does about it (see case-check.md); since 2.7.0, `practice_gaps`: where today's process differs from recommended practice, each with what the customer does today, why it matters, what the redesign changes, and the named `source` of the practice.
- `grounding` (2.7.0): how this kind of process works in general (its `stages` and who does each, its `rules`, the `real_data` it uses with their fields), the `sources`, most authoritative first, whether the primer was reused from the library (`reused`) and whether a service owner approved it (`approved`). Null when the analysis ran without web research.
- Without `include` (2.17.0): `goal` (since 2.18.0 first the `outcome` and the `measures`, each with its `name`, `today`, `target` and `by`; then the session plan's objective, agenda, minutes and who attends, the ideas to check in `expect`, and `confirmed_at`), `verdicts` (each idea with `verdict` `yes`, `partly` or `no`, `why`, the evidence and the effect on the new way), `today_at` and `today_confirmed_at`, and `stages` (which of goal, evidence, today, design, build and demo are done, and the `next` one).

## Check the route

Check the latest analysis job and `get_workshop` before building, updating or reusing a pack.

- After `all` or `design`, a `qualification` instead of skills is a decision, not a failed build. Say what in the evidence led to it (`reason`), then give `next`: the ordinary Chat prompt (`chat`), the missing fact to ask for (`clarify`), the role's decision or process fix (`person`) or the governed channel, actions and escalation to design in Copilot Studio (`copilot-studio`). Stop. No forced skill, server, case review, pack, stale file or claim of savings. Do not claim a customer meeting is a technical prerequisite or invent an offline substitute.
- A failed or partial job, missing analysis or empty plan **without** a qualification is different. Read its error and `analysis.next_step`. Do not invent a decision, rely on a previous design or continue into dependent steps. `today` alone is not a design. Finish the guided check first. A quick analysis is not enough for a deck.
- `cowork` means a role delegates recurring work and checks the result. `autopilot` starts by trigger or schedule, with explicit approvals. Both ship in the plugin; neither proves the other. `app` is a reusable Office skill for the open document, delivered separately in Downloads. `cmr` needs `export_app_package` with `plan_id` equal to `suggestion_id`, not a skill. Hand app packages to reimagination-studio-customer-plugin. If only separate routes fit, explain them; do not turn them into a Cowork demo.

## Forge and verify

1. Set aside any explicit supervised exception below. For everything else, `forge_skills` with **no `target`** respects each plan. Omit `suggestion_ids` only when building all: this keeps imports and lists managed apps separately. For a subset send only its `suggestion_ids`, never those of imports: naming an imported skill replaces the customer's work. Retain checked, current versions and report anything unlinked. Never send `app` or `cmr` as a target.
2. Only if the user expressly asks to show an Autopilot job **under supervision**, or an update retains that documented choice for the same demo, use `target: "cowork"` for just those non-imported `suggestion_ids` in a separate call. A mismatch alone is not consent. Do not change the plan. State what this version cannot demonstrate: unattended triggering, identity and approvals. It is not the customer's Autopilot routine. Rebuild for the planned route before customer use.
3. A successful job can be partial. Compare every requested ID against `forged`, `kept`, `apps` and `failed`, and each server against `built` and `failed`. Check `security_scan` and `package_check.errors`; report warnings. Re-read `get_workshop` with `include: ["analysis", "suggestions"]`: verify `skill_id`, actual `target`, `imported` and `package_check` against each `routing`. `status: "forged"` alone proves neither target nor validity. Report `independent_review` separately; it is not a test run. Never assume a missing target is Cowork on an older Studio. Resolve a mismatch before packaging; never overwrite an import or count an older result for a failed ID.
4. `produce_demo` does not select a subset of skills. Only request a plugin when its contents and checks are known, including any unplanned skills, and at least one eligible skill exists. No failed checks, missing dependencies or wrong targets. The explicit supervised override is only for the internal demo. If the plugin is blocked, say why. With a valid full analysis and checked case, `video_deck` can still show the concept; otherwise stop. Do not silently downgrade, retry validation failures unchanged, or present the concept as working automation.

## Reading the scenarios' fit

`find_scenarios` (2.7.0) gives each result a `fit`: `close` (most of the words of the request match it), `related` (some do, or only its industry) or `loose`, with the words it `matched`. `best_fit` names the closest, with its `source` (`library` for a reviewed pack ready to personalise, `cowork` for a skill of the Copilot Cowork scenario library, with its `skill`, movie and sample files), only when it is at least `related`; `next_step` says what to do. A `close` fit is a good starting point; anything less means the customer needs a scenario of its own, which this skill builds.

## Errors

| Code | What it means | What to do |
|---|---|---|
| `GITHUB_NOT_CONNECTED`, `GITHUB_TOKEN_EXPIRED` | The user's GitHub Copilot connection in the Studio is missing or expired | Call `set_up_studio` once: the user connects (or switches account) in the card. Carry on with what does not need it, and run the step again when the card's message says the Studio is set up. A Studio older than 2.6.0: give the link in the remediation once instead |
| `NOT_READY` | A step it needs has not run (no evidence, no analysis, no skills; `scope: "design"` before today's process is mapped) | Run the step the remediation names, then call again |
| `VALIDATION_FAILED` | An argument or a file was refused | Fix it as the message says; never resend the same thing |
| `FILE_REJECTED` | A file's type, size, label or encryption was refused | Tell the user; carry on without it |
| `RATE_LIMITED` | Too many calls or jobs at once, or the day's demo packs are used up | Wait `retry_after_seconds` when given; for demo packs, use "Without the demo pack" in demo-pack.md |
| `FEATURE_DISABLED` | This Studio does not offer the feature | Use the fallback in demo-pack.md |
| `NOT_FOUND` | The ID is wrong or the item was deleted | Look it up again with `find_customer_processes`, `get_workshop` or `list_artifacts` |
| `JOB_FAILED` | The job hit a problem the Studio could not resolve | Retry once; if it fails again, give the user the message and the workshop's `web_url` |

A job interrupted by a Studio restart fails with "This job stopped when the Studio restarted." Start it again once.

## Time

A whole run takes about 35 minutes for a video and PowerPoint, 50 for an interactive demo and an hour for everything: the brief, then the analysis with web research, the case check (with the servers for everything), the skills (for an interactive demo and everything) and the pack. The two guided checks add the time the user takes to answer. Tell the user the plan and the time at the start, then keep each update to one line.
