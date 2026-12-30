import JSZip from 'jszip';
import { tFor } from '../i18n/catalogs';
import type { Locale } from '../i18n/locales';
import type { DemoBlock, DemoDocument, DemoKit, DemoSheet } from '../model';
import { makeDocx } from '../office/docx';
import { makeXlsx } from '../office/xlsx';

/**
 * The demonstration documents, written from the demo design on the Studio's server: the files the demo's prompts name, ready to add to a
 * Cowork task. Every file says, once, that its content is synthetic (a CSV holds only its data, so its zip and the tab say it).
 */

/** A demonstration document made into a file: its name as the prompts give it, its content type and its bytes. */
export type RenderedDocument = { file: string; mime: string; bytes: Buffer };
const MIME: Record<DemoDocument['kind'], string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8', md: 'text/markdown; charset=utf-8', eml: 'message/rfc822',
};

/** **bold** marks are kept for Word and Markdown; plain text drops them. */
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1');

function markdown(title: string, blocks: DemoBlock[], notice: string): string {
  const cell = (s: string) => plain(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const out = [`# ${title}`, ''];
  for (const b of blocks) {
    if (b.kind === 'heading') out.push(`${'#'.repeat(Math.min(4, (b.level ?? 1) + 1))} ${plain(b.text)}`, '');
    else if (b.kind === 'paragraph') out.push(b.text, '');
    else if (b.kind === 'bullets') out.push(...b.items.map((i) => `- ${i}`), '');
    else out.push(`| ${b.columns.map(cell).join(' | ')} |`, `| ${b.columns.map(() => '---').join(' | ')} |`, ...b.rows.map((r) => `| ${b.columns.map((_, i) => cell(r[i] ?? '')).join(' | ')} |`), '');
  }
  out.push(`*${notice}*`, '');
  return out.join('\n');
}

function text(blocks: DemoBlock[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    if (b.kind === 'heading') out.push(plain(b.text).toUpperCase(), '');
    else if (b.kind === 'paragraph') out.push(plain(b.text), '');
    else if (b.kind === 'bullets') out.push(...b.items.map((i) => `- ${plain(i)}`), '');
    else out.push(b.columns.join(' | '), ...b.rows.map((r) => b.columns.map((_, i) => plain(r[i] ?? '')).join(' | ')), '');
  }
  return out.join('\r\n');
}

/** An RFC 2047 encoded word for a header that is not plain ASCII. */
const header = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`);
/** "Head of FP&A <fpa@example.com>" with the display name encoded when it needs to be. */
function mailbox(s: string): string {
  const m = /^(.*?)\s*<([^<>\s]+@[^<>\s]+)>\s*$/.exec(s.trim());
  return m ? `${m[1] ? `${header(m[1].replace(/"/g, ''))} ` : ''}<${m[2]}>` : header(s);
}

function email(d: DemoDocument, notice: string, date: Date): string {
  const mail = d.mail ?? { from: 'Operations lead <ops.lead@example.com>', to: 'Team <team@example.com>', subject: d.title };
  const body = Buffer.from(`${text(d.blocks ?? [])}\r\n--\r\n${notice}\r\n`, 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n');
  return [
    `From: ${mailbox(mail.from)}`, `To: ${mail.to.split(/[,;]/).map(mailbox).join(', ')}`, `Subject: ${header(mail.subject)}`,
    `Date: ${date.toUTCString().replace('GMT', '+0000')}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64',
    '', body, '',
  ].join('\r\n');
}

const csvCell = (v: string | number | null) => {
  const s = v === null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function csv(sheet: DemoSheet | undefined): string {
  if (!sheet) return '';
  // A byte-order mark, so that Excel opens the file as UTF-8.
  return `\uFEFF${[sheet.columns, ...sheet.rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

/** One document as a file. */
export async function renderDocument(d: DemoDocument, locale: Locale, customer: string, date = new Date()): Promise<RenderedDocument> {
  const notice = tFor(locale)('kit.notice', { customer });
  let bytes: Buffer;
  if (d.kind === 'docx') {
    bytes = await makeDocx({ title: d.title, blocks: (d.blocks ?? []).map((b) => b), language: locale, author: 'Reimagination Studio', footer: notice });
  } else if (d.kind === 'xlsx') {
    const sheets = (d.sheets ?? []).map((s) => ({ name: s.name, columns: s.columns, rows: s.rows }));
    bytes = await makeXlsx({ title: d.title, author: 'Reimagination Studio', language: locale, sheets: [...sheets, { name: tFor(locale)('kit.aboutSheet'), columns: [tFor(locale)('kit.aboutSheet')], rows: [[notice]] }] });
  } else if (d.kind === 'csv') {
    bytes = Buffer.from(csv(d.sheets?.[0]), 'utf8');
  } else if (d.kind === 'md') {
    bytes = Buffer.from(markdown(d.title, d.blocks ?? [], notice), 'utf8');
  } else {
    bytes = Buffer.from(email(d, notice, date), 'utf8');
  }
  return { file: d.file, mime: MIME[d.kind], bytes };
}

/** Every document of the design in one zip, named as the prompts name them; nothing else, so the whole zip can go into a Cowork task. */
export async function documentsZip(kit: Pick<DemoKit, 'documents' | 'locale'>, customer: string): Promise<Buffer> {
  const zip = new JSZip();
  // A fixed date, so the same design gives the same bytes.
  const date = new Date('2026-01-05T09:30:00Z');
  for (const d of kit.documents) {
    const r = await renderDocument(d, kit.locale, customer, date);
    zip.file(r.file, r.bytes, { date });
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
