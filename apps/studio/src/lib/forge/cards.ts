/**
 * The welcome card of a Cowork skill, built exactly as the output kit (config/authoring/kit/cwkit.py, welcome_card) builds it for the
 * packaged Cowork skills, so a forged skill opens like them: what Cowork will do (the work's own named steps), what the person gets back,
 * that they stay in charge, that everything stays in their tenant, and the line Cowork replaces with how it will start.
 * The kit's English words are the defaults; a skill written in another language passes its own.
 */

/** One step the welcome card says Cowork will take: its name, a line about it and a Fluent icon. */
export type WelcomeStep = { name: string; text?: string; icon?: string };
/** One thing the welcome card says the person gets back (a file, an email draft, a Teams message or an answer), under a badge for its kind. */
export type WelcomeOutput = { kind: 'excel' | 'word' | 'powerpoint' | 'html' | 'pdf' | 'email' | 'teams' | 'answer'; name: string; text?: string };
/** What a skill's welcome card says: its title and intro, the steps, the files, who approves, what Cowork never does and how it starts. */
export type WelcomeSpec = {
  title: string;
  intro?: string;
  steps: WelcomeStep[];
  outputs: WelcomeOutput[];
  /** "You", or the role that approves (the Finance Director). */
  decider?: string;
  /** The deliverable in lower case ("variance pack"). */
  pack?: string;
  /** What Cowork never does, after "I never". */
  never?: string;
  start?: string;
  /** The card's fixed words, in the skill's language. */
  words?: Partial<WelcomeWords>;
};
/** The welcome card's fixed words; the kit's English unless a skill in another language passes its own. */
export type WelcomeWords = {
  whatIDo: string; whatYouGet: string; privacy: string; start: string;
  /** "You stay in charge. You choose the information and {who} the {pack}. Nothing is sent: I never {never}." */
  charge: string; youApprove: string; theyApprove: string;
  intro: string;
};

const ENGLISH: WelcomeWords = {
  whatIDo: 'What I will do',
  whatYouGet: 'What you will get',
  privacy: 'Everything stays in your Microsoft 365 tenant. I work with your permissions, read only what you choose or confirm, and nothing is moved, shared or sent.',
  start: 'How would you like to start?',
  charge: 'You stay in charge. You choose the information and {who} the {pack}. Nothing is sent: I never {never}.',
  youApprove: 'you approve',
  theyApprove: '{role} approves',
  intro: 'Here is what will happen. I will read the information you choose, check it and draft the {pack} with a source for every point. You review and approve it.',
};

const DEFAULT_ICONS = ['DocumentSearch', 'TaskListLtr', 'DocumentEdit', 'QuestionCircle'];
const FILE_BADGES: Record<WelcomeOutput['kind'], [string, string]> = {
  excel: ['Excel', 'Good'], word: ['Word', 'Accent'], powerpoint: ['PowerPoint', 'Warning'], html: ['Web page', 'Informative'], pdf: ['PDF', 'Attention'],
  email: ['Email', 'Accent'], teams: ['Teams', 'Accent'], answer: ['Answer', 'Good'],
};
/** Fluent icon names Copilot draws in cards; an unknown one falls back to the step's default. */
const ICON = /^[A-Z][A-Za-z0-9]{2,40}$/;

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
const tb = (text: string, extra: Record<string, unknown> = {}) => ({ type: 'TextBlock', text, wrap: true, ...extra });

/** "Finance Director" -> "the Finance Director"; a name or "the …" stays as it is (the kit's _role_phrase). */
export function rolePhrase(role: string): string {
  const s = role.trim();
  if (!s) return 'the reviewer';
  if (/^the /i.test(s) || s.includes(',')) return s.replace(/^The /, 'the ');
  const words = s.split(/\s+/);
  if (words.length >= 2 && words.slice(0, 2).every((w) => /^[A-Z]/.test(w)) && /^[a-z]+$/.test(words[1].slice(1))) return s;
  if (words[0].length > 1 && words[0] === words[0].toUpperCase()) return `the ${s}`;
  return `the ${s[0].toLowerCase()}${s.slice(1)}`;
}

/** The welcome card as an Adaptive Card 1.6, with at most six steps and four outputs, as the kit's welcome_card builds it. */
export function welcomeCard(spec: WelcomeSpec): Record<string, unknown> {
  const w: WelcomeWords = { ...ENGLISH, ...(spec.words ?? {}) };
  const pack = spec.pack?.trim() || 'pack';
  const body: Record<string, unknown>[] = [
    tb(spec.title.trim() || 'I will prepare your pack', { size: 'Large', weight: 'Bolder' }),
    tb(spec.intro?.trim() || fill(w.intro, { pack }), { spacing: 'Small' }),
    tb(w.whatIDo, { weight: 'Bolder', spacing: 'Large' }),
  ];
  spec.steps.slice(0, 6).forEach((st, k) => {
    const icon = st.icon && ICON.test(st.icon) ? st.icon : DEFAULT_ICONS[k % DEFAULT_ICONS.length];
    body.push({
      type: 'ColumnSet', spacing: 'Small', columns: [
        { type: 'Column', width: 'auto', verticalContentAlignment: 'Center', items: [{ type: 'Icon', name: icon, size: 'Small', color: 'Accent' }] },
        { type: 'Column', width: 'stretch', items: [tb(st.name.trim(), { weight: 'Bolder' }), ...(st.text?.trim() ? [tb(st.text.trim(), { size: 'Small', isSubtle: true, spacing: 'None' })] : [])] },
      ],
    });
  });
  const outs = spec.outputs.slice(0, 4);
  if (outs.length) {
    body.push(tb(w.whatYouGet, { weight: 'Bolder', spacing: 'Large' }));
    body.push({
      type: 'ColumnSet', spacing: 'Small', columns: outs.map((o) => {
        const [tag, style] = FILE_BADGES[o.kind] ?? ['File', 'Default'];
        return {
          type: 'Column', width: 'stretch', showBorder: true, roundedCorners: true, items: [
            { type: 'Badge', text: tag, style, appearance: 'Tint' },
            tb(o.name.trim(), { weight: 'Bolder', spacing: 'Small' }),
            ...(o.text?.trim() ? [tb(o.text.trim(), { size: 'Small', isSubtle: true, spacing: 'None' })] : []),
          ],
        };
      }),
    });
  }
  const decider = spec.decider?.trim() || 'You';
  const who = /^(you|the user)$/i.test(decider) ? w.youApprove : fill(w.theyApprove, { role: rolePhrase(decider) });
  const never = (spec.never?.trim() || 'send messages, post anything or change your files').replace(/\.$/, '');
  body.push({
    type: 'ColumnSet', spacing: 'Large', separator: true, columns: [
      { type: 'Column', width: 'auto', items: [{ type: 'Icon', name: 'Person', size: 'xSmall', color: 'Accent' }] },
      { type: 'Column', width: 'stretch', items: [tb(fill(w.charge, { who, pack, never }), { size: 'Small' })] },
    ],
  });
  body.push({
    type: 'ColumnSet', spacing: 'Small', columns: [
      { type: 'Column', width: 'auto', items: [{ type: 'Icon', name: 'ShieldCheckmark', size: 'xSmall', color: 'Good' }] },
      { type: 'Column', width: 'stretch', items: [tb(w.privacy, { size: 'Small' })] },
    ],
  });
  body.push(tb(spec.start?.trim() || w.start, { weight: 'Bolder', spacing: 'Large', id: 'start' }));
  return { type: 'AdaptiveCard', $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', version: '1.6', body };
}

const ALLOWED = new Set(['TextBlock', 'RichTextBlock', 'TextRun', 'ColumnSet', 'Column', 'Container', 'FactSet', 'Image', 'Table', 'TableRow', 'TableCell', 'Icon', 'Badge', 'ProgressBar', 'ActionSet']);

/**
 * Problems in an Adaptive Card as Copilot cards draw it (the kit's check_card): version 1.6, element types Copilot draws, every
 * TextBlock wraps and has text, no picture over 40 KB inline; for a welcome card, a last line with id "start" the skill can change.
 */
export function cardProblems(card: unknown, o: { welcome?: boolean } = {}): string[] {
  const problems: string[] = [];
  if (!card || typeof card !== 'object' || (card as { type?: unknown }).type !== 'AdaptiveCard') return ['the card is not an AdaptiveCard object'];
  const c = card as { version?: unknown; body?: unknown };
  if (c.version !== '1.6') problems.push(`version is ${JSON.stringify(c.version)}, not "1.6"`);
  if (!Array.isArray(c.body) || !c.body.length) problems.push('the card has no body');
  let start = false;
  const walk = (e: unknown, where: string) => {
    if (Array.isArray(e)) { e.forEach((x, i) => walk(x, `${where}[${i}]`)); return; }
    if (!e || typeof e !== 'object') return;
    const el = e as Record<string, unknown>;
    const t = el.type;
    if (typeof t === 'string' && !ALLOWED.has(t)) problems.push(`${where}: element type ${t} is not drawn in Copilot cards`);
    if (t === 'TextBlock') {
      if (el.wrap !== true) problems.push(`${where}: a TextBlock without "wrap": true`);
      if (typeof el.text !== 'string' || !el.text.trim()) problems.push(`${where}: an empty TextBlock`);
      if (el.id === 'start') start = true;
    }
    if (t === 'Image' && typeof el.url === 'string' && el.url.startsWith('data:') && el.url.length > 40_000) problems.push(`${where}: an inline picture larger than 40 KB`);
    for (const [k, v] of Object.entries(el)) if (v && typeof v === 'object') walk(v, `${where}.${k}`);
  };
  walk(c.body, 'body');
  if (o.welcome && !start) problems.push('the last TextBlock has no "id": "start" (the skill changes its text to say how it will start)');
  return problems.slice(0, 8);
}
