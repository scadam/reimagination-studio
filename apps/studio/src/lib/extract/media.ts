/** Audio and video the Studio turns into text, by extension, with the type each keeps as evidence (lib/evidence.ts receiveMedia). */
export const MEDIA_TYPES: Record<string, string> = {
  mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v', webm: 'video/webm', mkv: 'video/x-matroska',
  m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
};

/** The type of an audio or video file from its name, or undefined when it is neither. */
export const mediaType = (name: string): string | undefined => MEDIA_TYPES[name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''];

/**
 * The bounds on a recording: 1 GB a file; sent in parts of 16 MB, each well under the 64 MB request body the middleware buffers and quick
 * to send within the four minutes the front door gives a request; at most two hours of sound; and at most three recordings on their way
 * in or being read on the Studio at once, so their temporary files never fill its disk.
 */
export const MEDIA_LIMITS = { fileBytes: 1024 * 1024 * 1024, partBytes: 16 * 1024 * 1024, seconds: 2 * 60 * 60, atOnce: 3 };
