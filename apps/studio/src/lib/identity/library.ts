import type { User } from './session';

/**
 * The scenario library's own space: its workshops, skills, demo servers and artifacts live under a partition of their own, so every
 * service that works on a person's workshop works on a library one unchanged. It is not a person: no one signs in as it, and the
 * usage report skips it.
 */
export const LIBRARY_PARTITION = 'library';
/** The library as a User for the data services, which the Studio works in on a person's behalf; no sign-in ever resolves to it. */
export const LIBRARY_USER: User = { ownerKey: LIBRARY_PARTITION, partition: LIBRARY_PARTITION, name: 'Scenario library', email: '', local: false };

/** A person's space, named by its partition, for work a curator does on a colleague's workshop (publishing it). */
export const spaceOf = (partition: string): User => ({ ownerKey: `partition:${partition}`, partition, name: '', email: '', local: false });
