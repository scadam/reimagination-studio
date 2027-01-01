---
name: reimagination-studio-insights
description: >-
  For Reimagination Studio's service owners: turns what the team builds in the Studio into a leadership briefing on reusable
  patterns to scale. Through the Reimagination Studio connector it reads the usage report and the patterns across real organisations
  (each kind of work with its organisations, typical and best-case value and readiness to package), then opens any workshop behind a
  pattern in full: the evidence and, when needed, its text, the diagnosis, the case, what each skill does and the tools it uses.
  Writes a Word briefing (slides on request). What is worth adding to the scenario library is promoted in the Studio, not drafted
  here. Use when asked "what patterns are we seeing", "which scenarios should we scale", "leadership update on Reimagination
  Studio", "harvest reusable patterns" or "analyse the Studio's usage". Only the Studio's service owners can use it: for anyone
  else the connector refuses.
metadata:
  version: "2.1.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: insights for scaling

Leadership wants to know what the team is doing in Reimagination Studio and which of it can be harvested into reusable patterns that more people can run with more organisations. This skill reads the Studio's own analytics through the Reimagination Studio connector, opens the work behind the patterns in as much detail as the task needs, and writes the briefing. The scenario library is fed by the Studio itself: a service owner promotes a group of skills in Reimagination Studio (Impact and usage → Scenario library), and the Studio writes one generic skill from the group, checks it and opens the pull request. The service-owner tools (`get_usage_report`, `get_patterns`, `inspect_workshops`) answer only the Studio's service owners; everyone else is refused with `FORBIDDEN`, and every workshop read is recorded in the Studio's usage log.

## Outputs of one run

| Output | Where | Audience |
|---|---|---|
| Leadership briefing (Word) | `output/` | Internal: it names organisations and colleagues and states modelled values |
| Slides (PowerPoint), only when asked | `output/` | Internal |
| A short summary of the patterns, the value and the next steps | The reply | The user |

## Rules

1. **Service owners only.** Stop at step 0 if the user is not one. Never try to reach a colleague's workshop another way.
2. **Read what the task needs.** Every `inspect_workshops` call is logged. Open at most five workshops a pattern and thirty in a run unless the user asks for more. Ask for `skill_text` only when the user wants the skills' text, and for `evidence_text` only when a pattern's evidence summary is too thin to explain the problem; one call returns at most 150,000 characters of evidence text, shared between its workshops, so read fewer workshops a call when you need it.
3. **Internal only.** The briefing names real organisations and colleagues and states modelled values. Never send, share, post or publish it; the user decides who sees it.
4. **The scenario library is the Studio's.** Never write library drafts or library entries. When the user wants a pattern in the scenario library, say that a service owner promotes the group in Reimagination Studio: Impact and usage → Scenario library, and name the pattern's skills and organisations so they can find it there.
5. **Figures exactly as the Studio states them.** Values are modelled a year after the risk adjustment, never realised: say so. Never add values in different currencies, and say which figure you quote: *typical* is the median of the cases, *best* the highest single case, *total* their sum. Never invent an organisation, figure, skill or system.
6. **People.** Name colleagues to say who built a pattern and whom to ask about it, never to rank or judge them.
7. **Plain language.** Plain global English (or the user's language): short sentences, common words, no hype; the Studio's own words for problems and redesigns ("work comes back for rework", "prevent the need"), not Lean or Six Sigma jargon unless the audience uses it.

## Companion files

Paths are relative to this skill's folder. Read `references/briefing.md` at step 5: the briefing's structure and how to read the numbers.

## Step 0. Preflight

Call `get_studio_status`.

- `roles` does not include `admin`, or `capabilities` does not include `service_insights`: tell the user this skill needs a service owner of Reimagination Studio and a Studio with contract 2.2.0 or later, and stop. Offer what they can do instead: the patterns in their own work with `find_customer_processes` and `get_workshop`.
- Note `contract_version`: 2.4.0 or later adds `evidence_text` to `inspect_workshops`; with an older Studio, work from the evidence summaries and say so.
- The service-owner tools run no model and need no GitHub Copilot connection.

## Step 1. Scope

Use what the user said; ask one `AskUserQuestion` at most, and only for what is missing:

- **Period** for the activity figures: 30 days, 90 days (default) or 7 days. The patterns cover all real work so far, whatever the period.
- **Focus:** everything (default), one sector, one kind of work, one pattern, or named workshops.
- **Depth:** the top five patterns (default), or more.
- **Slides:** only when asked; the Word briefing always.

## Step 2. Read the Studio's view

1. `get_patterns`. Note `scope`, each kind of work in `kinds_of_work` (its `readiness`, `customers`, `sectors`, `counts`, `value`, `problems`, `redesign`, `systems` and `workshops` with their IDs), `value_cases` and `diagnosis`. `commentary` is Copilot's grouping as a service owner last wrote it, before the Studio stopped writing them; it is null when there is none.
2. `get_usage_report` with the period as `days` and `include: ["workshops"]`: `summary_text`, `insights`, `people`, `customers`, `journey`, `value` and the workshop rows (owner, stage, value, hero KPI, kind of work).

## Step 3. Choose the patterns

Take the kinds of work with `readiness` `package` or `emerging`. When there is a commentary, use its patterns where they group the same work more sharply (their numbers are the Studio's own, worked out again now), and say when it was written (`written_at`). Within the focus, rank them: `package` before `emerging`, then by organisations, then by best value. Keep the top five (or the number asked for). A kind of work with one organisation is a lead to watch, not a pattern: list it under "To watch" in the briefing.

## Step 4. Open the work behind each pattern

For each chosen pattern, choose up to five of its workshops: the furthest along first, one per organisation where you can. Call `inspect_workshops` once per pattern with those IDs and no `include` (everything but the skills' text, the evidence text and the library entry); add `"evidence_text"` only when the evidence summary is too thin to explain the problem.

From the answer, for the pattern as a whole:

- **The problem:** what the evidence summaries (and, with `evidence_text`, the files themselves) and the diagnoses say goes wrong today, the problems that recur (`diagnosis.problems[].kind`), and how firmly the evidence shows them (`observed`, `statement`, `calculated` stand; `hypothesis` and `assumption` are still to confirm).
- **What changes:** the redesign moves that recur (remove the work, prevent the need, give it to the agent, prepare evidence for a person, keep it with a person, add a control), and what stays with people.
- **The skills:** the skills that recur, by what they do (`what_it_does`, `when_it_runs`, the main `steps`, `inputs` and `outputs`), forged or only planned, with their check results.
- **The tools:** the MCP servers built and their tools (what each tool does), and the systems the analyses say the work needs (`tools.needed`).
- **The value:** each workshop's hero KPI and money a year (`case`), and the pattern's typical, best and total value with its currency and median return.
- **The organisations:** how many, which sectors, and which organisations (internal).
- **Gaps:** open questions, figures resting on assumptions, KPIs with no money, skills not yet built.

A workshop that answers with an `error` is skipped; say so in the appendix. For more on one workshop (its storyline, its suggestions, its demo design), `get_workshop` and `get_demo_design` read any colleague's workshop when given `as_user` with the colleague's email.

## Step 5. Write the briefing

Follow `references/briefing.md`. Work in `working/rs-insights/`, then publish `output/Reimagination Studio patterns - <Month YYYY>.docx` with Cowork's own Word document creation, and slides the same way when asked. For each pattern ready to package, the recommendation is its promotion: "a service owner promotes the group in Reimagination Studio: Impact and usage → Scenario library", naming its skills and organisations.

Confirm each file in `output/` before saying it is ready.

## Step 6. Reply

Reply briefly: the headline; the patterns ranked, each with its organisations, typical and best value (with the currency) and readiness; the two or three recommendations, with the patterns to promote in the Studio; the gaps; the file names. Remind the user the briefing is internal and the values are modelled.
