# Settings

You don't need any of these to start: [setup](../SETUP.md) asks for what it needs. Change one in PowerShell 7 with

```powershell
./scripts/setup.ps1 -Settings @{ STUDIO_VOICE = 'off' }
```

An empty value removes it. They are environment variables of the Container App, so you can also change them in the Azure portal, under **Containers**. Setup keeps what it finds there.

- [Who may sign in](#who-may-sign-in)
- [GitHub Copilot](#github-copilot)
- [Copilot Cowork](#copilot-cowork)
- [Your own words](#your-own-words)
- [What the Studio does](#what-the-studio-does)
- [A scenario library of your own](#a-scenario-library-of-your-own)
- [On your own machine](#on-your-own-machine)
- [Set for you](#set-for-you)

## Who may sign in

| Setting | What it does | How to set it |
| --- | --- | --- |
| `STUDIO_ALLOWED_TENANTS` | The tenants whose people may come in, by ID, with commas between them. Without any, nobody gets in | `setup.ps1 -AllowedTenantIds`. Your tenant, if you don't |
| `STUDIO_ALLOWED_EMAIL_DOMAINS` | Only these email domains. Without any, everyone in those tenants except guests | `setup.ps1 -AllowedEmailDomains` |
| `STUDIO_ADMINS` | Who sees how the Studio is used and can open everyone's work, by sign-in name or email. An email counts only if the person's tenant has verified its domain | `setup.ps1 -Admins`. You, if you don't |
| `STUDIO_CURATORS` | Who may publish a finished demo to the Studio's own library, for colleagues to reuse | `-Settings` |

**Guests** are not admitted. To change that, set `allow_guests: true` in [config/access.yaml](../config/access.yaml) and run `./scripts/deploy.ps1`.

**Several tenants:** name them all, yours included, by their IDs. An administrator of each other tenant then agrees to the app once, at `https://login.microsoftonline.com/<tenant ID>/adminconsent?client_id=<client ID>`. The client ID is in `local/deployment.json`.

```powershell
./scripts/setup.ps1 -AllowedTenantIds 11111111-2222-3333-4444-555555555555, 66666666-7777-8888-9999-000000000000
```

## GitHub Copilot

| Setting | What it does |
| --- | --- |
| `STUDIO_GITHUB_CLIENT_ID`, and its secret | The OAuth app that people connect with. Setup asks for both |
| `STUDIO_GITHUB_MANAGED_USERS` | For organisations with GitHub Enterprise Managed Users: `contoso.com=contoso` suggests `ana_contoso` to `ana@contoso.com`, and warns about any other account. Commas between several |

Each person chooses their models under **Settings** in the Studio. The list is what their own Copilot plan offers.

## Copilot Cowork

| Setting | What it does |
| --- | --- |
| `STUDIO_PLUGIN_REFERENCE_ID` | The registration in the Teams Developer Portal that Cowork signs in with. With it, the Studio offers its plugin. `scripts/connect-cowork.ps1` sets it |
| `STUDIO_ORGANISATION` | Your organisation's name, shown as the plugin's developer. `setup.ps1 -Organisation` |
| `STUDIO_PRIVACY_URL`, `STUDIO_TERMS_URL` | Your own privacy statement and terms, for the plugin's page |
| `STUDIO_PLUGIN_ID` | A GUID of your own for the plugin. Otherwise the Studio makes one from its address |
| `STUDIO_MCP_ENABLED` | `0` switches the connector off |
| `STUDIO_AUTOPILOT` | `on` lets a person pair their Autopilot, an agent with an identity of its own, with their workspace. Off by default. This has not been tried with a real Autopilot |

[config/mcp.yaml](../config/mcp.yaml) has the connector's limits, and `confirm_changes`, which makes Cowork ask before each step that changes something.

## Your own words

The Studio talks about customers, accounts and a CRM. To use the words of your organisation:

- **On the pages:** [apps/studio/src/lib/i18n/overrides.ts](../apps/studio/src/lib/i18n/overrides.ts) replaces any text, in any language. The keys are in [messages/en-GB.ts](../apps/studio/src/lib/i18n/messages/en-GB.ts).
- **In what models are told,** and in decks: [apps/studio/src/lib/terms.ts](../apps/studio/src/lib/terms.ts), for example the name of your CRM.
- **In the connector's tools:** [docs/reference/mcp-endpoint/contract/terms.json](reference/mcp-endpoint/contract/terms.json). Then run `python make_tools.py` in that folder, and `npm run check:mcp`.

Then run `./scripts/deploy.ps1`. These files are small and change rarely, so that updating stays easy.

## What the Studio does

| Setting | What it does | Without it |
| --- | --- | --- |
| `STUDIO_GUIDE_URL` | The guide that **?** links to | This repository's [user guide](index.md) |
| `STUDIO_FEEDBACK_URL` | A page for feedback, which **?** then links to | No link |
| `STUDIO_VOICE` | `off`: movies have music and no narration | On |
| `STUDIO_FILMS` | `0`: no movies | On |
| `STUDIO_VIEW_APPS` | `0`: demo systems use the standard layout for their views, not designed ones | On |
| `STUDIO_LEARN_MCP` | `off`: no searches in Microsoft Learn | On, with web research |
| `STUDIO_PRODUCTION_DAILY_RUNS` | How many complete demos one person may make in a day, up to 50 | 10 |
| `STUDIO_MAX_JOBS` | How many runs may go on at once, for everyone. One person always has at most 3 | 8 |
| `STUDIO_ANALYTICS` | `off`: no usage records, and nothing on the administrators' page | On |
| `STUDIO_SAMPLE_COUPA_URL` | An MCP server that behaves like Coupa, without sign-in, for the sample *Coupa invoice exceptions*. There is one at [scadam/ess-mcp](https://github.com/scadam/ess-mcp) | That sample shows its tools, but can't call them |

## A scenario library of your own

The Studio shows the public [Copilot Cowork scenario library](https://github.com/scadam/cowork-scenario-library). You can fork it and use yours.

| Setting | What it does |
| --- | --- |
| `STUDIO_SCENARIO_LIBRARY_REPO` | The library's repository, as `owner/name`. It has to be public |
| `STUDIO_SCENARIO_LIBRARY_BRANCH` | Its branch, `main` by default |
| `STUDIO_LIBRARY_PROMOTERS` | Which administrators may promote a skill from a workshop into it |
| `STUDIO_SCENARIO_LIBRARY_TOKEN` | A fine-grained GitHub token for that repository only, with **Contents** and **Pull requests** set to read and write. The Studio then proposes a skill as a pull request, for a person to review |

The token is a secret, so don't give it to `-Settings`. Pass it as `scenarioLibraryToken` in [infra/main.bicep](../infra/main.bicep), or add it to the Container App as a secret named `scenario-library-token` with a variable that refers to it. Setup keeps it from then on.

## On your own machine

| Setting | What it does |
| --- | --- |
| `STUDIO_LOCAL` | `1`: no sign-in, files on your disk, and the models of your GitHub Copilot CLI. Never works in Azure |
| `STUDIO_DEMO` | `1`: made-up answers in place of the models. Nothing leaves your machine. Never works in Azure |
| `STUDIO_DATA_DIR` | The folder for the data. `apps/studio/.data` by default |
| `STUDIO_CHROMIUM_PATH`, `STUDIO_FFMPEG_PATH`, `STUDIO_PYTHON`, `STUDIO_FONT_DIR` | What movies need: a Chromium (`npx playwright-core install chromium --only-shell`), ffmpeg, Python with numpy, and the fonts Rubik, Noto Sans and Noto Serif. The image for Azure has them all |
| `STUDIO_SPEECH_ENDPOINT`, `STUDIO_SPEECH_RESOURCE_ID` | An Azure AI Speech resource where you are a **Cognitive Services Speech User**, for narration and recordings |

## Set for you

Don't change these: `STUDIO_DEPLOYMENT`, `STUDIO_PUBLIC_URL` (use `setup.ps1 -PublicUrl`), `STUDIO_STORAGE_ACCOUNT`, `STUDIO_KEY_PREFIX`, `STUDIO_MCP_CLIENT_ID`, `STUDIO_EVIDENCE_CREDENTIAL_KEY` and `AZURE_CLIENT_ID`. A new `STUDIO_EVIDENCE_CREDENTIAL_KEY` disconnects everyone from GitHub.
