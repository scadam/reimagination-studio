# User guide

Reimagination Studio turns what a team tells you about its work into a demo of a better way, with the case for doing it. This guide goes through it page by page. The pictures show Adventure Works, a made-up bicycle shop that every Studio comes with.

- [Start](#start)
- [Find work worth doing](#find-work-worth-doing)
- [Set up a piece of work](#set-up-a-piece-of-work)
- [1. Goal](#1-goal)
- [2. Evidence](#2-evidence)
- [3. Today](#3-today)
- [4. With agent](#4-with-agent)
- [5. Build](#5-build)
- [6. Demo](#6-demo)
- [7. Downloads](#7-downloads)
- [Do it from Copilot Cowork](#do-it-from-copilot-cowork)
- [Work with other people](#work-with-other-people)
- [Good habits](#good-habits)
- [If something doesn't work](#if-something-doesnt-work)
- [Words you will meet](#words-you-will-meet)

**In a hurry?** Connect GitHub Copilot, open **Customers**, add a customer, a team and a workshop, put your files on **Evidence**, and press **Do it all now**. Come back in a quarter of an hour. Then read what it understood before you show it to anyone.

## Start

Open your Studio and sign in with your work account. If you see "You do not have access to this Studio", ask the person who runs it.

**Connect GitHub Copilot.** The Studio has no models of its own: everything it makes runs on your own GitHub Copilot. Open **Settings** at the top right and choose **Connect**. GitHub asks which account to use. Pick the one that has your Copilot plan. You do this once.

![Settings: the language, the GitHub Copilot connection, and the models](images/settings.png)

You can leave the rest of Settings as it is:

| Setting | What it does |
| --- | --- |
| **Language** | The Studio, and everything it writes from now on. What is already written stays as it is until you make it again |
| **Analysis**, **Skill author** | The models that read the evidence and write the skills. The list shows what your Copilot plan offers |
| **Reviewer** | A second model that checks each skill before you see it. **Automatic** uses one from another family when that helps |
| **Reasoning** | How long the models think. **Balanced** is right for most work |

**At the top of every page** there are three more buttons. **Hide names** replaces customers' names, for when you share your screen. The megaphone shows what's new in the Studio. **?** explains the page you are on.

## Find work worth doing

No evidence yet? Start on **Discover**. It has the [Copilot Cowork scenario library](https://github.com/scadam/cowork-scenario-library): ready-made skills for 13 industries. Search for a task or a role, or browse by industry or by function.

![Discover: search for work by task, role or outcome, or browse by industry](images/discover.png)

Open one to see the work, what goes in, what comes out, and a movie of it. **Use in a new workshop** takes it into a workshop of your own. It's marked as a reference there: it says nothing yet about how your customer works.

**Good candidates** are done often, by people you can name, in steps that follow each other, with a result someone can check. If a question in Copilot Chat would do, the Studio says so.

## Set up a piece of work

**Customers** has three columns, from left to right: a customer, a team or process there, and a workshop. The workshop holds the evidence, the case and the skills.

![Customers: the customer, its teams and processes, and the workshops for the chosen one](images/home.png)

Using it inside your own organisation? Then a customer is a department or a business area.

The **⋯** next to each name renames, copies, moves or deletes it. **Duplicate** a workshop to try something without touching the original.

A workshop has seven steps, from **Goal** to **Downloads**. A tick shows what is done, and **Next** takes you on. You can go back at any time.

## 1. Goal

Say what success looks like: the outcome in a sentence or two, and up to three measures, each with its value today and its target. **Draft it for me** writes a first version.

![Goal: the outcome, and two measures with their value today and their target](images/goal.png)

**What you expect to find** takes your own ideas, one a line. The analysis then says of each whether the evidence agrees, and why.

**Confirm** it when it's right. The analysis, the case and the skills all build on it. It's worth five minutes with the people whose work it is.

## 2. Evidence

Add what you have: Word, Excel, PowerPoint, PDF, text, CSV, emails, pictures, Teams transcripts (`.vtt`), and audio or video. A file can be up to 25 MB, and a recording up to 1 GB and two hours. A recording is turned into text and then deleted.

![Evidence: the files on the left, what the Studio understood in the middle, and its open questions on the right](images/evidence.png)

- **Say what each file is for.** An **example input** shows what the work starts from. An **expected output** shows what a good result looks like. This makes the biggest difference to the skills.
- **Notes from the room** takes what nobody wrote down: what starts the work, where the files are, who decides.
- **Workbooks** are read with their formulas and hidden sheets, not only their numbers.

Then there are two ways on:

| | What it does | Takes |
| --- | --- | --- |
| **Analyse** | Draws today's process first, for you to check. After that it designs the new way | A few minutes for each |
| **Do it all now** | Both at once, without the check | 5 to 15 minutes |

**Include web research** also looks up what matters in this industry, how this kind of process works, and the customer's published figures. It takes longer. The first searches use only the names, never your files.

**Open questions** are worth answering. Each says what the answer would change. **Re-analyse** uses your answers.

> Upload only what you may process with GitHub Copilot, and leave out personal details you don't need. [Where data goes](security.md#where-data-goes).

## 3. Today

Today's process as a map, with what goes wrong in it.

![Today: the map of the process, and the problems in it with how sure the Studio is of each](images/today.png)

**Diagnosis** lists the problems. Each says which steps it concerns and how sure the Studio is: *seen in the evidence*, *the customer's words*, worked out, or an assumption to check. Point at a problem to see its steps light up.

**Check it with the people who do the work.** Drag a step to move it, double-click to change its words, and connect steps by drawing from one to the other. **Tidy** lays it out again. **Confirm today and make the new way** starts the next part.

**PowerPoint** exports the map as shapes you can edit.

## 4. With agent

This page has three parts.

**Process** is the new way. Each skill is a frame around the work it does, with the tools it uses. People, and what they decide, stand outside the frames.

![With agent: two skills with their steps and tools, and the people who confirm, review and decide](images/new-way.png)

**People and checks** answers what people ask first: *what do we still do, and how do we know it works?*

![People and checks: each hand-off from the agent to a person, what people still do, and how it's checked](images/people-checks.png)

**Case** is what it's worth. The measure that matters comes first. Then a year's benefit and cost for one team, and the rollout month by month.

![The case: today 61%, target 85%, the yearly estimate, and the rollout](images/case.png)

**How it is worked out** opens the numbers. Select any number to change it.

![The value map: each measure with today, target, volume, value and yearly benefit. A coloured dot shows where each number comes from](images/case-map.png)

- **The dot** says where a number comes from: the evidence, research, an assumption, or you. Replace the assumptions first.
- **KPI only** means that a measure matters but no money is claimed for it. Time saved is never counted as money on its own.
- **Find the cash** looks for the money behind a measure, with web research, and says where it found it.
- **Test the value per unit** shows what happens when an estimate is wrong.
- The benefit is after a deduction for risk, and the cost is the high estimate.

You can also say in your own words what to change: *"the team is six people"*, *"cancellations are 12% today"*.

## 5. Build

**Skills** lists the planned skills, usually one or two. Open one to see when people ask for it, what it does step by step, what goes in and what comes out.

![A planned skill: where it runs, when people ask for it, and what it does](images/skill-plan.png)

**Where it runs** says which of these fits, and why:

| | When |
| --- | --- |
| **Cowork** | A person asks for it when they need it, and checks the result |
| **Autopilot** | It runs by itself, on a schedule or when something arrives |
| **App** | Many people use it, with screens and shared data |
| **Office app** | It works on the document that is open in Word, Excel or PowerPoint |

**Create this skill** writes the whole package in a few minutes: the instructions, reference material, templates, scripts and test cases.

![A finished skill: its files, its checks, and a line to refine it](images/skill.png)

- **Refine** changes it in your own words: *"use the section numbers of the Paper Standard"*.
- **Edit** changes a file directly.
- **Add logos or templates** puts your own files in it.
- **Describe your own** adds a skill the Studio didn't think of. You can attach the files it works with.
- **Import from Cowork** brings in a skill that you built there.

**Connections** shows what the skills connect to. Microsoft 365 is built in. For any other system you have two choices:

![Connections: Microsoft 365 is built in, and two systems are ready with sample data](images/connections.png)

- **Create a demo connection** makes a stand-in with made-up data that really searches, creates and updates. It lasts 30 days, and you can extend it.
- **Connect the live system** uses its MCP server. The Studio only ever reads from it.

A demo connection also has views that Cowork opens in the chat, for the moments when a person needs more than text.

![A demo system with its five views. This one lets a person pick the orders to work on](images/demo-system.png)

> Anyone who has a demo connection's address can use it. Never put real records in one.

## 6. Demo

**The demo in one minute** is the page to have open in a meeting: why this task, why a skill rather than one prompt, and the finished work. **Example output** shows what comes out.

![Demo: the story in three cards, the measure, the walkthrough, and the movie](images/demo.png)

- **Design the demo** writes it: the story, the prompts, and sample files with one thing in them worth finding.
- **Concept movie** shows the new way in about a minute and a half, with a narration in your language. Choose its **Style**, change it in your own words, or add another language.
- **Present the walkthrough** goes through the demo full screen, one scene at a time. Press **S** for what to say.

![The walkthrough: one scene at a time, with the sample files. Reveal shows what is hidden in them](images/walkthrough.png)

**Before you show it, run it once yourself.** Take the plugin and the sample files from Downloads, and do the demo in Cowork. The movie is an illustration, not a recording.

## 7. Downloads

Everything you take away, grouped by where it goes.

![Downloads: whether the demo is ready for a meeting, then the files for you, for your demo tenant and for the customer](images/downloads.png)

| Group | What's in it |
| --- | --- |
| **For you** | The deck with everything in it, including notes for the presenter. **Share this workshop** makes one file that a colleague can import |
| **For your demo tenant** | The Cowork plugin with the skills you choose, and the sample files |
| **For the customer** | The movie, and a deck to read beforehand. It leaves out notes, prices, email addresses and telephone numbers |
| **For the customer's tenant** | The plugin to test there, and Launchpad for Cowork, which helps people start using Cowork with their own work |

**To use a plugin:** in Cowork, open **Plugins** (or **Customize**, **Plugins**), upload the ZIP file as it is, and share it with **Only you**. Remove an older version first.

**Meeting readiness** says whether the skills pass their checks. Press **Record rehearsal** when you have run the demo.

## Do it from Copilot Cowork

With the Studio's own plugin, you can do all this from a conversation. The home page offers it when your Studio is connected to Cowork: choose **Download plugin**, then **How to install**.

Then say **"Reimagination Studio"**, and a card shows where you left off.

![The start card in Cowork: pick up where you left off, or choose what you need](images/cowork-start.png)

| Say | What you get |
| --- | --- |
| "Give me a demo for Contoso" | A complete demo with made-up data: a plugin, a deck with a movie, and sample files. No questions |
| "I'm meeting the finance team at Contoso and need a demo" | A demo for that team's work. It checks with you twice on the way |
| "What should I show Contoso?" | Ideas from the scenario library. Nothing is built |
| "Here is all the evidence for Contoso", with your files or meetings | The evidence in the Studio, and an analysis |
| "Prepare the first workshop for Contoso" | An agenda, and the questions that matter most |
| "What should I ask next?", with your notes | The next questions, while you are in the room |
| "Plan the pilot for Contoso" | A plan with dates, people and what it should prove |

It's the same work as in the browser. Start in one and go on in the other.

![The scenario library in Cowork: skills by industry, each with a movie](images/cowork-scenarios.png)

## Work with other people

- **Your work is yours.** Colleagues don't see it. The people who run the Studio can open it.
- **To hand a workshop over,** use **Share this workshop** on Downloads. The other person chooses **Import** on the home page. It's a copy, and it contains all the evidence.
- **To give something to a customer,** use only what is under **For the customer**, and read it first.

## Good habits

1. **Show, then ask.** Take the demo to the people who do the work, and ask what's wrong with it.
2. **Replace assumptions.** Look for the yellow dots in the case. One real figure is worth more than ten good guesses.
3. **Say what's made up.** The systems, the sample files and the movie are illustrations.
4. **Keep a person in charge** wherever money, customers or safety are involved. The Studio plans for it. Check that it did.
5. **Measure in the pilot.** The target is a target until then.

## If something doesn't work

| What you see | What to do |
| --- | --- |
| "Connect GitHub Copilot to continue" | Open **Settings** and choose **Connect**. What you started carries on by itself |
| "GitHub Copilot is not available to the connected GitHub account" | The account has no Copilot plan, or its organisation has switched the models off. In **Settings**, use another account |
| A file is marked as not readable | It's encrypted, protected by a password, scanned, or in an old format. Save an unprotected copy as `.docx`, `.pptx`, `.xlsx` or PDF with text |
| The new way doesn't fit | Correct **Today** first and confirm it. Then make the new way again |
| "You already have three runs in progress" | Three at a time is the most. Wait for one to finish |
| The demo says that it's out of date | You changed something it was made from. **Design again** brings it up to date |
| The movie has no voice | Choose **Add the voice**. If that fails, the person who runs the Studio can say whether Speech is on |
| A skill doesn't start in Cowork | Use one of the sentences under **When people ask**. Check that the plugin is switched on, and that no older copy is |

## Words you will meet

| Word | What it means |
| --- | --- |
| **Workshop** | One piece of work in the Studio, from the goal to the files. You don't need to hold a meeting for it |
| **Skill** | Written instructions, with their files, that teach Copilot to do one job your way |
| **Plugin** | A package of skills and connections that people add to Copilot |
| **MCP server** | How a system offers what it can do to an AI. Each thing it can do is a *tool* |
| **Work IQ** | What Copilot knows of your mail, meetings, chats and files, within your permissions |
| **Demo connection** | A stand-in for a system, with made-up data |
| **Autopilot** | Copilot working by itself, on a schedule or when something happens |
| **Copilot Credits** | What usage of agents is measured in. The case turns them into money |

---

This guide is part of [Reimagination Studio](https://github.com/scadam/reimagination-studio), an open-source sample. It isn't a Microsoft product. To run a Studio of your own, see [how to set it up](https://github.com/scadam/reimagination-studio/blob/main/SETUP.md).
