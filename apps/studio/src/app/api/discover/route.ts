import { api } from '@/lib/http';
import { discoveryCatalog } from '@/lib/scenario-library/catalog';
import { discoveryView } from '@/lib/scenario-library/views';

export const dynamic = 'force-dynamic';

/** GET /api/discover: browse the same published Cowork catalogue as the connector. No workspace content or search terms go to the library. */
export const GET = api(async () => discoveryView(await discoveryCatalog()));
