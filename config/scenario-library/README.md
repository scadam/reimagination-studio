# The Copilot Cowork scenario library

The scenarios app the Reimagination Studio connector opens in Copilot Cowork (`browse_cowork_scenarios`;
[docs/connector.md](../../docs/connector.md)) shows the **Copilot Cowork scenario library**: ready-made Cowork skills across 13
industries and 8 business functions, each with a movie of Cowork running it on made-up sample files, the sample files, an example of
what it produces and its "What Cowork did" page. The library lives in its own repository,
[github.com/scadam/cowork-scenario-library](https://github.com/scadam/cowork-scenario-library) (MIT license), and is published as a
gallery at [aka.ms/cowork-scenario-library](https://aka.ms/cowork-scenario-library).

That repository is the single source for the website, Studio's **Discover** page and the Cowork scenarios app.
Change scenarios, sample files, examples and movies in a pull request there. Merge it before refreshing Studio.
Do not hand-edit the imported copies here or load an unmerged branch into a release.

## Live, not copied

The Studio reads the library from GitHub while it runs ([lib/scenario-library/catalog.ts](../../apps/studio/src/lib/scenario-library/catalog.ts)),
so a skill added to the library (promoted from the Studio's admin page, or by its maintainers) shows in Cowork without a release of the
Studio:

- The catalogue (`catalog.json`, schema `cowork-scenario-library/1`) is read again every ten minutes, or at once with the admin page's
  Refresh. The last good copy is kept in the Studio's store; when GitHub cannot be reached, that copy answers, and failing that the
  copy in this folder.
- A skill's files (its zip, poster, movie, sample files, example output, "What Cowork did" page and README) are fetched when first
  asked for, kept in the store under the catalogue's fingerprint (a new catalogue brings new files) and served to Cowork's frame by
  links signed for 12 hours (`/api/scenarios/library/<skill>/<file>`), or through `get_cowork_media` where the frame cannot load a link.
- `STUDIO_SCENARIO_LIBRARY_REPO` (owner/name) and `STUDIO_SCENARIO_LIBRARY_BRANCH` point the Studio at another copy of the library,
  for a fork or a test.

## What is here

| Path | What it is | From |
|---|---|---|
| `catalog.json` | The library's catalogue as the image ships it: the copy that answers when neither GitHub nor the store can | The library's `catalog.json` |
| `gallery.json` | The gallery's industries (with their emoji and what the field sees in each), its eight business functions (with their emoji) and the function each skill belongs to. The catalogue names a skill's industry and its own function ("Finance (FP&A)") but not the gallery's group; a skill not grouped here yet, such as one promoted since, is placed by the words of its function ([lib/scenario-library/gallery.ts](../../apps/studio/src/lib/scenario-library/gallery.ts)). The contract's industry and function lists are read from it | The `const DATA` the gallery's page (`index.html`) holds |
| `movie/` | The library's movie player (its styles, engine and screen), from which the Studio makes the movie of a skill it promotes; see its own README | The library's movies |
| `promote/` | What promotion needs besides the code: the library's own vocabulary (generic words the deny-list never holds on their own, so that "invoice" or "review" cannot block a skill) and its README. Promotion itself is [lib/scenario-library/promote.ts](../../apps/studio/src/lib/scenario-library/promote.ts) and the admin page's **Scenario library** tab | The library's skills (`npm run library:vocabulary --workspace apps/studio -- <clone>`) |

## Promoting a skill into the library

A service owner chooses what to promote from **What to promote next** on the admin page (Impact and usage, **Scenario library**): every
Cowork skill people forged, grouped by kind and ranked by what it would add to the library, real customer evidence first, with who forged it
and the closest library skill named
([lib/scenario-library/harvest.ts](../../apps/studio/src/lib/scenario-library/harvest.ts)). Promoting one, or a group as one (the lead
as its base, the others adding what recurs): a
model makes it generic (a made-up company, made-up sample files), a deny-list scan of everything that could identify the customer (every
customer of a group) must
find nothing, the kit's own scripts build its sample files and example output, a second model checks it, the movie player above makes its
movie and poster, and **Publish to the library** opens a pull request only when every mandatory finding (including quality)
is resolved. Advisory feedback stays with the maintainer. The pull request uses `STUDIO_SCENARIO_LIBRARY_TOKEN` (a
fine-grained token with Contents and Pull requests read and write on that repository only). The library's maintainer merges it; the Studio
shows the skill within ten minutes. How to use a library of your own: [docs/configuration.md](../../docs/configuration.md#a-scenario-library-of-your-own).

## Refreshing the copy

The copy only matters when GitHub cannot be reached, and for the gallery's groups; refresh it when the library publishes a new
version, or adds an industry:

1. `npm run library:refresh -- --check` says what would change (add a folder to read a local clone instead of GitHub:
   `npm run library:refresh -- <clone> --check`).
2. `npm run library:refresh` writes `catalog.json` and `gallery.json`, and lists any skill the gallery has not grouped yet
   and any industry it does not list.
3. When `gallery.json` changed: run `python contract/make_tools.py` in `docs/reference/mcp-endpoint`, copy `contract/tools.json` to
   `apps/studio/src/lib/studio-mcp/contract/tools.json` and run `npm run check:mcp` at the repository's root.
4. Run the tests (`npm test`), then commit and deploy.
