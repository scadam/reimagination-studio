---
name: reimagination-studio-review
description: >-
  The programme update for an organisation: every piece of work it has in Reimagination Studio (each item chosen from its scored list of use
  cases is a workshop), where each is on the journey, its next step and what its last review said, in one table in the reply. Asks once
  what is in the way, the help needed and what was learned (or reads the meeting's notes), and on the user's word keeps it as the month's
  review, so the home page and next month's update show it. A slide only when asked. Use when the user says
  "Programme update for [organisation]", "Give me a programme update", "What's the status of [organisation]'s programme?", "Where are
  [organisation]'s projects?", "Prepare the monthly review for [organisation]", "Here are the notes from [organisation]'s monthly review" or "Record
  [organisation]'s review: ...". Do NOT use to score a list of use cases (reimagination-studio-prioritise), for one workshop's next step
  (reimagination-studio-start) or the pilot's readout (reimagination-studio-readout).
metadata:
  version: "2.13.0"
  author: "Reimagination Studio"
  plugin: "Reimagination Studio"
---

# Reimagination Studio: the programme update

An organisation's programme is the few pieces of work it chose from its long list (reimagination-studio-prioritise scores the list and starts
a workshop for each). Once a month its leaders review them: where each is, what is in the way, the help needed, what was learned and the
next steps. Each piece of work is a workshop in the Studio, so the Studio already knows where each is and what comes next. This skill puts
that in one table, asks once for what only people know, and keeps it.

## Rules

1. **No file unless asked.** The review is one table in the reply. "Make it a slide" makes one slide, one file.
2. **What people said, never made up.** The stage and the next step come from the Studio; the status, what is in the way, the help needed
   and the learnings come from the user, the meeting's notes or a file they attach. Never guess a blocker or a status.
3. **Roles, never names**, and no contact details (the Studio refuses them).
4. **Keep only on the user's word**: their answers to the question, or "record".
5. **Style:** plain global English (or the user's language): short sentences, common words; short.

## Step 0. Preflight and the work

1. `get_studio_status`: reading needs `journey`; keeping the review needs `monthly_review` (contract 2.13.0). Without it, say in one line
   that the Studio needs updating; the table is still made and nothing is kept.
2. `get_journey` with the organisation (`customer_name`, or `tpid`). Several organisations match: one `AskUserQuestion`, "Which organisation?". None,
   or no workshops: say so in one line, and offer "**Prioritise <organisation>'s use cases**" (reimagination-studio-prioritise: attach the
   worksheet or list; it scores every item, proposes the top few and starts a workshop for each).
3. The pieces of work are the organisation's workshops. None yet: say so in one line, and offer "**Prioritise <organisation>'s list**".

## Step 1. The table

One row for each piece of work: blocked first, then at risk, then the rest in the order of the journey (furthest first).

| # | Work | Where it is | Next step | Last review | In the way, help needed |
|---|---|---|---|---|---|

- **Work:** the process (the team's work), and the workshop's title when there are two for the same work.
- **Where it is:** the current moment's name and the moments done ("Workshop 2: add real examples, 2 of 4").
- **Next step:** `next.say`, as the user would say it in Cowork.
- **Last review:** the review's date and status (On track, At risk, Blocked, Done), or "Not reviewed yet".
- **In the way, help needed:** the last review's blockers and help needed, in a few words.

When the user attached the skill register's export, the triage workbook or the dashboard, add a **Register** column with each item's
status there, matched by title. Under the table, one line of counts: "<n> pieces of work: <n> blocked, <n> at risk, <n> on track, <n>
not reviewed yet."

**The meeting's notes** (pasted, attached, or a recording's transcript): read them for each piece of work and fill in the status, what is
in the way, the help needed, the learnings and the next steps agreed, only from what was said. Show the table with these, marked "from the
notes", and ask: "**Shall I keep this review in Reimagination Studio?** Reply **record**, or name a change."

## Step 2. Ask once

Without notes, end the response with one question in the chat:

"**What should I keep for each piece of work?** For each: on track, at risk, blocked or done; what is in the way and the help needed (from
which team); what was learned; the next steps. Reply in one message by number (for example "2 blocked: waiting for the data extract, help
from IT data; learned: start with the exceptions"), or **none**."

## Step 3. Keep it

For each piece of work the answer (or the notes) covers: `record_review` with its `workshop_id`, the `status` and only the fields that
were said (`blockers`, `help_needed`, `learnings`, `next_steps`), roles never names, and a `client_request_id`. A second call on the same
day updates that day's review. Then show the table again and say in one line: "Kept the review of <n> pieces of work in Reimagination
Studio: the home page and next month's review show it."

## Step 4. A slide, only when asked

"Make it a slide" (or "one slide for the leaders"): one 16:9 slide with Cowork's own PowerPoint skill, titled "<organisation>: monthly review,
<Month YYYY>", the table as it stands, each status as its word with a coloured dot beside it (green on track, amber at risk, red
blocked, blue done, grey not reviewed), never the colour alone, in plain styling the user can brand. Save it in `working/rs-review/`, publish it with `CopyArtifact(surface="output",
source="working/rs-review/<file>", destination="<file>")` as "<organisation> - monthly review - <Mon YYYY>.pptx", and confirm it with Glob in
`output/`. One file.

## Step 5. Reply and one next step

The table and the line of counts, then **one next step**, in bold:

- the first review for this organisation: "**Say every month** and I will draft this review on the first Monday of each month." On "every
  month": tool search `SetupScheduledPrompt|GetScheduledPrompts`; `SetupScheduledPrompt` for the first Monday of each month at 08:00, each
  run in a new conversation, with the prompt "Use reimagination-studio-review to prepare the monthly review for <organisation>. Keep nothing
  until I say." Choose Activate, not Run now. No scheduling tool: say so in one line;
- otherwise the next step of the first piece of work that is blocked or at risk (its `next.say`), or of the one furthest behind.
