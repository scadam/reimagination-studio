# Reimagination Studio. Built from the repository root (the app reads config/ and fixtures/ at runtime).
# Debian, not Alpine: the GitHub Copilot runtime the SDK spawns is linked against glibc.

# The base image, from Docker Hub. If Docker Hub refuses a build for asking too often, give a copy of it: --build-arg NODE_IMAGE=...
ARG NODE_IMAGE=node:22-slim

FROM ${NODE_IMAGE} AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/studio/package.json apps/studio/
RUN npm ci --no-audit --no-fund --workspace apps/studio --include-workspace-root

FROM ${NODE_IMAGE} AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /repo ./
COPY apps/studio apps/studio
COPY config config
COPY fixtures/adventure-works fixtures/adventure-works
COPY plugins/reimagination-studio plugins/reimagination-studio
RUN cd apps/studio && npx tsc --noEmit && npx next build

FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
# NEXT_MANUAL_SIG_HANDLE: the app handles SIGTERM itself and finishes runs in progress before exiting (lib/shutdown.ts).
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 HOME=/home/studio NEXT_MANUAL_SIG_HANDLE=true
# The demo pack (lib/production, lib/film) draws the concept film in a headless Chromium, mixes its sound with Python and numpy
# (config/film/audio.py) and encodes it with ffmpeg, in the fonts the films are set in: Rubik, Noto Sans and Noto Serif, and Noto CJK
# for films written in Japanese, Korean or Chinese. python3 also syntax-checks generated skill scripts (ast.parse); no generated script
# is executed. The same Chromium runs a demo server's model-written views once on the server to prove them (lib/mcp/view-proof.ts).
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright STUDIO_FONT_DIR=/usr/share/fonts/truetype/studio \
    STUDIO_CHROMIUM_PATH=/usr/local/bin/studio-chromium
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl python3 python3-numpy python3-pil ffmpeg fonts-noto-core fonts-noto-cjk \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd -g 1001 studio \
 && useradd -u 1001 -g studio -m -d /home/studio -s /usr/sbin/nologin studio
# Promoting a workshop's skill into the scenario library (lib/scenario-library) builds the skill's sample files and example output on the
# server with the kit's own scripts (config/authoring/kit: sample_files.py writes the files from JSON, cwkit.py builds the workbook, the
# document or deck and the "What Cowork did" page from the pack model, as JSON data; no script a model wrote is run). They need these
# packages, pinned so that every image builds the same files: openpyxl, python-docx and python-pptx always; XlsxWriter so that
# workbooks keep their formulas' values; matplotlib for the chart picture in the Word document; pypdf for the kit's PDF reader.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3-pip \
 && python3 -m pip install --no-cache-dir --break-system-packages \
      openpyxl==3.1.5 python-docx==1.2.0 python-pptx==1.0.2 XlsxWriter==3.3.1 matplotlib==3.11.2 pypdf==7.2.0 \
 && python3 -c "import openpyxl, docx, pptx, xlsxwriter, matplotlib, pypdf" \
 && apt-get purge -y python3-pip && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/*
# Rubik (SIL Open Font License), the films' heading font, pinned by commit and checksum; Noto Sans and Noto Serif come from Debian.
ARG RUBIK=https://raw.githubusercontent.com/googlefonts/rubik/e337a5f69a9bea30e58d05bd40184d79cc099628/old/version-2/fonts/ttf
RUN mkdir -p "$STUDIO_FONT_DIR" \
 && curl -fsSL "$RUBIK/Rubik-Bold.ttf" -o "$STUDIO_FONT_DIR/Rubik-Bold.ttf" \
 && curl -fsSL "$RUBIK/Rubik-Regular.ttf" -o "$STUDIO_FONT_DIR/Rubik-Regular.ttf" \
 && echo "3e8cb87213b78a0143c11754ac4047f99c6d5187430bee46614b497dcbf37ea6  $STUDIO_FONT_DIR/Rubik-Bold.ttf" | sha256sum -c - \
 && echo "a66d53c66f8e31520c9b6212eae9e1c6bdd59e01eab2f2068ddd1f80f062c235  $STUDIO_FONT_DIR/Rubik-Regular.ttf" | sha256sum -c - \
 && for f in NotoSans-Regular NotoSans-Bold NotoSans-Italic NotoSerif-Regular NotoSerif-Bold; do \
      p="$(find /usr/share/fonts -name "$f.ttf" | head -n1)"; \
      if [ -z "$p" ]; then echo "$f.ttf is missing from fonts-noto-core" >&2; exit 1; fi; \
      ln -s "$p" "$STUDIO_FONT_DIR/$f.ttf"; \
    done
# The Chromium headless shell playwright-core expects, with the libraries it needs; the Studio finds it by STUDIO_CHROMIUM_PATH.
COPY --from=deps /repo/node_modules/playwright-core ./node_modules/playwright-core
RUN node node_modules/playwright-core/cli.js install --with-deps --only-shell chromium \
 && ln -s "$(find "$PLAYWRIGHT_BROWSERS_PATH" -type f -name chrome-headless-shell | head -n1)" "$STUDIO_CHROMIUM_PATH" \
 && "$STUDIO_CHROMIUM_PATH" --version \
 && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=studio:studio /repo/apps/studio/.next/standalone ./
COPY --from=build --chown=studio:studio /repo/apps/studio/.next/static ./apps/studio/.next/static
COPY --from=build --chown=studio:studio /repo/apps/studio/public ./apps/studio/public
# The Copilot runtime is spawned, not imported, so the tracer cannot see it.
COPY --from=build --chown=studio:studio /repo/node_modules/@github ./node_modules/@github
COPY --from=build --chown=studio:studio /repo/config/access.yaml ./config/access.yaml
# The Cowork connector: its settings, the default task finder skill, and the starting scenarios of the scenario library.
COPY --from=build --chown=studio:studio /repo/config/mcp.yaml ./config/mcp.yaml
COPY --from=build --chown=studio:studio /repo/config/mcp ./config/mcp
COPY --from=build --chown=studio:studio /repo/config/library ./config/library
COPY --from=build --chown=studio:studio /repo/config/scenarios ./config/scenarios
# The Copilot Cowork scenario library: the catalogue bundled for when GitHub cannot be reached, and the movie player promoted skills use.
COPY --from=build --chown=studio:studio /repo/config/scenario-library ./config/scenario-library
# The concept film's player, sound mixer, music and sound effects (lib/film).
COPY --from=build --chown=studio:studio /repo/config/film ./config/film
COPY --from=build --chown=studio:studio /repo/config/authoring ./config/authoring
COPY --from=build --chown=studio:studio /repo/config/cowork-plugin ./config/cowork-plugin
# The plugin for Copilot Cowork, as source: the Studio packs it for its own address (lib/plugin-offer.ts).
COPY --from=build --chown=studio:studio /repo/plugins/reimagination-studio ./plugins/reimagination-studio
# The standalone Launchpad for Cowork download.
COPY --from=build --chown=studio:studio /repo/config/launchpad/plugin ./config/launchpad/plugin
COPY --from=build --chown=studio:studio /repo/fixtures/adventure-works ./fixtures/adventure-works
# pdf.js reads the character maps of Chinese, Japanese and Korean fonts and the standard fonts from pdfjs-dist's folders
# (lib/extract/pdfjs.ts); they are read as files, so the tracer cannot see them.
COPY --from=build --chown=studio:studio /repo/node_modules/pdfjs-dist/package.json ./node_modules/pdfjs-dist/package.json
COPY --from=build --chown=studio:studio /repo/node_modules/pdfjs-dist/cmaps ./node_modules/pdfjs-dist/cmaps
COPY --from=build --chown=studio:studio /repo/node_modules/pdfjs-dist/standard_fonts ./node_modules/pdfjs-dist/standard_fonts

USER studio
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/studio/server.js"]
