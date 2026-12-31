<a href="https://scott-adams.ai/reimagination-studio/"><img src="docs/images/banner.png" alt="Reimagination Studio. Reimagine the process, then run it. Transcripts and documents go in, a working plugin comes out" width="100%"></a>

# Reimagination Studio

**Turn how you work today into skills and tools that do the routine part, with people in charge.**

Give it what shows how a job is done today: the transcript of a meeting, a few documents, a spreadsheet, or your own description. Reimagination Studio maps the process and what goes wrong in it. Then it designs the new way: what an agent takes over, which tools it uses, and where people still decide. And then it builds it.

Most process redesigns end as slides. This one ends as **a plugin that works in Microsoft 365 Copilot Cowork**.

**[See it at work](https://scott-adams.ai/reimagination-studio/)** · **[Set it up](SETUP.md)** · **[User guide](docs/guide.md)**

## All of it from Cowork

You don't have to leave Cowork. With the Studio's own plugin and its MCP server, attach your files and say:

> **Turn this transcript into a plugin.**

Cowork asks you to check three things on the way: what better looks like, how it works today, and the new way. Then the plugin is in your output folder.

![The start card in Cowork: pick up where you left off, reimagine a process, add evidence or run a workshop](docs/images/cowork-start.png)

You can do the same in the Studio's own pages, where every step is there to see and to correct. It's the same work: start in one, and go on in the other. [Connect your Studio to Cowork](docs/connector.md).

## How it works

**1. Say what better looks like.** The outcome in a sentence, and up to three measures. Everything after this builds on it.

**2. Give it what you have.** Teams transcripts, recordings, documents, spreadsheets, emails, pictures, notes from the room. The Studio reads all of it, says what it understood, and asks only the questions whose answers would change something.

**3. Check how it works today.** You see the process as a map, with the problems in it and how firmly the evidence shows each one. Correct it with the people who do the work.

![Today: the process as it is, with six problems, each with the steps it concerns and how firmly the evidence shows it](docs/images/today.png)

**4. See the new way.** Each skill is a frame around the work it does, with the tools it uses. People, and what they decide, stand outside the frames.

![With agent: the new way of working, step by step. Each skill frames the work it does, and people keep the decisions](docs/images/new-way.png)

**5. Know what it's worth.** A case you can defend: every number says whether it comes from the evidence, from research, from an assumption or from you.

![The case: the headline outcome, the yearly estimate for one team, and the rollout month by month](docs/images/case.png)

**6. Build it.** The Studio writes the skills, checks them, and has a second model review them. Then it packs them with their tools into one plugin.

![A finished skill: its instructions, rules, templates, scripts and test cases, and a line to refine it](docs/images/skill.png)

**7. Run it.** Upload the plugin in Cowork, try it on finished cases, and compare. Real examples make it better, and a pilot shows whether it's worth it. When you want to win people over first, the Studio also makes a deck and a short movie of the new way.

**Not every job needs an agent.** If a question in Copilot Chat would do, or if a person has to keep the judgement, the Studio says so and stops there.

## What's in the plugin

| | |
| --- | --- |
| **Skills** | A skill teaches Copilot to do one job your way. It's a complete package: the instructions, your rules, templates for the results, scripts that check them, and test cases |
| **Tools** | They connect the skills to your systems, through MCP. Microsoft 365 is built in. Any other system starts as a stand-in with made-up data, so that you can try the plugin today. You connect the real one when you're ready |
| **Views** | Small pages that open in the chat when a person has to choose, compare or confirm something |

Where the work runs depends on the work, and the Studio says which fits and why:

| | When |
| --- | --- |
| **Cowork** | *"Do this for me."* A person asks for it, and checks the result |
| **Autopilot** | *"Keep this moving for me."* Ongoing work, on a schedule or when something arrives |
| **App** | Many people share screens and data |
| **Word, Excel, PowerPoint** | It works on the document that is open |

## Nothing recorded yet?

Start from the **[Copilot Cowork scenario library](https://github.com/scadam/cowork-scenario-library)**. It's part of the Studio: more than 70 ready-made skills for 13 industries, each with a movie. Find work that looks like yours, and make it your own.

The Studio speaks 11 languages: English, French, German, Spanish, Italian, Dutch, Japanese, Korean, Chinese, Hebrew and Arabic. What it writes is in your language too.

## Run your own

You run the Studio in your own Azure subscription, with your organisation's sign-in. The models run on each person's own GitHub Copilot. **[Set it up](SETUP.md)** takes about half an hour, most of it waiting.

| | |
| --- | --- |
| **[Set it up](SETUP.md)** | From the code to your own Studio |
| **[User guide](docs/guide.md)** | What to do on each page, with pictures |
| **[Use it from Copilot Cowork](docs/connector.md)** | The plugin and the MCP server |
| **[Settings](docs/configuration.md)** | Who may sign in, your own words, and everything you can switch |
| **[Security and privacy](docs/security.md)** | What it keeps, where data goes, who can see it, and known limits |
| **[Architecture](docs/architecture.md)** | How it's built, for people who run it or change it |

### Try it on your own machine first

You need [Node.js 22](https://nodejs.org) or later. Nothing goes to Azure.

```powershell
git clone https://github.com/scadam/reimagination-studio.git
cd reimagination-studio
npm ci
$env:STUDIO_LOCAL = '1'      # on macOS and Linux: export STUDIO_LOCAL=1
$env:STUDIO_DEMO = '1'       # made-up answers in place of the models. Leave it out to use your own GitHub Copilot
npm run dev
```

Open http://localhost:3000. The sample, a made-up bicycle shop called Adventure Works, has three finished pieces of work to look around in. To use real models, sign in once with the [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/set-up/install-copilot-cli) and leave `STUDIO_DEMO` out.

## Good to know

- **It's an open-source sample, not a Microsoft product.** It comes without support, and can change at any time.
- **It costs about $135 to $480 a month** in Azure, by region and use. [What makes that up](SETUP.md#what-it-costs). Each person who runs models needs a GitHub Copilot plan.
- **The first version is a first version.** The Studio checks the package, not whether the work is right. Try it on cases you know the answer to before others use it.
- **Use only material you may process with GitHub Copilot.** What people upload goes to its models. [Where data goes](docs/security.md#where-data-goes).
- **The people who run the Studio can open everyone's work.** Tell the people who use it.

## Change it

`npm run verify` runs every check: types, the connector's contract, the tests and a build. [Architecture](docs/architecture.md) says where things are. You can use your own names for things without changing much code: see [your own words](docs/configuration.md#your-own-words).

Found a security problem? Please don't open an issue: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Some parts have licenses of their own: see [third-party notices](THIRD-PARTY-NOTICES.md).

Microsoft, Copilot, Azure, Microsoft 365 and other product names are trademarks of Microsoft or of their owners. The license doesn't give you the right to use their names or logos.
