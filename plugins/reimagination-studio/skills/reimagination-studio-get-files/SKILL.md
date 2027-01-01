---
name: reimagination-studio-get-files
description: >-
  Brings back the files Reimagination Studio made for an organisation's work: the deck (with the movie and both workshops' agendas), the
  Cowork plugin and the sample data, the movie (also in another language) or an app package. Finds the
  organisation's workshops, offers the choice when there is more than one, takes the newest file of the kind asked for, makes it when
  there is none yet (or a fresh deck when asked), and saves it to output/. Use when the user says "I would like the deck for Contoso",
  "get me the PowerPoint for [organisation]", "make me a fresh deck for [organisation]", "download the latest plugin for [organisation]", "the
  sample data for [organisation]", "the video for [organisation]", "the French movie for [organisation]"
  or "send me the files from Reimagination Studio for [organisation]". Do NOT use to build or update a demo
  (reimagination-studio-build-demo) or to add evidence (reimagination-studio-log-work).
metadata:
  version: "2.16.3"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: get the files

An explicit request for **a demo** with an organisation's name is a new build, not a lookup. Pass it directly to
reimagination-studio-build-demo unless the user asks for a previous demo or specific files.

The user wants a file the Studio already made, or can make in minutes, for one of their organisations. A team's work has three files: the deck, the plugin and the sample data. This skill finds the one asked for, asks only when there is a real choice between workshops, and saves it to `output/`.

## Rules

1. **The user's own workshops** (a service owner may name a colleague's: pass `as_user` with the colleague's email only when they ask).
2. **One question at most:** which workshop, when the organisation has more than one with files.
3. **The newest file of the kind asked for** (a fresh deck when the user asks for one). When the user asks for "the files" or "everything", bring the deck, the plugin and the sample data that exist; make only the deck when there is none. The movie plays in the deck: bring the video on its own only when the user names it.
4. **The deck is the one deck:** the newest presentation named "<organisation> - <workshop> - Deck" ("Customer deck" on an older Studio, "Executive summary" before contract 2.14.0). A workshop-pack deck made before (named "Workshop 1 discovery", "Workshop 2 build", "Pilot plan", "Pilot readout", "Sponsor prep" or "Pre-read") only when the user names it.
5. **Nothing leaves:** never send, share or publish a file outside the user's own Cowork folders (saving it to `output/` is how they get it); the deck is internal until the user has reviewed it.
6. **Style:** plain global English (or the user's language): short sentences, common words; a short reply.

## Companion files

`scripts/fetch_artifact.py` (step 4). Find it with `find / -path "*reimagination-studio-get-files/scripts/fetch_artifact.py" 2>/dev/null`; `SKILL_DIR` is two levels up.

## Step 1. What, and for whom

From the user's words take the organisation and the kind: `presentation` (deck, PowerPoint, slides), `video` (video, movie, MP4, sizzle), `cowork_plugin` (plugin), `demo_documents` (sample data, demo documents, demo files), `app_package` (an app's package, contract 2.17.0), or all of them.

**The movie in another language** ("the French movie for [organisation]"): the `video` in that language, when the Studio made one (build-demo's `film_languages`); its name says the language. When there is none, say that "make the movie in French for [organisation]" makes it (reimagination-studio-build-demo).

**An app package** (a web app many people use, on Copilot Managed Runtime): the newest `app_package` for the plan named. When there is none, `export_app_package` with the workshop and the plan's `suggestion_id` (`get_workshop` suggestions with `routing: "cmr"`) makes it at once, with no model.

**The pipeline sheet** ("the pipeline Excel for [organisation]"): reimagination-studio-pipeline makes it.

**A skill from the Copilot Cowork scenario library** belongs to the library, not to an organisation. Call `get_cowork_scenario` with its `skill` (find it in `find_scenarios`' `cowork_scenarios` when only the work is named). Its `files` list each `artifact_id` (`lib_...`). Fetch only the files requested (normally the skill ZIP and sample files), as in step 4. Skip the organisation and workshop lookup. An older Studio may list `run_in_cowork.files` (`pk_...`). Give `add_to_cowork` and `sample_prompt` for the files you verified.

**Library ZIP recovery overrides the usual retry on attempt 2.** Use `artifact.sha256`, `artifact.bytes` and
`artifact.file_name`, never the wrapper's `part.zip` values. Pass any saved tool-result path with `--look-in`.
If Cowork did not save a single-part public library ZIP (`lib_...`, `application/zip`), use `if_not_saved` as
the arguments to `get_artifact`: same ID, `inline: true`, **no `part`**. On an older Studio use those arguments
directly. This returns the original ZIP. Check its size and SHA-256 against the first answer, then run the same
script **without `--parts`**. If still missing, make the last attempt with the usual parts. Do not retry a refusal.
Report any missing file. For public examples only, open `browse_cowork_scenarios` at the chosen skill for the
**Skill** and **Sample files** controls. Never rebuild a library file or use a workspace network download.
This recovery is not a substitute for building a tailored demo.

## Step 2. Find the files

1. Call `find_artifacts` with `customer_name` (and `kind` when one kind was asked for). It lists the files across the organisation's workshops, newest first, each with its workshop.
2. Call `find_customer_processes` with the organisation too, for the workshops that have no file of that kind yet.
3. Nothing found for that organisation: say so in one line, list the organisations' names that are close (from `find_customer_processes` with a shorter name) and stop; offer "build the demo for [organisation]".

## Step 3. Choose the workshop

- **One workshop:** use it.
- **Several:** ask one `AskUserQuestion`: "Which workshop?", with one option per workshop (its process and title, and the date of its newest file, or "no deck yet"), the most recently updated first and marked "(recommended)".

## Step 4. Bring the file back, or make it

For each kind asked for, in the chosen workshop:

- **It exists:** take the newest and call `get_artifact` with its `artifact_id` and `inline: false`. Use `artifact.sha256`, `artifact.bytes`, `artifact.file_name`, `parts` and `parts_arg` from this first answer. Call `get_artifact` again with the same ID and `part: 1`, then `part: 2` and so on to the last part, **one at a time**. Each arrives inside a ZIP. Do not open it yourself or use the wrapper's hash. Add `--look-in "<path>"` for any place Cowork said it saved a part. Omit `--parts` for whole files only, including the library retry above:

  ```bash
  python3 "$SKILL_DIR/scripts/fetch_artifact.py" --artifact-id "<artifact_id>" --sha256 "<sha256>" --bytes <bytes> --parts "<parts_arg>" --out "working/rs-files/<slug>/<file_name>"
  ```

  The script finds the tool results and writes the file only if the SHA-256 matches. `SAVED`: publish it below. For a single-part public ZIP use **Library ZIP recovery** above. Otherwise `PARTS MISSING`: request just the missing parts. `DOWNLOAD BLOCKED`: request the parts list and each part again. Run the script again. Never try a download link or the user's PC.

- **A fresh deck** ("make me a fresh deck", "a new deck with the movie"), or **no deck yet:** `create_presentation` with `style: "executive"`, `variant: "internal"` and a `client_request_id`; follow it with `get_job` and `wait_seconds: 25` (a few minutes; longer when it draws the demo movie for the first time), then bring it back as above.
- **A copy to share** ("a copy of the deck to share", "a deck I can send"): `create_presentation` with `style: "executive"`, `variant: "customer"` and a `client_request_id`: the same deck without the speaker notes, the internal figures, the internal pages, contact details or account identifiers. Bring it back as above, in place of the internal deck.
- **No video yet:** when `get_studio_status` lists `output_scopes`, `produce_demo` with `scope: "video_deck"` and a `client_request_id` (5 to 15 minutes; it counts as one of the day's packs): it makes the movie as an MP4 and a fresh deck that embeds it. Bring back both. An older Studio makes no video of its own: bring the deck, whose video slide carries the movie.
- **No plugin yet:** `export_cowork_plugin` with `audience: "internal"` and `include_connectors: true` (the Studio makes the workshop's next version); follow it with `get_job` and `wait_seconds: 25`, then bring it back. It needs forged skills: `NOT_READY` means none yet; say so. The plugin for the organisation to run is reimagination-studio-package-plugin ("Make the plugin for [organisation]").
- **No documents yet:** `get_demo_design` with `documents: true` gives them when the demo has been designed; when it answers `not_designed`, say that the demo has not been designed yet (the workshop's Demo tab, or "build the demo for [organisation]").

Stop after three attempts, or immediately on a refusal. Report the reason. A transfer problem is not a failed build. Do not send the user to Studio to download private files instead.

Making a file runs a model. `GITHUB_NOT_CONNECTED` or `GITHUB_TOKEN_EXPIRED` means the user's GitHub Copilot is not connected: call `set_up_studio`, ask them in one line to connect it in the card, and make the file when the card's message says the Studio is set up. Files that already exist come back without it.

Publish each file once with `CopyArtifact(surface="output", source="working/rs-files/<slug>/<file_name>", destination="<file_name>")`; if it reports "not visible yet", retry the same call. Should it refuse the video (an MP4), put the MP4 alone in a zip named after it (`<file_name>.zip`), publish that instead and say so. Confirm it with Glob in `output/` before saying it is ready.

## Step 5. Reply

Name only files actually verified and published in `output/`. Report missing files first. For each saved file, say when it was made, who it is for and how to use it. Call a library example generic, not the organisation's own. For a workshop, add its `web_url` (its Demo tab plays the movie), and say when a file was made just now rather than found.
