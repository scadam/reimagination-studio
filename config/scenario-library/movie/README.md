# The scenario library's movie player

The parts of the player that every movie in the Copilot Cowork scenario library is drawn with, taken unchanged from the library's
published movies (<https://github.com/scadam/cowork-scenario-library>, `skills/<name>/movie.html`, library version 2). The library is
published under the MIT licence; its licence text is in [LICENSE](LICENSE). The Studio uses these parts to make the movie of a skill it
promotes into the library, so that the movie looks and plays exactly as the library's own do.

| File | What it is |
| --- | --- |
| `player.css` | The style block in the head of every movie: the Cowork screens, the cards, the workspace, the file views, the captions and the title and end cards. |
| `engine.js` | The player's script: it lays the page out, draws the frame for any time from `window.__TL` (play, pause, seek and the controls), and exposes `window.__seek`, `window.__ifr` and `window.__qa` for checks. |
| `shell.html` | The rest of the page, with each part that differs from skill to skill replaced by a `{{slot}}`. |
| `LICENSE` | The library's MIT licence. |

Every movie in the library is these three parts with its own slots filled in. (A movie's other style block belongs to the "What Cowork
did" page it embeds, not to the player.)

## The slots

`apps/studio/src/lib/scenario-library/movie-page.ts` fills them; plain text is escaped there and nowhere else.

| Slot | Filled with |
| --- | --- |
| `{{title}}`, `{{description}}`, `{{aria}}` | The page's title, its description and the player's label, written from the request and the company. |
| `{{style}}`, `{{engine}}` | `player.css` and `engine.js`. |
| `{{defs}}` | Extra SVG symbols a file view refers to (a deck's slides); empty otherwise. |
| `{{avatar}}`, `{{topic}}` | The person's initials and the conversation's topic. |
| `{{convo}}` | The conversation: the request, the welcome card, the question and its answer, the steps Cowork shows while it works, its messages, the result card and the file cards. |
| `{{qcard}}` | The question card that offers the sample files. |
| `{{steps}}`, `{{outfiles}}`, `{{skchip}}` | The workspace: the four tasks, the files made and the skill's name. |
| `{{pops}}` | The sample files that pop up while Cowork reads them. |
| `{{views}}`, `{{sources}}` | The file views (the workbook and the document drawn as SVG, the web page in an iframe) and the embedded source of each web page. |
| `{{titlecard}}`, `{{endcard}}` | The title card and the end card. |
| `{{time}}` | The clock under the player before it starts (`0:00 / m:ss`). |
| `{{tl}}` | The timeline, `window.__TL`, as JSON. |

## How the Studio uses them

`buildMovie` in `apps/studio/src/lib/scenario-library/movie.ts` reads the skill's catalogue entry, its welcome and result cards and
the files of its example run. It draws the cards as the library does (`movie-cards.ts`), draws each output file from the file itself
(`movie-sheet.ts`, `movie-doc.ts`, `movie-chart.ts`, `movie-files.ts`), writes the words (`movie-script.ts`) and pours everything into
`shell.html`. It then lays the page out in headless Chromium to measure the cards, writes the timeline from those measurements
(`movie-timeline.ts`), plays the movie through once to check it, and takes the poster at the moment the library's posters show: the
workbook just opened, with the "Watch" label and the movie's length.

## Keeping them in step with the library

When the library's player changes, take the parts again from any of its `movie.html` files (with Unix line endings): the head's
`<style>` is `player.css`, the `<script>` after `window.__TL` is `engine.js`, and the page around the per-skill parts is `shell.html`.
Then build a few of the library's own skills with `apps/studio/scripts/library-movie.mts` and set them beside the published movies.
