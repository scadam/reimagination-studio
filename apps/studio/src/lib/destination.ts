import type { WorkshopFile } from './model';

/**
 * Where a download goes, in the order the Downloads tab shows them: into Cowork, to try (demo); to you, to prepare and present; to the
 * organisation, to read or watch; or to the organisation's tenant, to install. It is not who may see a file: that is the file's audience.
 */
export const DESTINATIONS = ['demo', 'you', 'customer', 'customer-tenant'] as const;
export type Destination = (typeof DESTINATIONS)[number];

/**
 * A download: one the Studio gives (the deck, the account briefing, the Cowork plugin of the workshop's skills, the sample data, the
 * Studio's own plugin, Launchpad for Cowork, the workshop to share with a colleague, the film in any of its languages, an app's package),
 * or a file Cowork made, by its kind and audience.
 */
export type Output =
  | 'deck' | 'account-briefing' | 'plugin' | 'sample-data' | 'studio-plugin' | 'launchpad' | 'workshop-export' | 'film' | 'app-package'
  | Pick<WorkshopFile, 'kind' | 'audience'>;

const STUDIO: Record<Extract<Output, string>, Destination> = {
  deck: 'you', 'account-briefing': 'you', 'studio-plugin': 'you', 'workshop-export': 'you',
  plugin: 'demo', 'sample-data': 'demo',
  film: 'customer',
  launchpad: 'customer-tenant', 'app-package': 'customer-tenant',
};

/** What goes into a tenant (a plugin, a skill, a server, a Copilot Studio package, sample data), as opposed to what people read or watch. */
const INTO_TENANT: ReadonlySet<WorkshopFile['kind']> = new Set(['cowork_plugin', 'cowork_skill', 'mcp_package', 'studio_package', 'demo_documents']);

/**
 * Where a download goes. A file Cowork made goes by its kind and audience: what goes into a tenant to the organisation's tenant when it is the
 * organisation's copy, else into Cowork to try; a deck, film or report to the organisation when it is the organisation's copy, else to you. A file
 * without an audience is never taken for the organisation's.
 */
export function destination(output: Output): Destination {
  if (typeof output === 'string') return STUDIO[output];
  // An app's package made in Cowork goes where the Studio's own does.
  if (output.kind === 'app_package') return STUDIO['app-package'];
  const customer = output.audience === 'customer';
  if (INTO_TENANT.has(output.kind)) return customer ? 'customer-tenant' : 'demo';
  return customer ? 'customer' : 'you';
}
