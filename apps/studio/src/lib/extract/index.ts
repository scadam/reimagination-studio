import JSZip from 'jszip';
import { fitText } from '../text-fit';
import { ensureSumPrecise, pdfAssets } from './pdfjs';
import { readWorkbook } from './workbook';

/** What could be read from an uploaded file. Bounded everywhere: uploads are untrusted. */
export type Extracted = {
  text: string;
  status: 'read' | 'partial' | 'unreadable';
  message?: string;
  images: { name: string; mimeType: string; bytes: Buffer }[];
};

/**
 * The bounds on reading one upload: its size, the characters of text kept, an archive's parts and expanded size (so a zip bomb is
 * refused), each picture's size and how many are taken, and the rows read from each sheet. Sizes are in bytes.
 */
export const LIMITS = {
  fileBytes: 25 * 1024 * 1024,
  textChars: 600_000,
  archiveEntries: 3000,
  archiveBytes: 200 * 1024 * 1024,
  imageBytes: 4 * 1024 * 1024,
  imagesPerFile: 12,
  rowsPerSheet: 4000,
};

const IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const TEXT_EXT = new Set(['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'xml', 'yaml', 'yml', 'log', 'vtt', 'srt', 'eml']);

/** A file name's extension in lower case, without the dot; empty when it has none. */
export const extOf = (name: string) => (name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '');

function decode(value: string): string {
  return value
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

const tidy = (text: string) => text.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\u0000/g, '').trim();

const TOO_BIG = 'The archive expands beyond the size limit.';
/** Opens an Office file or other zip, refusing one with more than 3,000 parts or that expands beyond 200 MB. Its parts are read as text or as a Buffer. */
export async function openZip(bytes: Buffer): Promise<JSZip> {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: false });
  const entries = Object.values(zip.files);
  if (entries.length > LIMITS.archiveEntries) throw new Error('The archive has too many parts.');
  let total = 0;
  for (const entry of entries) {
    total += (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    if (total > LIMITS.archiveBytes) throw new Error(TOO_BIG);
  }
  // A zip can lie about its sizes, so what its parts really expand to is counted as they are read.
  let left = LIMITS.archiveBytes;
  for (const entry of entries) {
    const expand = () => new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const stream = (entry as unknown as { internalStream(type: 'nodebuffer'): JSZip.JSZipStreamHelper<Buffer> }).internalStream('nodebuffer');
      stream.on('data', (chunk) => {
        left -= chunk.length;
        if (left < 0) { stream.pause(); reject(new Error(TOO_BIG)); } else chunks.push(chunk);
      }).on('error', reject).on('end', () => resolve(Buffer.concat(chunks))).resume();
    });
    entry.async = (async (type: string) => {
      const out = await expand();
      return type === 'nodebuffer' ? out : out.toString('utf8');
    }) as typeof entry.async;
  }
  return zip;
}

const read = async (zip: JSZip, name: string) => (zip.file(name) ? zip.file(name)!.async('string') : '');

function wordXmlToText(xml: string): string {
  return decode(xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:tc>/g, '\t')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, ''));
}

function drawingXmlToText(xml: string): string {
  return decode(xml.replace(/<a:br\/>/g, '\n').replace(/<\/a:p>/g, '\n').replace(/<\/a:tc>/g, '\t').replace(/<\/a:tr>/g, '\n').replace(/<[^>]+>/g, ''));
}

async function mediaImages(zip: JSZip, folder: string): Promise<Extracted['images']> {
  const images: Extracted['images'] = [];
  for (const name of Object.keys(zip.files).filter((n) => n.startsWith(folder)).sort()) {
    const mime = IMAGE_TYPES[extOf(name)];
    if (!mime) continue;
    const size = (zip.files[name] as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    if (size < 8 * 1024 || size > LIMITS.imageBytes) continue; // skip icons/bullets and oversized media
    images.push({ name: name.split('/').pop()!, mimeType: mime, bytes: await zip.file(name)!.async('nodebuffer') });
    if (images.length >= LIMITS.imagesPerFile) break;
  }
  return images;
}

async function docx(bytes: Buffer): Promise<Extracted> {
  const zip = await openZip(bytes);
  const parts = Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/.test(n));
  parts.sort((a, b) => (a === 'word/document.xml' ? -1 : b === 'word/document.xml' ? 1 : a.localeCompare(b)));
  const texts = await Promise.all(parts.map(async (p) => {
    const t = wordXmlToText(await read(zip, p));
    return p === 'word/document.xml' ? t : t.trim() ? `[${p.replace(/^word\/|\.xml$/g, '')}]\n${t}` : '';
  }));
  return { text: tidy(texts.filter(Boolean).join('\n\n')), status: 'read', images: await mediaImages(zip, 'word/media/') };
}

async function pptx(bytes: Buffer): Promise<Extracted> {
  const zip = await openZip(bytes);
  const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)![1]) - Number(b.match(/(\d+)\.xml$/)![1]));
  const out: string[] = [];
  for (const [i, slide] of slides.entries()) {
    const n = slide.match(/(\d+)\.xml$/)![1];
    const body = drawingXmlToText(await read(zip, slide)).trim();
    const notes = drawingXmlToText(await read(zip, `ppt/notesSlides/notesSlide${n}.xml`)).replace(/^\s*\d+\s*$/m, '').trim();
    out.push(`--- Slide ${i + 1} ---\n${body}${notes ? `\n[Notes] ${notes}` : ''}`);
  }
  return { text: tidy(out.join('\n\n')), status: 'read', images: await mediaImages(zip, 'ppt/media/') };
}

async function xlsx(bytes: Buffer): Promise<Extracted> {
  // Room is left for the structure and formulas, which come first and cover every row.
  const { text, partial } = await readWorkbook(await openZip(bytes), { rowsPerSheet: LIMITS.rowsPerSheet, chars: LIMITS.textChars - 2_000 });
  return { text: tidy(text), status: partial ? 'partial' : 'read', message: partial ? 'The largest sheets were read in part (their first rows); the structure and the formulas cover every row.' : undefined, images: [] };
}

async function pdf(bytes: Buffer): Promise<Extracted> {
  ensureSumPrecise();
  const { extractText, getDocumentProxy } = await import('unpdf');
  const doc = await getDocumentProxy(new Uint8Array(bytes), pdfAssets());
  const { text } = await extractText(doc, { mergePages: false });
  const pages = (Array.isArray(text) ? text : [text]).map((t, i) => `--- Page ${i + 1} ---\n${t}`);
  const joined = tidy(pages.join('\n\n'));
  const words = joined.replace(/--- Page \d+ ---/g, '').trim().length;
  return words < 40
    ? { text: joined, status: 'unreadable', message: 'No text layer (scanned PDF?). Upload a text version or images of the pages.', images: [] }
    : { text: joined, status: 'read', images: [] };
}

function html(text: string): string {
  return decode(text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, ''));
}

/**
 * Reads the text and pictures of an uploaded file by its extension: Word, PowerPoint, Excel, PDF, HTML, plain text or an image. A file
 * it cannot read comes back unreadable, with a reason the person can act on (too large, a legacy format, encrypted, no text layer).
 */
export async function extract(name: string, bytes: Buffer): Promise<Extracted> {
  const ext = extOf(name);
  if (bytes.length > LIMITS.fileBytes) return { text: '', status: 'unreadable', message: 'Larger than 25 MB.', images: [] };
  try {
    let result: Extracted;
    if (ext === 'docx' || ext === 'docm') result = await docx(bytes);
    else if (ext === 'pptx' || ext === 'ppsx' || ext === 'pptm') result = await pptx(bytes);
    else if (ext === 'xlsx' || ext === 'xlsm') result = await xlsx(bytes);
    else if (ext === 'pdf') result = await pdf(bytes);
    else if (ext === 'html' || ext === 'htm') result = { text: tidy(html(bytes.toString('utf8'))), status: 'read', images: [] };
    else if (TEXT_EXT.has(ext)) result = { text: tidy(bytes.toString('utf8')), status: 'read', images: [] };
    else if (IMAGE_TYPES[ext]) {
      return bytes.length > LIMITS.imageBytes
        ? { text: '', status: 'unreadable', message: 'Image larger than 4 MB.', images: [] }
        : { text: '', status: 'read', images: [{ name, mimeType: IMAGE_TYPES[ext], bytes }] };
    } else if (['doc', 'ppt', 'xls'].includes(ext)) {
      return { text: '', status: 'unreadable', message: 'Legacy Office format. Save as .docx, .pptx or .xlsx.', images: [] };
    } else return { text: '', status: 'unreadable', message: 'Unsupported file type.', images: [] };
    if (result.text.length > LIMITS.textChars) {
      result = { ...result, text: result.text.slice(0, LIMITS.textChars), status: 'partial', message: `Only the first ${LIMITS.textChars.toLocaleString()} characters are used.` };
    }
    if (!result.text && !result.images.length && result.status === 'read') result = { ...result, status: 'unreadable', message: 'No readable content.' };
    return result;
  } catch (error) {
    // Encrypted Office files (a sensitivity label or a password) are compound files rather than zips.
    const sealed = ['docx', 'docm', 'xlsx', 'xlsm', 'pptx', 'pptm', 'ppsx'].includes(ext) && bytes.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
    const message = sealed
      ? 'Encrypted by a sensitivity label or a password. Save a copy without encryption and upload that.'
      : /encrypt|password|EncryptedPackage|Corrupted zip|end of central directory/i.test(String((error as Error).message))
        ? 'Could not open the file (password-protected or damaged). Save an unprotected copy.'
        : `Could not read the file: ${fitText((error as Error).message, 160)}`;
    return { text: '', status: 'unreadable', message, images: [] };
  }
}
