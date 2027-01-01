/**
 * What your organisation calls its systems and its people, wherever the Studio writes them itself: decks, messages, files and the
 * connector's answers. Change them here to your own words; the page's messages have the same in lib/i18n/overrides.ts, and the connector's
 * tools in docs/reference/mcp-endpoint/contract/terms.json.
 */
export const TERMS = {
  /** The CRM the pipeline goes to: in a sentence ("Saved in the CRM") and as a label ("CRM record"). */
  crm: 'the CRM',
  crmLabel: 'CRM',
  /** Identifiers of the account that no file for an organisation may carry. */
  anOpportunityNumber: 'a CRM opportunity number',
  engagementHub: 'the engagement ID',
  /** The number that identifies an account: in a sentence, at its start, and as a label. */
  accountNumber: 'account number',
  anAccountNumber: 'An account number',
  accountNumberLabel: 'Account number',
  /** The GitHub account to connect, and a hint shown beside it when the Studio cannot tell which one it is. */
  githubAccount: 'an account with a GitHub Copilot plan',
  githubAccountHint: '',
  /** The connector's organisation example in messages about a missing connection. */
  githubConnects: 'the user connects GitHub Copilot',
  /** Who leads each workshop, for the facilitator's notes. */
  leads: {
    discovery: 'Whoever knows the sponsor leads; whoever builds joins and records.',
    build: 'Whoever builds leads, and whoever knows the sponsor joins.',
    finops: 'Workshop 3 runs in parallel with the build, with IT, FinOps and the adoption owner.',
    handsOn: 'The people who do the work run Cowork on their own data; you guide.',
  },
  /** The account plan's words: how the work could be funded, who helps with it, and who runs the work once it scales. */
  plays: {
    1: 'use the budget already approved (Launchpad for the people enabled)',
    2: 'fund it from the organisation\'s Azure commitment: a business case to the sponsor',
    3: 'a new budget: the full workshop route for one persona',
  } as Record<1 | 2 | 3, string>,
  commitment: 'Azure commitment headroom',
  commitmentHelp: 'Bring whoever manages the Azure agreement when that pays for it.',
  fiveQuestions: 'Five questions',
  runsIt: 'What the team that runs it receives',
};

/** The words with a capital, for the start of a sentence. */
export const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
