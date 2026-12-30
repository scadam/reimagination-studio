import { keys } from '../src/lib/data';
import { partitionOf, type User } from '../src/lib/identity/session';
import type { SkillFile, Workshop } from '../src/lib/model';
import { getJson } from '../src/lib/store';

/** The local developer, in whose workspace the sample is built and refreshed (STUDIO_LOCAL=1). */
export const sampleUser: User = { ownerKey: 'local:developer', partition: partitionOf('local:developer'), name: 'Local developer', email: '', local: true };
const user = sampleUser;

/** The sample's worked workshops: the fixture each is frozen into, its evidence and media folder, and its name. */
export const SAMPLE_FIXTURES = [
  { folder: 'seasonal', file: 'seasonal.json', name: 'Range forum decision briefs' },
  { folder: 'recovery', file: 'recovery.json', name: 'Click-and-collect order recovery' },
  { folder: 'invoices', file: 'invoices.json', name: 'Coupa invoice exceptions' },
] as const;

/** One of the local developer's workshops, read from the data folder the sample is built in; throws when it is not there. */
export async function getWorkshop(id: string): Promise<Workshop> {
  const w = await getJson<Workshop>(keys.workshop(user, id));
  if (!w) throw new Error(`Workshop ${id} not found in ${process.env.STUDIO_DATA_DIR}`);
  return w;
}

/** The files of one saved version of a workshop's skill, as the sample freezes them; throws when that version is missing. */
export async function readVersionFiles(wid: string, sid: string, version: number): Promise<SkillFile[]> {
  const v = await getJson<{ files: SkillFile[] }>(keys.skillVersion(user, wid, sid, version));
  if (!v) throw new Error(`Skill ${sid} v${version} not found`);
  return v.files;
}
