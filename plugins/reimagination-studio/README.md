# Reimagination Studio plugin for Copilot Cowork

Version 2.19.0, 1 January 2027.

**Turn how you work today into a plugin that does the routine part.** Attach a transcript and the documents behind a job, and say
**"Turn this into a plugin"**. Cowork uses your organisation's Reimagination Studio to map how the work is done today, show what goes
wrong in it, design the new way with skills and tools, and build it. You check three things on the way: what better looks like, how it
works today, and the new way. Then the plugin is in your output folder.

The plugin works through your organisation's own Reimagination Studio, as you. It was packaged for that Studio: its address is in
`manifest.json`, so a package made for one Studio does not work with another.

## Install it

1. In Cowork, open **Customize**, then **Plugins**, and choose **Upload plugin**. Select the zip. An administrator can publish it to
   everyone instead.
2. When Cowork asks, sign in with your work account.
3. Start a new conversation and say **"Reimagination Studio"**. A card shows where you left off and the ways to start. If a setup card
   opens, connect the GitHub account that has your GitHub Copilot plan: it runs the Studio's models.

A new version replaces the one installed. Remove the old one first if Cowork keeps both.

## What to ask

| Say | What happens |
|---|---|
| "Turn this transcript into a plugin", with the file | Today's process, the new way, and a plugin that works in Cowork |
| "Reimagine how we handle supplier invoices", with documents, or in your own words | The same, from whatever you have |
| "Where should we start?" | Work worth changing, from the scenario library. Nothing is built |
| "Add real examples for [organisation]", with finished cases | They refine the skills, and the plugin comes back up to date |
| "The team is six people", "The pilot measured 83%" | The cost and benefit, with your own figures |
| "Prepare Workshop 1 for [organisation]" | The agenda and the questions that matter most |
| "What should I ask next?" with your notes | The next questions, while you are in the room |
| "Make the plugin for [organisation]" | The plugin for others to test, checked for anything internal |
| "Plan the pilot for [organisation]", "Readout for [organisation]" | A dated pilot plan, then the results against the baseline |
| "Prioritise [organisation]'s use cases" with a list | Every item scored, and the few to build first |
| "Programme update for [organisation]" | Where each piece of work is, and what is in the way |
| "Give me a demo for [organisation]" | A made-up example to show: a plugin, a deck with a movie, and sample files |
| "Get me the plugin for [organisation]" | Files the Studio made before |

An **organisation** is whoever the work belongs to: a company, a department or a business area.

## The skills

| Skill | For |
|---|---|
| `start` | The start card, and what is next |
| `reimagine` | From transcripts, documents or a description to a working plugin |
| `suggest-demo` | Finding work worth changing, and the scenario library |
| `log-work` | Adding evidence, and skills built in Cowork |
| `package-plugin` | A plugin for others to run, Autopilot routines, app packages and the cost and benefit |
| `prepare-workshop` | The agenda and the questions for a workshop with the team |
| `plan-pilot`, `readout` | The pilot's plan and its results |
| `prioritise`, `review` | A long list scored, and the monthly review of the few chosen |
| `build-demo` | A made-up example of the work, with a deck and a movie, to show to others |
| `solution-brief` | A Word brief, when you ask for one |
| `pipeline` | An opportunity and its milestones for a CRM, once you approve |
| `get-files` | Files made before |
| `insights` | How the Studio is used, for the people who run it |

Each is named `reimagination-studio-<skill>` in the package.

## What it does with your data

- It reads your Microsoft 365 content only when you ask it to, with your own permissions.
- What you add goes to your organisation's Studio, in your own workspace. The people who run the Studio can open it.
- Nothing is sent to anyone, and nothing is written to a CRM, until you say so.
- Upload only what your organisation allows: the Studio is for material classified General or Public.

Reimagination Studio is an open-source sample, not a Microsoft product. The source is at github.com/scadam/reimagination-studio.
