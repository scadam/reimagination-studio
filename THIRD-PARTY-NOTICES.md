# Third-party notices

Reimagination Studio is under the [MIT license](LICENSE). These parts of it, or of what you build from it, are other people's work, under licenses of their own.

## In this repository

| Part | Where | License |
| --- | --- | --- |
| **Rubik**, **Noto Sans** and **Noto Serif**, cut down to the characters the movies use | [config/scenarios/media/fonts](config/scenarios/media/fonts) | [SIL Open Font License 1.1](config/scenarios/media/fonts/OFL.txt) |
| **Mona Sans** and **Instrument Serif**, on the website | [docs/site/fonts](docs/site/fonts) | SIL Open Font License 1.1, one text for [Mona Sans](docs/site/fonts/mona-sans-LICENSE.txt) and one for [Instrument Serif](docs/site/fonts/instrument-serif-LICENSE.txt) |
| **Lucide** icons | [config/scenarios/app/icons.json](config/scenarios/app/icons.json), and in [docs/index.html](docs/index.html) | ISC, and MIT for the icons that come from Feather: see below |
| **The Copilot Cowork scenario library**: its catalogue, movie player and examples | [config/scenario-library](config/scenario-library), [config/scenarios/library](config/scenarios) | MIT, from [scadam/cowork-scenario-library](https://github.com/scadam/cowork-scenario-library) |

The movies' music and sound effects are original. [config/film/compose.py](config/film/compose.py) makes them, and they are under this repository's license. The narrations of the sample movies are spoken by voices of Azure AI Speech.

The website's architecture page loads **Mermaid** (MIT) from jsDelivr, to draw its diagrams. The GitHub mark on the website is GitHub's.

Adventure Works, Contoso and the other companies, people and figures in the samples are made up.

## In what you build

`npm ci` and the [Dockerfile](Dockerfile) download these. They aren't in this repository.

| Part | License |
| --- | --- |
| The npm packages in [package-lock.json](package-lock.json) | Mostly MIT, ISC, BSD and Apache 2.0. Each package has its license with it |
| **GitHub Copilot's runtime** (`@github/copilot`, part of the GitHub Copilot SDK) | The [GitHub Copilot CLI License](https://github.com/github/copilot-cli/blob/main/LICENSE.md). It isn't open source. You may redistribute it unchanged as part of an application |
| **libvips**, in the `sharp` packages | LGPL 3.0 or later |
| **Debian** packages in the container image, among them **ffmpeg** and **Python** | Their own: LGPL, GPL, PSF and others. In the image, see `/usr/share/doc/*/copyright` |
| **Chromium**, from Playwright | BSD and others |
| **Rubik**, **Noto** and **Noto CJK** in the container image | SIL Open Font License 1.1 |

If you give the container image to others, these licenses ask you to pass on their notices and, for some, the source code.

## Lucide

```
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
