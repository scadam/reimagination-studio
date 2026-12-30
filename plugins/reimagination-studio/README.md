# Reimagination Studio plugin for Copilot Cowork

Version 2.17.0, 30 December 2026.

**"Give me a demo for [customer]"** is enough. Cowork chooses one job that suits the customer, builds a synthetic example in your
Reimagination Studio workspace and brings back three files: the **Cowork plugin**, a **PowerPoint deck with a movie in it** and the
**sample files**. They are for rehearsal, not evidence that the customer works this way.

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
| "Give me a demo for [customer]" | One complete demo, with no questions |
| "I am meeting the finance team at [customer] and need a demo" | A demo for that team's work, checked with you twice on the way |
| "What should I show [customer]?" | Ideas from the scenario library, nothing built |
| "Add the evidence from Workshop 1 for [customer]" | Your notes, transcripts and files refine the case and the skills |
| "Prepare Workshop 1 for [customer]" | The agenda and the questions that matter most |
| "What should I ask next?" with your notes | The next questions, while you are in the room |
| "Make the plugin for [customer]" | The plugin the customer tests on their own, checked for anything internal |
| "Plan the pilot for [customer]", "Readout for [customer]" | A dated pilot plan, then the results against the baseline |
| "Prioritise [customer]'s use cases" with a list | Every item scored, and the few to build first |
| "Programme update for [customer]" | Where each piece of work is, and what is in the way |
| "Add the pipeline for [customer] to my CRM" | A proposal to approve, then the records, through your own CRM connector |
| "Get me the deck for [customer]" | Files the Studio made before |

## The skills

| Skill | For |
|---|---|
| `start` | The start card, and what is next for a customer |
| `build-demo` | A demo from a name, a task, evidence or a library scenario |
| `suggest-demo` | Ideas for what to show |
| `log-work` | Adding evidence, and skills built in Cowork |
| `prepare-workshop` | The agenda and the questions for each workshop |
| `customer-plugin` | The customer's plugin, Autopilot routines, app packages and the cost and benefit |
| `plan-pilot`, `readout` | The pilot's plan and its results |
| `prioritise`, `review` | A long list scored, and the monthly review of the few chosen |
| `pipeline` | An opportunity and its milestones for the CRM, once you approve |
| `solution-brief` | A Word brief, when you ask for one |
| `get-files` | Files made before |
| `insights` | How the Studio is used, for the people who run it |

Each is named `reimagination-studio-<skill>` in the package.

## What it does with your data

- It reads your Microsoft 365 content only when you ask it to, with your own permissions.
- What you add goes to your organisation's Studio, in your own workspace. The people who run the Studio can open it.
- Nothing is sent to a customer, and nothing is written to a CRM, until you say so.
- Upload only what your organisation allows: the Studio is for material classified General or Public.

Reimagination Studio is an open-source sample, not a Microsoft product. The source is at github.com/scadam/reimagination-studio.
