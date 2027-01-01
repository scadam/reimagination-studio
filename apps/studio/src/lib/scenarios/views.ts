/**
 * The name of the reference file a demo built from the Cowork scenarios carries in its workshop's evidence, so that the workshop pack
 * (lib/pack) can find the scenario a workshop rests on again. The scenarios app and its tools read the live scenario library
 * (lib/scenario-library/views.ts); a skill made for one of these scenarios keeps the scenario's file name.
 */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** The name of the reference-scenario evidence file a demo built from the scenario carries (so a workshop's scenario can be found again). */
export const referenceFileName = (s: { work: string }) => `Reference scenario - ${slug(s.work)}.md`;

/** A reference supplied by the library, not the organisation's own evidence. */
export const isReferenceEvidence = (name: string) => /^Reference scenario - .+\.md$/i.test(name.trim());