# Update the demo after new evidence

For a retry **without new evidence** after a pre-workshop pilot-readiness refusal, use "Resume a stopped demo" in
`run.md` instead. The previous completed analysis is the one that needs to be reconsidered.

Read this at step 0 when the message is "Update the demo for [organisation] [w_…]". reimagination-studio-log-work hands over with it once
Workshop 1's notes, Workshop 2's real examples or the pilot's findings are in the workshop, and the analysis has started. Bring the same
three files up to date (the deck, the sample data and the plugin), asking nothing: the user should not have to do anything twice.

1. **The workshop** is the one in brackets. `get_journey` with its `workshop_id` gives the organisation, the work and `web_url`; say
   "**Working in:** <organisation> › <work> › <workshop>". Never make another workshop.
2. **Before:** `get_workshop` with `include: ["case"]`, for the figures before the update.
3. **The analysis.** `list_jobs` with the workshop and `kind: "analysis"`: a job `queued` or `running` is the one the evidence started;
   follow it with `get_job` and `wait_seconds: 25` (10 to 15 minutes). With none running and none that finished after the evidence was
   added (`get_workshop` with `include: ["evidence"]`: the newest `added_at`), start `analyse_workshop` with `depth: "full"` and follow it.
4. **What changed:** `get_workshop` with `include: ["analysis", "case", "suggestions"]`. Apply “Check the route” in run.md:
   stop on a no-skill qualification with its evidence and next step, or on an incomplete analysis with its remedy. Otherwise
   give the headline, case figures before and after, and the routes now suggested. Keep imports, even on a mismatch. No
   `review_case` and no new servers: check that the current dependencies are still available before promising a live demo.
5. **The size:** the size made before (`list_artifacts` for the workshop: a plugin or sample data means Interactive demo or more), at
   least **Interactive demo**.
6. **For the team to test:** when the message says the plugin is for the team to test (after Workshop 2's real examples), pass
   `plugin_audience: "customer"` to `produce_demo` at step 9: synthetic data only, notes for their administrator, no account
   identifiers. Rebuild any supervised demo version for its intended target first. Withhold the plugin unless validation passes
   and `customer_safe` is true. Say what to fix.
7. Go on from step 7, following “Forge and verify” in run.md. Refresh the changed work without overwriting imports. Only say the
   demo is up to date when the requested parts succeeded. Each new file has a new build tag: name the earlier copy in `output/`
   that each one replaces, so the user can delete it, and upload the new plugin in place of the old one.
