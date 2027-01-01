# The Cowork scenarios app, and the industry scenarios

Two things share this folder.

## The scenarios app

`app/` holds the app that opens in Copilot Cowork when someone looks for something to show. It shows the [Copilot Cowork scenario library](https://github.com/scadam/cowork-scenario-library), read live from GitHub: see [config/scenario-library](../scenario-library/README.md). People search the skills, watch a movie, copy a prompt, download the files, or choose **Build this for my organisation**.

| File | What it is |
| --- | --- |
| `app/app.js`, `app/app.css` | The app. It's one page without a build step. [lib/scenarios/app.ts](../../apps/studio/src/lib/scenarios/app.ts) puts it together with its icons |
| `app/icons.json` | The icons it draws, from [Lucide](https://lucide.dev) |
| `app/film-engine.js`, `app/film.css` | The engine that draws a workshop's movie. It places every element for a given moment, so the same moment always gives the same picture |
| `media/fonts` | The six fonts of the movies: see [their license](media/fonts/OFL.txt) |

It loads only from the Studio, through links that are signed for 12 hours, because an app in Cowork has no sign-in of its own. In the chat it fits its frame without a scroll bar. **Show more** opens it in full screen.

## The industry scenarios

59 pieces of work that suit Cowork, in 13 industries, each with its people, its steps today and with Cowork, and what it should improve. The Studio uses them for the questions of a workshop, for ideas, and as examples when it writes a skill.

| File | What it is |
| --- | --- |
| `catalog.json` | The scenarios, the industries, the functions and their skills |
| `films.json` | The words and timing of a movie for each. The Studio's tests draw them |
| `packaged.json`, `library/` | A finished skill for each scenario, with sample files and an example of its output. They are early versions of skills in the public library |

They were written from experience with real work. They name no organisation, and they hold no figures about anyone. Where the Studio shows a benefit, it comes from the workshop's own evidence. The file names, counts and amounts in the movies are made up.
