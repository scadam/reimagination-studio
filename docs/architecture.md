# Architecture

How Reimagination Studio is built, for people who run it or change it. For what protects it, see [security and privacy](security.md).

- [The parts](#the-parts)
- [What happens to a piece of work](#what-happens-to-a-piece-of-work)
- [How a request gets in](#how-a-request-gets-in)
- [Runs](#runs)
- [What is stored](#what-is-stored)
- [Demo systems](#demo-systems)
- [Movies](#movies)
- [In Azure](#in-azure)
- [Where things are in the code](#where-things-are-in-the-code)
- [Change it](#change-it)
- [Every route](#every-route)

## The parts

It's one application: a Next.js service that has the pages, the API, the connector for Copilot Cowork, and the demo systems that stand in for real ones.

```mermaid
flowchart TB
  accTitle: The parts of the Studio, and what they talk to
  person(["Person, in the browser"])
  cowork(["Copilot Cowork, as the person"])
  tester(["Cowork, trying a plugin<br/>with stand-in systems"])

  subgraph azure["Your Azure subscription"]
    entra["Sign-in<br/>Microsoft Entra ID"]
    subgraph app["Container App, one instance"]
      studio["The Studio<br/>pages, API, connector"]
      runtime["GitHub Copilot runtime<br/>one session per run"]
      tools["Chromium, ffmpeg, Python<br/>movies and files"]
    end
    blob[("Blob storage<br/>private endpoint")]
    speech["Azure AI Speech"]
  end

  models["GitHub Copilot models"]
  library["Scenario library<br/>public, on GitHub"]
  systems["MCP servers<br/>that people connect"]

  person --> entra --> studio
  cowork -->|"/api/mcp, with a token"| studio
  tester -->|"/mcp/secret address"| studio
  studio --> blob
  studio --> speech
  studio --> runtime -->|"the person's own GitHub Copilot"| models
  studio --> tools
  studio --> library
  studio --> systems
```

There is no database, no queue and no cache. Everything the Studio knows is files in one storage container, or in a folder when it runs on your machine.

## What happens to a piece of work

```mermaid
flowchart TD
  accTitle: From the goal and the evidence to skills, a demo and downloads
  goal["Goal<br/>the outcome and its measures"] --> analysis
  evidence["Evidence<br/>files, notes, answers"] --> analysis["Analysis<br/>one run reads all of it"]
  research["Web research<br/>only when asked for"] -.-> analysis
  analysis --> today["Today<br/>map and diagnosis"]
  today -->|"a person confirms it"| design["The new way<br/>map, people and checks, case"]
  design --> skills["Skills<br/>written, checked, reviewed"]
  design --> systems["Demo systems<br/>data, tools, views"]
  systems -->|"exact names of tools"| skills
  skills --> plugin["The plugin<br/>checked, for Cowork"]
  systems --> plugin
  plugin -.->|"only when asked for"| demo["Demo<br/>story, sample files, movie, deck"]
```

- **A model never does the arithmetic.** It proposes figures, each with where it comes from. [lib/case](../apps/studio/src/lib/case) does the sums, always the same way.
- **Everything a model gives back goes through a tool with a schema.** The Studio checks it before it keeps it.
- **A skill is checked by code first** ([lib/forge/check.ts](../apps/studio/src/lib/forge/check.ts)): Cowork's limits, names of tools that exist, scripts that parse. Then a second model reviews it.
- **The demo is designed once.** The deck, the sample files, the movie and the walkthrough all come from that one design, so they agree.

## How a request gets in

1. **The sign-in sidecar** of Container Apps signs the person in with Entra ID and adds a header that says who they are. It removes any such header that came from outside.
2. **[middleware.ts](../apps/studio/src/middleware.ts)** sends people without that header to sign in, answers `401` to API calls, and refuses writes that come from another site.
3. **[requireUser()](../apps/studio/src/lib/identity/session.ts)** runs in every API route. It applies [config/access.yaml](../config/access.yaml) and its settings: the tenant, guests, the email domain. If anything is missing, the answer is no.

The connector, `/api/mcp`, doesn't use that header. It checks the caller's access token itself ([auth.ts](../apps/studio/src/lib/studio-mcp/auth.ts)) and then applies the same rules.

## Runs

A run is one piece of work for a model: an analysis, a skill, a demo. It lives in the memory of the app and reports how far it is ([jobs.ts](../apps/studio/src/lib/jobs.ts)).

- One person can have 3 at a time, everyone together 8 (`STUDIO_MAX_JOBS`).
- Each has a session of its own in the GitHub Copilot runtime ([run.ts](../apps/studio/src/lib/copilot/run.ts)), with the person's token, only the tools it needs, and a folder in memory instead of a disk.
- If a run fails or the app stops, the work so far is as it was before. The run has to be started again.

**That's why there is exactly one instance.** A second one wouldn't know of the runs of the first, and scaling down would end them. When a new version starts, the old one gets up to 10 minutes to finish what is running ([shutdown.ts](../apps/studio/src/lib/shutdown.ts)).

## What is stored

In the container `studio`, under `v2/`. `<p>` is a hash of the person's tenant and object ID.

| Path | What |
| --- | --- |
| `u/<p>/tree.json` | The person's organisations, teams and list of workshops |
| `u/<p>/w/<w>/workshop.json` | A workshop: goal, notes, analysis, case, maps, design |
| `u/<p>/w/<w>/evidence/` | The files, and the text and pictures read from them |
| `u/<p>/w/<w>/skills/` | Every version of every skill |
| `u/<p>/w/<w>/film/`, `artifacts/`, `voice/` | Movies, decks and other files, spoken lines |
| `u/<p>/settings.json`, `github.json` | Choices, and the encrypted GitHub token |
| `demo/<token>.json` | A demo system |
| `library/`, `u/library/` | The Studio's own library of demos to reuse |
| `grounding/` | What was learned about kinds of processes, from public sources |
| `analytics/`, `people/` | Usage records, and who has used the Studio |

Writes check that nobody changed the file in the meantime, and try again if someone did ([store](../apps/studio/src/lib/store)).

## Demo systems

A demo system is an MCP server at `/mcp/<secret>`. It's one JSON file: tables of made-up records, tools described as data, and views.

- **No code runs for a tool.** [executor.ts](../apps/studio/src/lib/mcp/executor.ts) searches, reads, creates and updates the records from the tool's description.
- **Views** are pages that a model wrote for Cowork's chat. Before one is kept, a browser on the server tries it: it must fit, work in light and dark, write only after a confirmation, and ask nothing of the network ([view-proof.ts](../apps/studio/src/lib/mcp/view-proof.ts)).
- **Forms** use MCP's own way to ask a person something.

A system that someone connects instead stays where it is. The Studio lists its tools and calls only those that read.

## Movies

A movie is a script, not a video. [film-engine.js](../config/scenarios/app/film-engine.js) places every element for any given moment. In the Studio it plays as a page, in step with its sound. For the deck, the server draws it frame by frame in Chromium, and ffmpeg makes an MP4 of it ([lib/film](../apps/studio/src/lib/film)).

[audio.py](../config/film/audio.py) mixes the sound: music, effects, and the narration by Azure AI Speech, with the music lower while someone speaks. [compose.py](../config/film/compose.py) makes the music and the effects. To use other music, replace the files in [config/film/sound](../config/film/sound), under the same names.

## In Azure

[infra/main.bicep](../infra/main.bicep) creates everything:

| Resource | Why |
| --- | --- |
| Container App, in an environment inside a virtual network | The Studio. Always one instance: 4 vCPUs and 8 GiB, or half of that |
| Storage account, with a private endpoint | All data. No keys and no public access |
| Container registry | The image, built from your copy of the code |
| Azure AI Speech | Narration, and text from recordings. No keys |
| Log Analytics | The log, for 30 days, with a daily limit |
| Managed identity | What the app signs in with to storage, the registry and Speech |

[setup.ps1](../scripts/setup.ps1) runs it twice: first without the app, to learn its address, and then with it. [deploy.ps1](../scripts/deploy.ps1) replaces only the image. Neither needs anything but the Azure CLI.

## Where things are in the code

| Folder | What |
| --- | --- |
| [apps/studio/src/app](../apps/studio/src/app) | Pages and API routes |
| [apps/studio/src/components](../apps/studio/src/components) | What is on the pages |
| [apps/studio/src/lib](../apps/studio/src/lib) | Everything else. The main ones: `analysis`, `case`, `diagram`, `forge` (skills), `mcp` (demo systems), `demo`, `film`, `deck`, `studio-mcp` (the connector), `scenario-library`, `identity`, `store` |
| [apps/studio/src/lib/i18n](../apps/studio/src/lib/i18n) | All words on the pages, in every language. English (UK) comes first, and a test makes sure that the others have the same keys |
| [config/authoring](../config/authoring) | What the models are told about writing skills. Changing these files changes the skills |
| [config/film](../config/film), [config/scenarios](../config/scenarios), [config/scenario-library](../config/scenario-library) | Movies, and the scenarios |
| [plugins](../plugins) | The plugin for Copilot Cowork |
| [docs/reference/mcp-endpoint](reference/mcp-endpoint) | The connector's contract, and scenarios that test it |
| [fixtures/adventure-works](../fixtures/adventure-works) | The sample |

## Change it

```powershell
npm ci
npm run dev        # with STUDIO_LOCAL=1, see the README
npm run verify     # types, contract, route list, tests, build
```

The tests need no network, no Azure and no models. A few need Python, ffmpeg or Chromium, and are skipped without them.

| Command | What it does |
| --- | --- |
| `npm test` | The tests |
| `npm run check:mcp` | Checks the connector's tools against Cowork's rules and against the first contract |
| `npm run docs:routes` | Writes the list below |
| `npm run plugin:build -- --check` | Checks the plugin |
| `npm run library:refresh` | Updates the copy of the scenario library that is used when GitHub can't be reached |
| `npm run guide:shots` | Takes the pictures of the user guide |
| `npm run sample:refresh`, `npm run sample:export` | Makes the sample again with today's models |

**To add an MCP tool to the connector,** see [its contract](reference/mcp-endpoint/README.md). **To use your own words** on the pages and in the tools, see [settings](configuration.md#your-own-words).

**`lib/position` is a place to extend.** It can put what your own systems know about an account into an account plan. It's switched off here: see `ACCOUNT_POSITION` in [position/index.ts](../apps/studio/src/lib/position/index.ts).

## Every route

Made from the code by `npm run docs:routes`.

<!-- route-inventory:start -->
<details markdown="1">
<summary>Every route handler (80), from the code: <code>npm run docs:routes</code> writes this list again</summary>

| Method | Path | Who may call it | What it does |
|---|---|---|---|
| GET | `/.well-known/oauth-protected-resource/<path…>` | Anyone | OAuth protected resource metadata (RFC 9728) for the Studio's MCP endpoint: which authorisation server issues its tokens and which scope to ask for. The endpoint's 401 answers point clients here. The optional path serves both the root and the endpoint's own form. |
| POST | `/api/admin/customers` | Service owners | What the owners say about organisations. `decide` marks an organisation real or made up (null takes the decision back); `check` asks a model about the organisations nobody has decided on, a batch at a time, with the owner's own GitHub Copilot. |
| GET | `/api/admin/endpoints` | Service owners | The Studio connector, with the tools and examples for the MCP tester. |
| POST | `/api/admin/endpoints` | Service owners | Test the Studio connector with a JSON-RPC message, batch or raw text, or check its public address. |
| GET | `/api/admin/grounding/<id>` | Service owners | One primer in full. |
| POST | `/api/admin/grounding/<id>` | Service owners | A service owner approves a primer (it then serves every workshop of the same kind of process) or withdraws the approval. |
| DELETE | `/api/admin/grounding/<id>` | Service owners | Removes a primer from the library; the workshops that used it keep their own copy. |
| GET | `/api/admin/grounding` | Service owners | The grounding library, for the service owners: every process primer the analyses wrote or reused, approved ones first. |
| GET | `/api/admin/library/candidates` | Service owners | What to promote next. Every Cowork skill forged in any workspace, grouped with the skills alike and weighed for the scenario library out of 100 (real evidence 40, built and used with the team 25, original 20, asked for again 10, ready 5), best first, each with who forged it, how real it looks, the reasons and the closest library skill; the sample's skills once, marked as the sample (lib/scenario-library/harvest.ts). |
| GET | `/api/admin/library/promotions/<id>/<file>` | Service owners | One file of a promotion, for the service owners: the movie and the "What Cowork did" page to open, the poster to show, and the zips and the README to download; "package" is everything in one zip with the catalogue entry. |
| GET | `/api/admin/library/promotions/<id>` | Service owners | One promotion in full, for the service owners. |
| POST | `/api/admin/library/promotions/<id>` | Library promoters (service owners in library_promoters) | Publish the promotion into the Studio's one open pull request on the library's repository, or a new one when none is open (refused unless gate 1 passed, gate 2 found it safe and running on its sample files, the movie exists and the token is set), make its movie again, or improve it and have it reviewed again (at most three times). Each runs as a job the page follows. |
| DELETE | `/api/admin/library/promotions/<id>` | Library promoters (service owners in library_promoters) | Discards a promotion and its files, for the library's promoters; one still running is kept until it ends. |
| GET | `/api/admin/library` | Service owners | The live scenario library, whether publishing is set up (never the token), every promotion, newest first, and whether this service owner is one of the library's promoters (who may change it), with the promoters' names. |
| POST | `/api/admin/library` | Service owners | Read the library and the promotions' open pull requests again now (refresh), or, for the library's promoters only, start a promotion (promote) of a workshop's Cowork skill, alone or as the lead of a group of skills alike with up to seven others (`members`, best first), written as one generic skill. |
| GET | `/api/admin/people` | Service owners | Everyone with a workspace in the Studio, for the service owners' workspace switch on the home screen: name, email, when they were last seen, and how many workshops they hold for real organisations. |
| GET | `/api/admin/usage` | Service owners | What the service owners see (platform_admins in config/access.yaml): usage, and the real work behind it. |
| PUT | `/api/admin/workspace` | Service owners | A service owner opens a colleague's workspace (or goes back to their own, with their own partition or none). Every page then works in that workspace until they go back; each switch is recorded in the usage log, against the owner and the workspace. |
| DELETE | `/api/admin/workspace` | Service owners | Back to the service owner's own workspace. |
| GET | `/api/artifacts/<id>` | Signed link | A file the Cowork connector produced, fetched with a signed link (artifact, owner's partition, expiry, signature). The link is the only authority and works for fifteen minutes; no sign-in is needed, because the client that follows it holds no session. |
| GET | `/api/auth/github/callback` | Signed-in person | GitHub returns here after consent. The signed-in session (not the query string) decides whose token it is. |
| GET | `/api/autopilot` | Signed-in person | Whether Autopilot is on in this Studio (STUDIO_AUTOPILOT=on) and the signed-in person's paired Autopilot, for Settings. Any signed-in, admitted person (api()), for their own pairing, also while a service owner works in a colleague's workspace. |
| POST | `/api/autopilot` | Signed-in person | Starts pairing the signed-in person's Autopilot: a one-time code for ten minutes, which the Autopilot redeems with its own token. Refused when Autopilot is off, or while an Autopilot is paired. |
| DELETE | `/api/autopilot` | Signed-in person | Unpairs the signed-in person's Autopilot and drops any unused code; its next call is refused. |
| GET | `/api/discover` | Signed-in person | Browse the same published Cowork catalogue as the connector. No workspace content or search terms go to the library. |
| GET | `/api/film/fonts/<file>` | Signed-in person | The six faces the concept movie is set in, for the Demo tab's player: the full fonts where the Studio has them. |
| POST | `/api/github` | Signed-in person | Start connecting GitHub Copilot; `returnTo` (the home page or a workshop) is where the browser comes back to. |
| DELETE | `/api/github` | Signed-in person | Disconnects GitHub Copilot by overwriting the sealed token, so model runs ask to connect again. Any signed-in, admitted person (api()); the connection is always their own, also when a service owner works in a colleague's workspace. |
| GET | `/api/health` | Anyone | The liveness and readiness probe, answering status and version only. Anyone may call it; it reads nothing. |
| POST | `/api/import` | Signed-in person | Import a workshop pack, sent in parts of at most 16 MB (`?upload=<id>&part=<n>&parts=<count>`, raw bytes). The last part checks the whole pack, makes the workshop in the caller's own space and starts the import as a run. |
| GET | `/api/jobs/<id>` | Signed-in person | A background run's state, and its result once done; the page polls it. Any signed-in, admitted person (api()), for the runs of the workspace they work in only: any other run is not found. |
| GET | `/api/journey` | Signed-in person | Where one organisation's work is, for the home page: each team, process or function with the moment its furthest workshop is at, the next step to say in Cowork and its latest monthly review; each workshop's moment; and the account plan Cowork keeps for the organisation, which is not a piece of work (it comes on its own, with the date of its figures). From what the Studio holds; no model runs. The sample organisation has none. |
| GET | `/api/launchpad` | Signed-in person | Launchpad for Cowork from a workshop's Downloads tab, to give the people who will use Cowork: the same released zip that /launchpad/plugin offers to anyone (lib/launchpad/plugin.ts), here only to admitted people, and each download is counted. |
| POST | `/api/mcp` | Entra token (Cowork connector) | The Studio's own MCP endpoint (Streamable HTTP), for Copilot Cowork and other MCP clients. The caller is a person signed in with Microsoft Entra, proved by a bearer access token for the Studio app, not by a session cookie: the middleware lets this path through and lib/studio-mcp/auth.ts decides. |
| GET | `/api/mcp` | Anyone (answers 405) | 405 (Allow: POST), as the endpoint is stateless and opens no event stream. Anyone may call it; it reads nothing. |
| DELETE | `/api/mcp` | Anyone (answers 405) | 405 (Allow: POST), as there is no session to end. Anyone may call it; it reads nothing. |
| GET | `/api/me` | Signed-in person | The signed-in person, their GitHub Copilot connection and settings, and, when a service owner works in a colleague's workspace, whose workspace it is; and the help links this Studio offers: the guide (STUDIO_GUIDE_URL, else this project's) and feedback (STUDIO_FEEDBACK_URL). |
| GET | `/api/models` | Signed-in person | The models the person's GitHub Copilot offers (reasoning efforts, prompt window, vision) and the default author and reviewer, for Settings. Any signed-in, admitted person (api()), through their own GitHub connection: a 428 until it is connected. |
| GET | `/api/plugin/info` | Signed-in person | Which version of the Cowork plugin the studio offers, and of Launchpad for Cowork, so the pages can say so (nothing when this build has none). |
| GET | `/api/plugin` | Signed-in person | The Reimagination Studio plugin for Cowork, to download and install by hand (see lib/plugin-offer.ts). Only admitted people can fetch it, like everything else the studio serves; the download is counted so the owners can see how many people took it. |
| POST | `/api/sample` | Signed-in person | Reset the Adventure Works sample to its original state. |
| GET | `/api/scenarios/library/<skill>/<file>` | Signed link | The library file a signed link names (the skill's poster, movie, zip, sample files, example output, "What Cowork did" page or README), to any origin. No sign-in: the link's HMAC signature and expiry are the only authority (see serve); a link that fails them is 403, and a file the library does not hold is 404. |
| HEAD | `/api/scenarios/library/<skill>/<file>` | Signed link | The answer GET gives without its body, behind the same signed-link check. No sign-in. |
| OPTIONS | `/api/scenarios/library/<skill>/<file>` | Signed link | The CORS preflight: any origin may GET or HEAD. No sign-in; it reads nothing. |
| GET | `/api/scenarios/media/<kind>/<name>` | Signed link | The medium a signed link names, to any origin, with byte ranges. No sign-in: the link's HMAC signature and expiry are the only authority (see serve). |
| HEAD | `/api/scenarios/media/<kind>/<name>` | Signed link | The answer GET gives without its body, behind the same signed-link check. No sign-in. |
| OPTIONS | `/api/scenarios/media/<kind>/<name>` | Signed link | The CORS preflight: any origin may GET or HEAD with a Range header. No sign-in; it reads nothing. |
| PUT | `/api/settings` | Signed-in person | Saves the person's models (analysis, author, reviewer), reasoning effort and language, and sets the language cookie. Model names are pattern-checked (an invalid one clears that choice); effort and language must come from fixed lists. Any signed-in, admitted person (api()), for their own settings: a service owner's stay their own in a colleague's workspace. |
| POST | `/api/track` | Signed-in person | Records one browser-only export (ALLOWED) in the usage log; nothing else. |
| GET | `/api/tree` | Signed-in person | The workspace's organisations, processes and workshops, first bringing its stored names up to date and adding the current sample organisation when the workspace lacks it. |
| POST | `/api/tree` | Signed-in person | One change to the tree (see Action): create, rename, edit, delete, duplicate, reorder or move, or reset the sample. Deleting an organisation or a process deletes every workshop under it, with its data. |
| POST | `/api/workshops/<id>/case` | Signed-in person | Undo on the Case tab, bringing back the case as it was before its last change (up to ten are kept). |
| GET | `/api/workshops/<id>/deck` | Signed-in person | A deck drawn on the Studio: the one deck (executive: the story, the movie, the demo, both workshops' agendas and questions, the pilot), the pre-read, or a workshop-pack deck (its data, from the scenario library, the question bank and the pilot, lives here): ?style=executive\|customer_pre_read\|discovery\|build\|pilot\|readout\|account_plan\|account_briefing&variant=internal\|customer. The pre-read is always a copy to share; the account plan and the account briefing (from the workshop's account position) always internal. An internal one deck, discovery or build deck carries the concept movie when the Studio has drawn it for the current design. A deck to share is checked for the account's identifiers, as the Cowork connector checks it. |
| GET | `/api/workshops/<id>/demo/documents` | Signed-in person | The demonstration documents of the workshop's demo design, written on the Studio: all of them as a zip, or one with ?file=<its name>. They are synthetic, made for the demo's prompts, and say so inside. |
| DELETE | `/api/workshops/<id>/demo/language` | Signed-in person | Takes away the movie's version in that language, with its media. |
| GET | `/api/workshops/<id>/demo/media/<part>` | Signed-in person | The movie's sound, poster or MP4, with byte ranges; ?download=1 saves the MP4 and is logged; ?lang=<locale> gives those of the movie's version in that language. |
| HEAD | `/api/workshops/<id>/demo/media/<part>` | Signed-in person | The headers GET gives, without the body. |
| GET | `/api/workshops/<id>/demo/player` | Signed-in person | The workshop's concept movie as one HTML document, for the Demo tab to show in a frame (srcdoc): the movie engine, the design's spec and narration, and the player. Its sound, poster and fonts are read from the Studio's own routes, with the page's sign-in. With ?lang=<locale>, the movie's version in that language. The movie uses the organisation's brand only when approved (lib/film/brand.ts), as it is now: a poster drawn in another brand (or before the brand was known) is left out until the movie is drawn again. |
| POST | `/api/workshops/<id>/demo/undo` | Signed-in person | Brings back the movie as it was before the last change asked of it, with the media made for it then. |
| POST | `/api/workshops/<id>/evidence/media` | Signed-in person | The first part of a recording (raw bytes, at most 16 MB), answered with its upload ID; then ?upload=<id>&part=<n> for each part after it, in order. The last part starts a run ('media') that adds the recording's transcript to the evidence, in the person's language first (lib/evidence.ts receiveMedia; limits in MEDIA_LIMITS). Each part is small enough for the middleware's body buffer and for the front door's time limit on a request. Any signed-in, admitted person (api()), in the workspace they work in, one recording at a time. |
| POST | `/api/workshops/<id>/evidence` | Signed-in person | Adds the files of a form (field `files`) to the evidence, reading their text and pictures; at most 25 MB a file and 150 MB a workshop. |
| DELETE | `/api/workshops/<id>/evidence` | Signed-in person | Removes one file and everything read from it, and takes it off the skills described with it. |
| GET | `/api/workshops/<id>/export` | Signed-in person | A zip to download: plugin (the Cowork plugin of the chosen `skills`, named `name`, its version raised each time), studio (for Copilot Studio), apps (the Word, Excel and PowerPoint skills), cmr-app (the app package of the planned app `plan`, to build and publish on Copilot Managed Runtime) or factory (the whole workshop pack, evidence included). |
| GET | `/api/workshops/<id>/files/<fileId>` | Signed-in person | A file Cowork made for this workshop (a deck, a plugin, a server package), for its owner, whenever they want it: the links the connector hands out work for fifteen minutes. Only the owner's own files, and only from the workshop they belong to. |
| GET | `/api/workshops/<id>` | Signed-in person | The workshop (see present), its background runs, its files and whether narration is available. |
| PATCH | `/api/workshops/<id>` | Signed-in person | Direct edits from the UI: notes, answers to open questions, diagrams (positions, labels, connections), case drivers, removing a skill the person described, the goal of the session (brief, with signOff: true to confirm it), and confirmation of today's process or a rehearsal. |
| POST | `/api/workshops/<id>/run` | Signed-in person | Start long model work in the background; the page polls /api/jobs/<id>. |
| GET | `/api/workshops/<id>/servers/<sid>` | Signed-in person | One MCP server, for the Tools tab. A connected server: its tools, apps and connector entry, or with ?app= one of its apps, read live and only from a server that needs no sign-in. A demo server: its tools, data, recent calls, brand and views, or with ?view= one view as sandboxed HTML, or with ?collection=&format=csv a collection as CSV. |
| POST | `/api/workshops/<id>/servers` | Signed-in person | One action on the workshop's MCP servers (see Action): connect one (https only, private addresses refused, a header for listing its tools used once and never kept), set how Cowork signs in, refresh or remove it; for a demo server, reset its data, extend it, set its logo (a PNG, JPEG, WebP or SVG data URL of at most 300,000 characters) or try a tool. A connected server's tool is tried here only when it needs no sign-in. |
| GET | `/api/workshops/<id>/skills/<sid>` | Signed-in person | The skill package. Binary assets come back as placeholders (path, size, type) so the package opens quickly; `?file=<path>` returns one file's bytes for a preview or download. |
| POST | `/api/workshops/<id>/skills/<sid>` | Signed-in person | Changes the skill's files, saved as a new version. A form adds assets (images, Office or PDF templates, fonts or text, never .css or .js, at most 5 MB each); JSON saves a file (its text at most 4 × 1024 × 1024 characters), deletes one (never SKILL.md) or restores an earlier version. |
| DELETE | `/api/workshops/<id>/skills/<sid>` | Signed-in person | Deletes the skill with every version of its files. |
| POST | `/api/workshops/<id>/skills/import` | Signed-in person | Skills or a plugin built with the team in Cowork (Import from Cowork): each becomes its skill's current version. |
| PATCH | `/api/workshops/<id>/skills/plan` | Signed-in person | PATCH /api/workshops/<id>/skills/plan { id, routing }: where a planned skill runs, as the user chose it: cowork (a Cowork skill), autopilot, cmr (an app on Copilot Managed Runtime) or app (an Office app skill). |
| POST | `/api/workshops/<id>/skills/plan` | Signed-in person | POST /api/workshops/<id>/skills/plan { from, alternative }: plans another part of the work the analysis offered for a skill (the alternative at that position in its list) as a new skill of the person's, below it. |
| GET | `/connect/github` | Signed-in person | A link that starts connecting GitHub Copilot, for the Cowork connector to hand to a person whose model tools need it. The page is behind the sign-in like every page; GitHub shows its account picker. The person comes back to the home page or, when the link came from Cowork (`from=cowork`, as the setup card's does), to a page in their language (`lang`) that sends them back to Cowork. |
| GET | `/launchpad/plugin` | Anyone (public download) | The standalone Launchpad for Cowork plugin, available without a Studio account or connector. |
| POST | `/mcp/<token>` | Anyone with the demo server's address (its token) | The public demo MCP endpoint (Streamable HTTP). The unguessable token in the path is the only authority; it reaches one synthetic dataset and nothing else. Replies are JSON, except a tool call that shows a confirmation form. |
| GET | `/mcp/<token>` | Anyone with the demo server's address (its token) | Answered 405, as the demo endpoint opens no standing event stream; a form travels in the reply to a POST. |
| DELETE | `/mcp/<token>` | Anyone with the demo server's address (its token) | A client ending its session: the session id carries all its state, so nothing is ended; any caller gets 200. |

</details>
<!-- route-inventory:end -->
