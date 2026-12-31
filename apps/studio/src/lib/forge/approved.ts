import { keys } from '../data';
import { loadSharp } from '../deck/sharp';
import { contactDetails } from '../export/contacts';
import { extOf, openZip } from '../extract';
import type { User } from '../identity/session';
import type { SkillFile, Workshop } from '../model';
import { store } from '../store';
import { assetPath, encodeAsset } from './assets';

const ROOTS: Record<string, string> = { docx: 'word/document.xml', xlsx: 'xl/workbook.xml', pptx: 'ppt/presentation.xml' };
const MB = 1024 * 1024;

/** Decode only the named raster format. Re-encoding leaves the uploaded metadata behind. */
export async function logoBytes(name: string, bytes: Buffer) {
  const sharp = await loadSharp();
  const image = sharp(bytes, { limitInputPixels: 16_000_000 });
  const info = await image.metadata();
  const ext = extOf(name);
  if (!['jpg', 'jpeg', 'png', 'webp'].includes(ext) || info.format !== (ext === 'jpg' ? 'jpeg' : ext) || (info.pages ?? 1) !== 1) {
    throw new Error(`${name}: use a single PNG, JPEG or WebP logo.`);
  }
  return image.rotate().toBuffer();
}

/** Only a person can establish that a template is blank and approved. Reject unsuitable Office packages rather than altering their meaning. */
async function templateBytes(name: string, bytes: Buffer) {
  const root = ROOTS[extOf(name)];
  if (!root) throw new Error(`${name}: use an approved blank .docx, .xlsx or .pptx template.`);
  const zip = await openZip(bytes);
  if (!zip.file(root) || !zip.file('[Content_Types].xml') || !zip.file('_rels/.rels')) throw new Error(`${name}: not a valid Office template.`);
  for (const part of Object.values(zip.files)) {
    if (part.dir) continue;
    if (/(?:^|\/)(?:embeddings|activeX|externalLinks|customXml|customUI|pivotCache|threadedComments|docMetadata|_xmlsignatures)\/|(?:vbaProject|comments?\d*|connections|custom|people|persons?)\.|\.bin$/i.test(part.name)) {
      throw new Error(`${name}: supply a clean template without embedded content, comments, custom metadata or external data.`);
    }
    if (!/\.(xml|rels)$/i.test(part.name)) continue;
    const xml = await part.async('string');
    if (/macroEnabled|TargetMode\s*=\s*["']External|state\s*=\s*["'](?:very)?hidden|<w:(?:del|ins)\b|<[^>]*:oleObject\b/i.test(xml)) {
      throw new Error(`${name}: remove active content, external links, hidden sheets or tracked changes before packaging.`);
    }
    if (/^docProps\/core\.xml$/i.test(part.name) && /<(?:dc:creator|cp:lastModifiedBy)[^>]*>\s*[^<\s]/i.test(xml)) {
      throw new Error(`${name}: remove author metadata before sharing the template.`);
    }
    if (contactDetails(xml.replace(/<[^>]+>/g, ' '))) throw new Error(`${name}: remove contact details before packaging.`);
  }
  return bytes;
}

export async function checkedAsset(name: string, bytes: Buffer, purpose: 'logo' | 'template') {
  if (!bytes.length || bytes.length > 5 * MB) throw new Error(`${name}: assets must be non-empty and at most 5 MB.`);
  const value = await (purpose === 'logo' ? logoBytes(name, bytes) : templateBytes(name, bytes));
  if (value.length > 5 * MB) throw new Error(`${name} is larger than the 5 MB limit for a skill file.`);
  return value;
}

/** Purpose describes evidence; the separate, per-forge ID list grants permission to include a specific file. */
export async function approvedAssets(user: User, w: Workshop, ids: string[] = []): Promise<SkillFile[]> {
  if (!Array.isArray(ids) || ids.length > 5 || new Set(ids).size !== ids.length) throw new Error('Choose up to five distinct approved assets for one skill.');
  const files: SkillFile[] = [];
  let total = 0;
  for (const id of ids) {
    const e = w.evidence.find((x) => x.id === id);
    if (!e || (e.purpose !== 'logo' && e.purpose !== 'template')) throw new Error('Choose only a logo or blank template from Evidence in this workshop.');
    if (e.size > 5 * MB || e.seconds !== undefined) throw new Error(`${e.name}: not a supported asset of at most 5 MB.`);
    const original = await store().getBytes(keys.evidence(user, w.id, e.id, 'original'));
    if (!original) throw new Error(`${e.name}: the original file is unavailable.`);
    const bytes = await checkedAsset(e.name, original, e.purpose);
    total += bytes.length;
    if (total > 10 * MB) throw new Error('The selected files exceed the 10 MB skill limit.');
    const path = assetPath(`${e.purpose}-${e.name}`);
    if (extOf(path) !== extOf(e.name) || files.some((f) => f.path.toLowerCase() === path.toLowerCase())) throw new Error(`${e.name}: use shorter, distinct asset names.`);
    files.push({ path, body: encodeAsset(path, bytes) });
  }
  return files;
}
