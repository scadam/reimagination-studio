/** Import sizes the browser needs too (kept apart from the schemas so the page does not load them). */
export const PACK_BYTES = 200 * 1024 * 1024;
/** One upload request: well under the 64 MB request bodies the middleware buffers. */
export const PACK_CHUNK = 16 * 1024 * 1024;
