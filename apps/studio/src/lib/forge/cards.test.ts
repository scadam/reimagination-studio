import { describe, expect, it } from 'vitest';
import { cardProblems, rolePhrase, welcomeCard } from './cards';

const SPEC = {
  title: 'Help me write my monthly P&L variance commentary',
  steps: [
    { name: 'Ties out the inputs', text: 'Checks the extract against the reported P&L.', icon: 'DocumentSearch' },
    { name: 'Ranks the variances', text: 'Applies the materiality rule.' },
    { name: 'Finds the drivers', text: 'Explains each variance from its sources.', icon: 'not an icon!' },
    { name: 'Drafts commentary', text: 'Writes the commentary with sources.' },
  ],
  outputs: [
    { kind: 'excel' as const, name: 'Variance workbook', text: 'Opens on a Summary sheet' },
    { kind: 'word' as const, name: 'Commentary', text: 'Every explanation cites its source' },
    { kind: 'html' as const, name: 'What Cowork did', text: 'One page to share with your manager' },
  ],
  decider: 'Finance director', pack: 'variance pack',
};
const texts = (card: Record<string, unknown>) => JSON.stringify(card).match(/"text":"[^"]*"/g)!.map((t) => t.slice(8, -1));

describe('the welcome card of a forged skill', () => {
  it('opens like the packaged Cowork skills: what Cowork will do, what you get, who stays in charge, and a line to change', () => {
    const card = welcomeCard(SPEC);
    expect(cardProblems(card, { welcome: true })).toEqual([]);
    const words = texts(card);
    expect(words[0]).toBe(SPEC.title);
    expect(words).toEqual(expect.arrayContaining(['What I will do', 'Ties out the inputs', 'What you will get', 'Excel', 'Word', 'Web page']));
    expect(words).toContain('You stay in charge. You choose the information and the finance director approves the variance pack. Nothing is sent: I never send messages, post anything or change your files.');
    expect(words.at(-1)).toBe('How would you like to start?');
    // An unknown icon falls back to the step's own default rather than breaking the card.
    expect(JSON.stringify(card)).toContain('"name":"DocumentEdit"');
  });

  it('shows what a skill that answers and drafts a message gives, up to four outputs with the page', () => {
    const card = welcomeCard({
      ...SPEC, title: 'Help me reply to a supplier who asks why an invoice is not paid',
      steps: SPEC.steps.slice(0, 3),
      outputs: [
        { kind: 'answer', name: 'Why the invoice is not paid', text: 'In the chat, with its sources' },
        { kind: 'email', name: 'Email draft', text: 'Opens in Outlook, ready to check and send' },
        { kind: 'teams', name: 'Teams message', text: 'Ready to copy into Teams' },
        { kind: 'html', name: 'What Cowork did', text: 'How it was done, on one page' },
      ],
    });
    expect(cardProblems(card, { welcome: true })).toEqual([]);
    expect(texts(card)).toEqual(expect.arrayContaining(['Answer', 'Email', 'Teams', 'Web page', 'What Cowork did']));
  });

  it('speaks the skill\'s language when it is not English', () => {
    const card = welcomeCard({
      ...SPEC, decider: 'You', pack: 'dossier des écarts', never: 'rien envoyer',
      words: { whatIDo: 'Ce que je vais faire', start: 'Comment voulez-vous commencer ?', youApprove: 'vous approuvez', charge: 'Vous gardez la main : {who} le {pack}. Je ne vais jamais {never}.' },
    });
    const words = texts(card);
    expect(words).toContain('Ce que je vais faire');
    expect(words.at(-1)).toBe('Comment voulez-vous commencer ?');
    expect(words).toContain('Vous gardez la main : vous approuvez le dossier des écarts. Je ne vais jamais rien envoyer.');
  });

  it('names a role as a role and a person as a person, as the output kit does', () => {
    expect(rolePhrase('Finance director')).toBe('the finance director');
    expect(rolePhrase('the head of finance')).toBe('the head of finance');
    expect(rolePhrase('CFO')).toBe('the CFO');
    // Two capitalised words read as a name, in the kit and here alike.
    expect(rolePhrase('Diego Siciliani')).toBe('Diego Siciliani');
  });
});

describe('cardProblems', () => {
  it('finds what Copilot would not draw, and a welcome card without the line a skill changes', () => {
    const card = { type: 'AdaptiveCard', version: '1.5', body: [{ type: 'TextBlock', text: 'Hello' }, { type: 'Input.Text', id: 'x' }] };
    expect(cardProblems(card, { welcome: true })).toEqual([
      'version is "1.5", not "1.6"',
      'body[0]: a TextBlock without "wrap": true',
      'body[1]: element type Input.Text is not drawn in Copilot cards',
      'the last TextBlock has no "id": "start" (the skill changes its text to say how it will start)',
    ]);
    expect(cardProblems({ type: 'Card' })).toEqual(['the card is not an AdaptiveCard object']);
  });
});
