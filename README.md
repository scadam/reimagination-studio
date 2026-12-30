# Reimagination Studio

**Turn what a team tells you about its work into a Copilot Cowork demo of a better way, with the case for doing it.**

![With agent: the new way of working, step by step. Each skill frames the work it does, and people keep the decisions](docs/images/new-way.png)

Someone tells you how their team works: in a meeting, in documents, in a spreadsheet. The Studio reads it and draws today's process, and what goes wrong in it. Then it designs the new way with an agent, works out what that is worth, writes the skills, builds stand-ins for the systems with made-up data, and makes a demo with a movie and a deck.

It's for Microsoft's customers and partners who want to get from *"could an agent do this?"* to something people can see, question and pilot. You run it in your own Azure subscription. The models run on each person's own GitHub Copilot.

| Start here | |
| --- | --- |
| **[Set it up](SETUP.md)** | From the code to your own Studio, in about half an hour, most of it waiting |
| **[User guide](docs/index.md)** | What to do on each page, with pictures |
| **[Use it from Copilot Cowork](docs/connector.md)** | The plugin and the connector, so that a request in Cowork is enough |
| **[Settings](docs/configuration.md)** | Who may sign in, your own words, and everything you can switch |
| **[Security and privacy](docs/security.md)** | What it keeps, where data goes, who can see it, and known limits |
| **[Architecture](docs/architecture.md)** | How it's built, for people who run it or change it |

## What you do with it

**1. Agree the goal.** What does success look like, and how will you know? Everything after this builds on it.

**2. Add the evidence.** Documents, spreadsheets, emails, notes, a Teams transcript or a recording. The Studio reads all of it, says what it understood, and asks only the questions whose answers would change something.

**3. Check today.** You see the process as a map, with what goes wrong in it and how sure the Studio is. Correct it with the people who do the work.

![Today: the process as it is, with six problems, each with the steps it concerns and how firmly the evidence shows it](docs/images/today.png)

**4. See the new way, and what it's worth.** Who does what, where people still decide, and a case you can defend: every number says whether it comes from the evidence, from research, from an assumption or from you.

![The case: the headline outcome, the yearly estimate for one team, and the rollout month by month](docs/images/case.png)

**5. Build it.** The skills are complete packages for Cowork, for Autopilot, for an app or for Word, Excel and PowerPoint. Where they need a system, the Studio makes a stand-in with made-up data, or connects to your real one.

![A demo system: a view that Cowork opens in the chat, where a person picks this morning's orders](docs/images/demo-system.png)

**6. Show it.** One page has the story in a minute, the sample files, a movie with narration, and a walkthrough that says what to say.

![The demo in one minute: why this task, why a skill, and the finished work](docs/images/demo.png)

**7. Take it away.** A deck, the plugin, the sample files, the movie, and a copy that is safe to give to a customer.

It speaks 11 languages: English, French, German, Spanish, Italian, Dutch, Japanese, Korean, Chinese, Hebrew and Arabic. What it writes is in your language too.

**[The Copilot Cowork scenario library](https://github.com/scadam/cowork-scenario-library)** is part of it: more than 70 ready-made skills for 13 industries, each with a movie. Start from one of them if you don't have evidence yet.

## Try it on your own machine first

You need [Node.js 22](https://nodejs.org) or later. Nothing goes to Azure.

```powershell
git clone https://github.com/scadam/reimagination-studio.git
cd reimagination-studio
npm ci
$env:STUDIO_LOCAL = '1'      # on macOS and Linux: export STUDIO_LOCAL=1
$env:STUDIO_DEMO = '1'       # made-up answers in place of the models. Leave it out to use your own GitHub Copilot
npm run dev
```

Open http://localhost:3000. The sample customer, Adventure Works, has three finished pieces of work to look around in. To use real models, sign in once with the [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/set-up/install-copilot-cli) and leave `STUDIO_DEMO` out.

## Good to know

- **It's an open-source sample, not a Microsoft product.** It comes without support, and can change at any time.
- **It costs about $135 to $480 a month** in Azure, by region and use. [What makes that up](SETUP.md#what-it-costs). Each person who runs models needs a GitHub Copilot plan.
- **Use only material you may process with GitHub Copilot.** What people upload goes to its models. [Where data goes](docs/security.md#where-data-goes).
- **The people who run the Studio can open everyone's work.** Tell the people who use it.
- **The demos use made-up data.** A demo shows how work could go. It isn't proof that it will.

## Change it

`npm run verify` runs every check: types, the connector's contract, the tests and a build. [Architecture](docs/architecture.md) says where things are. You can use your own names for things without changing much code: see [your own words](docs/configuration.md#your-own-words).

Found a security problem? Please don't open an issue: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Some parts have licenses of their own: see [third-party notices](THIRD-PARTY-NOTICES.md).

Microsoft, Copilot, Azure, Microsoft 365 and other product names are trademarks of Microsoft or of their owners. The license doesn't give you the right to use their names or logos.
