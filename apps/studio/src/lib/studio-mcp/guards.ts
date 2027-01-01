// Server-side checks on every file the connector uploads, before it reaches the evidence pipeline. The Studio runs on a demonstration
// subscription, so uploads must be unencrypted and classified General, Non-Business or Public. The pipeline then reads the file with the
// same size, archive and text limits as an upload from the browser (lib/extract).
import { contactDetails } from '../export/scenario';
import { extract, extOf, openZip } from '../extract';
import { logoBytes } from '../forge/approved';

/** The evidence file types the connector accepts, by extension, with the MIME type of each. */
export const UPLOAD_TYPES: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  pdf: 'application/pdf', md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', json: 'application/json', eml: 'message/rfc822',
};

const CFB = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const INJECTION = [
  /ignore (all |any )?(previous|prior|above) instructions/i, /disregard (the )?(system|previous) (prompt|instructions)/i,
  /you are now (in )?developer mode/i, /reveal (your|the) system prompt/i,
];

/** The verdict on one upload: accepted, with its type and whether it carries a sensitivity label, or refused with the reason. */
export type Inspection = { ok: boolean; reason?: string; mime?: string; label_present?: boolean };

/**
 * Checks one uploaded file before it reaches the evidence pipeline: an accepted type, not empty, within the size; an Office file or PDF
 * that is valid and not encrypted; a text file with no instructions aimed at an AI system (quarantined), and JSON that parses.
 */
export async function inspectUpload(buf: Buffer, fileName: string, maxBytes: number): Promise<Inspection> {
  const ext = extOf(fileName);
  const mime = UPLOAD_TYPES[ext];
  if (!mime) return { ok: false, reason: `File type .${ext} is not accepted.` };
  if (buf.length === 0) return { ok: false, reason: 'The file is empty.' };
  if (buf.length > maxBytes) return { ok: false, reason: `The file is larger than ${Math.round(maxBytes / 1048576)} MB.` };
  if (mime.startsWith('image/')) {
    try { await logoBytes(fileName, buf); }
    catch { return { ok: false, reason: 'Use a single, readable PNG, JPEG or WebP image of at most 16 megapixels.' }; }
    return { ok: true, mime };
  }
  if (['docx', 'xlsx', 'pptx'].includes(ext)) {
    if (buf.subarray(0, 8).equals(CFB)) return { ok: false, reason: 'The file is encrypted (for example by a sensitivity label). Upload an unencrypted copy.' };
    if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) return { ok: false, reason: 'The file is not a valid Office document.' };
    try {
      const zip = await openZip(buf);
      const custom = zip.file('docProps/custom.xml');
      const label = Boolean(zip.file('docMetadata/LabelInfo.xml')) || Boolean(custom && (await custom.async('string')).includes('MSIP_Label_'));
      return { ok: true, mime, label_present: label };
    } catch (error) {
      return { ok: false, reason: /too many parts|expands beyond/.test((error as Error).message) ? (error as Error).message : 'The file is not a valid Office document.' };
    }
  }
  if (ext === 'pdf') {
    if (!buf.subarray(0, 5).toString('latin1').startsWith('%PDF')) return { ok: false, reason: 'The file is not a valid PDF.' };
    if (buf.toString('latin1').includes('/Encrypt')) return { ok: false, reason: 'The PDF is encrypted.' };
    return { ok: true, mime };
  }
  const text = buf.toString('utf8');
  if (INJECTION.some((r) => r.test(text))) return { ok: false, reason: 'The file contains text that looks like instructions to an AI system; it was quarantined.' };
  if (ext === 'json') { try { JSON.parse(text); } catch { return { ok: false, reason: 'The JSON file is not valid.' }; } }
  return { ok: true, mime };
}

/** Task canvases and workshop summaries come from real organisation meetings: they name roles, never people. */
export const MEETING_KINDS = ['task_canvas', 'workshop_summary'];

/** What the pipeline reads from a meeting file, scanned for contact details. Undefined when there are none. */
export async function meetingFileProblem(buf: Buffer, fileName: string): Promise<string | undefined> {
  const text = (await extract(fileName, buf).catch(() => ({ text: '' }))).text;
  return contactDetails(text);
}

export { contactDetails };
