---
name: reimagination-studio-log-work
description: >-
  Adds evidence to an organisation's workshop in Reimagination Studio: the meetings, Teams transcripts, emails and documents the user
  picks, each as its own evidence, and skills or a plugin built in Cowork, which become the workshop's skills. Then the analysis
  runs. Video and audio recordings go on the Studio's Evidence tab. Evidence from a moment of a team's work (Workshop 1's notes,
  real examples, the pilot's findings) refines the case and the skills, and brings the plugin up to date, with the deck and the
  sample data when there are any. Use when the user says "Add the evidence from Workshop 1 for [organisation]", "Add real examples for
  [organisation]", "Add the pilot's findings for [organisation]", "here is all the evidence", "log this plugin we built", "log all of
  this" or "add these to my workshop for [organisation]". Do NOT use for a first plugin from this material
  (reimagination-studio-reimagine), a first demo (reimagination-studio-build-demo) or existing files (reimagination-studio-get-files).
metadata:
  version: "2.19.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: add the evidence

The user has done work with a team (meetings, emails, documents, skills built in Cowork) and wants it in Reimagination Studio, where it becomes evidence for the analysis and, across the team, for the scenario library. This skill reads what they picked, puts each item in the organisation's workshop as its own piece of evidence and starts the analysis. A team's work has two kinds of step, the first version and more evidence: when the evidence comes from one of its moments and the work has its skills or a demo, this skill goes straight on to bring them up to date (step 5), so the user does nothing twice.

## Rules

1. **Each item is its own evidence**, with a one-line description of what it is, so that the analysis and the library can trace every finding to its source.
2. **What may be uploaded:** items classified General, Non-Business or Public, unencrypted. An item labelled Confidential or Highly Confidential, or encrypted, is left out: say which and why. Never upload anything the user did not pick.
3. **People by role.** In the meeting and email notes you write, name people by role ("the CFO", "the account manager"), never by name, and leave out email addresses and telephone numbers. A document uploaded as it is keeps its own content.
4. **One question at most:** which workshop when the organisation already has several and none is named (step 3), which moment when the words do not say (step 1, catching up), or, when nothing was attached or named, what to add.
5. **No duplicates:** give every call that creates something a `client_request_id` (a new UUID) and reuse it on a retry.
6. **Logging does not wait for the analysis:** start it and reply, or hand over to the update (step 5), which waits for it.
7. **Style:** plain global English (or the user's language): short sentences, common words; a short reply.

## Step 0. Preflight

Call `get_studio_status`. Note `limits.max_files_per_call` and `limits.max_evidence_mb`, and whether `capabilities` has `analyse_on_upload` (contract 2.4.0) and `skill_import` (contract 2.15.0). If `setup.needed` (GitHub Copilot, which runs the Studio's models, is not connected), the files can still be logged: log them, then call `set_up_studio` so that the user can connect GitHub Copilot and choose their models in a card in the conversation, and say in the reply that the analysis starts once they have. When the card's message arrives ("I have set up Reimagination Studio…"), call `analyse_workshop` with the workshop and `depth: "full"`, and do not wait for it. A Studio older than contract 2.6.0 has no `setup`: when `github.status` is not `connected`, give `github.connect_url` in the reply instead.

## Step 1. Read what the user picked

Read every item in full: the documents attached or picked, the meetings (the transcript, or the recap and notes when there is no transcript), Teams transcript files (`.vtt` or `.srt`), the emails and their threads, and any skills built with the team in Cowork (a SKILL.md, a skill folder or a plugin zip). Note for each: what it is, the organisation, the date, and the process or topic it concerns. When nothing was attached or named (for example a Continue from the start card), ask in one line for the material: Workshop 1's notes, transcript or recording, Workshop 2's real examples, or the pilot's findings, as the moment needs; then wait.

**A video or audio recording** (mp4, mov, webm, m4a, mp3, wav and the like) cannot go through Cowork. The Studio's Evidence tab takes it: it turns the speech into text, keeps only the transcript and deletes the recording (up to two hours, 1 GB). Say so in one line, with the link to the workshop (step 3). When the meeting has a Teams transcript or recap, use that here as well.

**The moment** the material comes from: Workshop 1 (what the room said: notes, the recording, canvases), Workshop 2 (the team's real examples: real inputs, outputs and edge cases for the skills) or the pilot (what the team measured or found). Take it from the user's words or, when a workshop is named, from its journey's `current` moment (`workshop_1`, `workshop_2` or `pilot`). Material that is none of these has no moment.

**Catching up.** One session sometimes covers more than one moment (Workshops 1 and 2 on the same day), or the user is logging everything done so far in one go. Give the material the latest moment it covers: the Studio counts every moment before it as done, so the journey moves straight on. When the words do not say which moment and the workshop is known, this is the one question (rule 4): `AskUserQuestion`, "Which part of the work is this from?", with Workshop 1, Workshop 2 (it covers Workshop 1 too), the pilot, and "None of these", the journey's `current` moment marked recommended.

## Step 2. Turn each item into a file

Work in `working/rs-log/<organisation-slug>/`.

Use what the user picked, not a new mailbox search. With capability `work_evidence`, send `purpose` on each
`add_evidence` item when known: `input` for a representative starting file, `output` for an accepted example,
`source` for the location and selection rules, `automation` for a trigger or follow-up, `logo` for an image or
`template` for a blank Office document. Omit it for general context. Include diagrams as PNG or JPEG with a short
description. With older versions, describe the purpose in `description` and do not upload unsupported images.
Confirm ambiguous input/output pairs, not every file. Mark what a new example supersedes. A role is not approval
to package a file: pass any explicit distribution approval and its evidence ID to the skill that builds, scoped to one skill.
Never put real input records in the demonstration data.

Record an exact location in notes, not just "use SharePoint". For a recurring request, preserve the trigger, time
zone, destination group, approver, monitoring period, reporting cadence and stop condition. This logs a requirement,
not an instruction to activate it. Never send, schedule or monitor from this skill.

| Item | File | `kind` |
|---|---|---|
| A document (Word, Excel, PowerPoint, PDF, Markdown, text, CSV, JSON) | the file as it is | `solution_brief` for a solution brief, otherwise `document` |
| A meeting | `<date> - <meeting title> - meeting notes.md`: the date, attendees by role, the transcript or recap, the decisions and the actions | `transcript` with a transcript, otherwise `notes` |
| A Teams transcript file (`.vtt` or `.srt`) | `<date> - <meeting title> - transcript.md`: the date, then what was said in order, each speaker by role (never by name), without the timings | `transcript` |
| An email thread | `<date> - <subject> - email.md`: the date, sender and recipients by role, and the messages, newest last; or the `.eml` file itself when it holds no contact details | `notes` |
| Skills or a plugin built in Cowork | with `skill_import`: the plugin zip as it is, or one zip of the skill folders (each folder with its SKILL.md and its files), for `import_skills` (step 4); without it, `<skill-name> - SKILL.md` | without `skill_import`: `document`, described as "A Cowork skill built with the team: <what it does>" |
| A workshop summary or a task canvas from the meeting | the file, roles only | `workshop_summary` or `task_canvas` |

Keep file names short and with their extension. Skip an item that is empty or that you could not read, and say which.

## Step 3. Find the workshop

**A workshop is named** (a workshop ID in brackets, `[w_…]`, from the start card's Continue, the Studio's home page or the skill that handed over): that
workshop, without asking; `get_journey` with its `workshop_id` gives its organisation, work and `web_url`. Otherwise call
`find_customer_processes` with the organisation (and `tpid` when known).

- **The organisation has workshops:** ask one `AskUserQuestion`: "Where should this go?", with one option per workshop that fits (its process and title, and when it was last updated), the best match first and marked "(recommended)", and a last option **New workshop**. Take the answer.
- **The organisation has none,** or the user chose New workshop: `create_customer_process` when no process matches (the organisation, the process the material is mostly about, the business unit, the industry and `account.tpid` when the account number is known: the Studio keeps one organisation for each number), then `create_workshop` with the title "<process> - logged work, <Month YYYY>", `stage: "post_workshop"` when the material comes from meetings with the organisation (otherwise `pre_workshop`), and the objective in one sentence from the material.

Then say in one line where the evidence goes: "**Working in:** <organisation> › <process> › <workshop>", linked to its `web_url`.

## Step 4. Add the evidence and start the analysis

Call `add_evidence` with the workshop and the files, at most `limits.max_files_per_call` a call, each with its `file`, `file_name`, `kind`, `classification` (from its label: `general`, `non_business` or `public`) and `description`, and, when the material has a moment (step 1) and `capabilities` has `evidence_moment` (contract 2.14.0), `moment` (`workshop_1`, `workshop_2` or `pilot`) on every call. Task canvases filled in the room go in as `task_canvas`, each its own file, roles only: the analysis treats them as confirmed. Pass `analyse: true` on the last call: the Studio then starts the full analysis on its own and answers at once. Its `analysis` says how it went: started or `queued` (with its `job_id`; an analysis already waiting reads these files too), or `not_started` with the reason and `connect_url`. Do not call `get_job`.

**Skills or a plugin built in Cowork** (with `skill_import`): call `import_skills` with the workshop, the zip as `file` and `file_name`, the `moment` when the material has one, and a `client_request_id`; one call per zip. Each skill becomes the workshop's current version of it: a new version of the skill with the same name, or a new skill. The Studio keeps them as they are when the work is updated, and the plugin for the organisation's tenant carries them. When only skills were logged, nothing needs analysing: skip `analyse: true`.

For each item refused or skipped, keep the reason for the reply. After a workshop session, record it with `record_outcome` (the workshop, the session's date): `workshop_held` for Workshop 1 or 2, and `canvases_confirmed` when canvases were logged.

## Step 5. More evidence refines the work

When the material has a moment, call `get_journey` with the workshop. When its `demo` moment (the first version) is done, the evidence refines the case and the skills now: say so in one line, then hand over at once, asking nothing. The workshop's `decks` say what to bring up to date: with a deck the work has a demo, without one it has its skills and their plugin only, and a deck or a movie nobody asked for stays unmade.

| Moment | Hand over to | With |
|---|---|---|
| `workshop_1`, no deck | reimagination-studio-reimagine | "Update the plugin for <organisation> [w_…]": the case, the skills and the plugin refined from what the room said |
| `workshop_1`, a deck | reimagination-studio-build-demo | "Update the demo for <organisation> [w_…]": the same, with the deck and the sample data back up to date |
| `workshop_2`, no deck | reimagination-studio-reimagine | "Update the plugin for <organisation> with the real examples [w_…]": the skills refined with the real examples |
| `workshop_2`, a deck | reimagination-studio-build-demo | "Update the demo for <organisation> for the team to test [w_…]": the same, with the plugin made for the team to test on their own |
| `pilot` | reimagination-studio-package-plugin | "Update <organisation>'s cost and benefit with the pilot's findings [w_…]", with each figure measured and who measured it, by role |

Skip the reply below: the skill handed over replies, with this step's list of what was added and anything refused. When the work has no first version yet, or the analysis did not start (GitHub Copilot not connected), reply as below.

## Step 6. Reply

Reply in a few lines:

- the workshop as "**Working in:** <organisation> › <process> › <workshop>", linked to its `web_url`, and whether it is new or existing;
- what was added: one line per item with its kind, one line per skill imported (its name, and new skill, new version or unchanged), and any item left out with the reason;
- any recording, with the link to the workshop's Evidence tab, where the user adds it to be turned into text;
- that the analysis is running in the Studio (or why it has not started: when GitHub Copilot is not connected, that it starts once they have finished in the setup card), and that the workshop's Evidence and Today tabs show the result when it finishes;
- **one next step**, in bold: the workshop's `next.say` from `get_journey` (contract 2.9.0); with no skills yet, "Reimagine <process> for <organisation>", which turns this evidence into a plugin. Without the journey, say that in one line.

Reply in the user's language. When they sent "all the evidence" and some of it could not be read (a protected file, a link they cannot
open), list it in one line each and carry on with the rest; never stop the whole upload for one item.
