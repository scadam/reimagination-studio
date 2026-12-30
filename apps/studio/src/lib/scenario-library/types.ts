/**
 * The Copilot Cowork scenario library as its repository publishes it (catalog.json, schema "cowork-scenario-library/1"), and the
 * shapes the Studio shares between reading the library, promoting a workshop's skill into it and making a promoted skill's movie.
 */

/** The links the catalogue gives for one skill: its folder, its downloads and its pages. */
export type LibraryUrls = {
  folder: string;
  download: string;
  samples: string;
  example_output: string;
  movie: string;
  what_cowork_did: string;
  poster: string;
  readme: string;
};

export const SCENARIO_PLATFORMS = ['cowork', 'code', 'autopilot', 'copilot-studio'] as const;
export type ScenarioPlatform = (typeof SCENARIO_PLATFORMS)[number];

/** One ready-made skill in the library: the prompt that starts it, who it is for, what it reads and makes, and its files. */
export type LibrarySkill = {
  /** The skill's name and folder: lower-case words joined by hyphens. */
  skill: string;
  scenario_id: string;
  /** Entries in the original Cowork-only catalogue have no platform tag. */
  platform?: ScenarioPlatform;
  /** The title, which is also the prompt that starts the skill ("Help me ..."). */
  title: string;
  prompt: string;
  /** Other things people say that start it (its triggers). */
  prompts: string[];
  industry: string;
  function: string;
  persona: string;
  summary: string;
  /** The description Cowork reads to decide when to use the skill (at most 1,024 characters, starting with the prompt). */
  description: string;
  /** The four tasks a run shows, in order. */
  tasks: string[];
  outputs: string[];
  inputs: string[];
  urls: LibraryUrls;
  version: string;
  renamed_from: string | null;
  /** How long the movie runs, as m:ss. */
  movie_length: string;
};

/** The whole catalogue: the library's version, where it lives, the skills and the names some skills had before. */
export type LibraryCatalog = {
  schema: string;
  generated: string;
  library_version: string;
  base: string;
  pages: string;
  /** An old skill name and the name it has now. */
  renamed: Record<string, string>;
  skills: LibrarySkill[];
};

/** The files a skill's folder holds besides its zip (named <skill>.zip), by their names in the repository. */
export const SKILL_FILES = ['poster.png', 'movie.html', 'what-cowork-did.html', 'README.md', 'sample-files.zip', 'example-output.zip'] as const;

/** What a promoted skill's movie is made from: its catalogue entry, its cards, and what an example run on its sample files made. */
export type MovieSource = {
  entry: LibrarySkill;
  /** references/welcome-card.json: the Adaptive Card the run opens with. */
  welcomeCard: Record<string, unknown>;
  /** result-card.json from the example run: the Adaptive Card the run ends with. */
  resultCard: Record<string, unknown>;
  /** The example run's output files (the workbook, the Word document, the "what Cowork did" page), as the run saved them. */
  outputs: { name: string; bytes: Buffer }[];
  /** examples/pack-model.json the outputs were built from, when there is one. */
  packModel?: Record<string, unknown>;
  /** The names of the sample files the run reads. */
  sampleFiles: string[];
  /** The made-up company the sample files are for, e.g. "Contoso Energy Group". */
  company: string;
  /** The made-up first name of the person who asks, e.g. "Colin". */
  personName?: string;
};

/** A movie in the library's own player: one self-contained HTML page, its poster (PNG, 1280 by 720) and its length. */
export type Movie = { html: string; poster: Buffer; seconds: number; length: string };
