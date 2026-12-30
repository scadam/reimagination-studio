/**
 * The markup of a promoted skill's movie page, built in the scenario library's own markup from the movie's words, its cards and its
 * file views, then poured into the player's shell (config/scenario-library/movie/shell.html) with the player's style and engine.
 * Every part matches what the library's movies hold, block for block, so the engine draws it exactly as it draws theirs.
 */
import { readFileSync } from 'node:fs';
import { repoPath } from '../env';
import { attr, esc, renderCard } from './movie-cards';
import type { Facts, Script } from './movie-script';
import type { Timeline } from './movie-timeline';

let parts: { shell: string; style: string; engine: string } | undefined;
/** The player's parts as the library's movies hold them, read once from config/scenario-library/movie. */
export function playerParts(): { shell: string; style: string; engine: string } {
  parts ??= {
    shell: readFileSync(repoPath('config', 'scenario-library', 'movie', 'shell.html'), 'utf8'),
    style: readFileSync(repoPath('config', 'scenario-library', 'movie', 'player.css'), 'utf8'),
    engine: readFileSync(repoPath('config', 'scenario-library', 'movie', 'engine.js'), 'utf8'),
  };
  return parts;
}

/** A file's kind as the conversation names it, and the icon the player draws it with. */
export type FileKind = 'excel' | 'word' | 'powerpoint' | 'html' | 'pdf' | 'other';
const ICON: Record<FileKind, string> = { excel: 'f-excel', word: 'f-word', powerpoint: 'f-ppt', html: 'f-html', pdf: 'f-pdf', other: 'f-file' };
const KIND_NAME: Record<FileKind, string> = { excel: 'Excel workbook', word: 'Word document', powerpoint: 'PowerPoint presentation', html: 'HTML file', pdf: 'PDF document', other: 'File' };
/** The kind of a file from its name. */
export const kindOf = (name: string): FileKind => (/\.xlsx?$/i.test(name) ? 'excel' : /\.docx?$/i.test(name) ? 'word' : /\.pptx?$/i.test(name) ? 'powerpoint' : /\.html?$/i.test(name) ? 'html' : /\.pdf$/i.test(name) ? 'pdf' : 'other');
/** The icon of a sample file, as the source previews show it. */
export const sourceIcon = (name: string) => (/^teams[_ ]/i.test(name) ? 'f-teams' : /\.eml$/i.test(name) ? 'f-mail' : /\.csv$/i.test(name) ? 'f-csv' : `${ICON[kindOf(name)]}`);

/** A long name shortened as the library's screens shorten it: its start, three dots and its end. */
export const shorten = (s: string, max: number, head: number, tail: number) => (s.length > max ? `${s.slice(0, head)}...${s.slice(s.length - tail)}` : s);
const stem = (name: string) => name.replace(/\.[^.]+$/, '');

/** One action line of a step (the first of a group has no line above it). */
function act(id: string, text: string, top: boolean, skill = false): string {
  const lines = `${top ? '<i class="ln" style="top:0;height:11px"></i>' : ''}<i class="ln" style="top:27px;height:6px"></i>`;
  const icon = skill ? '<span class="skillic"><svg width="15" height="15" viewBox="0 0 16 16"><use href="#i-sk"/></svg></span>' : '<i class="dot"></i>';
  return `<div class="blk" id="b-${id}"><div class="in" style="padding-bottom:0"><div class="act" style="padding-top:8px">${lines}<span class="ic" style="top:11px">${icon}</span>${text}</div></div></div>`;
}
const summary = (id: string, n: number, skill = false) => `<div class="blk" id="b-${id}"><div class="in" style="padding-bottom:6px"><div class="act sum" style="padding:10px 0 4px 0">${n} items complete<svg class="i s16 chev"><use href="#i-cr"/></svg>${skill ? ' <span class="skillic" style="display:inline-flex;vertical-align:-3px;margin-left:6px"><svg width="15" height="15" viewBox="0 0 16 16"><use href="#i-sk"/></svg></span>' : ''}</div></div></div>`;
const message = (id: string, inner: string, pad = '') => `<div class="blk " id="b-${id}"><div class="in"><div class="amsg"${pad ? ` style="padding-top:${pad}"` : ''}>${inner}</div></div></div>`;
const chip = (name: string) => `<span class="chip"><svg class="f" width="16" height="16" viewBox="0 0 24 24"><use href="#${ICON[kindOf(name)]}"/></svg>${esc(shorten(name, 31, 14, 14))}</span>`;

/** The files the movie shows, in the order the conversation and the workspace list them. */
export type ShownFile = { name: string; kind: FileKind };

/** The conversation: the request, Cowork's first steps, the welcome card, the answer, the four steps, the result card and the close. */
export function conversation(s: Script, f: Facts, welcomeCard: Record<string, unknown>, resultCard: Record<string, unknown>, files: ShownFile[]): string {
  const out: string[] = [
    '<div class="blk " id="b-div1"><div class="in"><div class="divider">Just now</div></div></div>',
    `<div class="blk " id="b-u1"><div class="in"><div class="ubub">${esc(f.prompt)}</div></div></div>`,
    act('a0a', 'Thought process<svg class="i s16 chev"><use href="#i-cr"/></svg>', false),
    act('a0b', `Reviewed custom skill <b>${esc(f.skill)}</b>`, true, true),
    act('a0c', 'Thinking...', true),
    summary('s0', 2, true),
    message('m1', `<p>${esc(s.welcome)}</p>`, '6px'),
    `<div class="blk " id="b-wc"><div class="in">${renderCard(welcomeCard)}</div></div>`,
    `<div class="blk " id="b-u2"><div class="in"><div class="ubub" style="margin-top:6px"><b>${esc(s.question.q)}</b><div class="ans">Use the sample files</div></div></div></div>`,
  ];
  const group = (k: number, first: boolean) => s.acts[k].map((t, i) => act(`a${k + 1}${String.fromCharCode(97 + i)}`, esc(t), !(first && i === 0)));
  out.push(...group(0, true), summary('s1', s.acts[0].length));
  out.push(message('m2', `<p>${esc(s.m2.intro)}</p>${s.m2.bullets.length ? `<ul>${s.m2.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}`));
  out.push(...group(1, true), ...group(2, false), summary('s2', s.acts[1].length + s.acts[2].length));
  out.push(message('m4', `<p>${esc(s.m4)}</p>`));
  out.push(...group(3, true), summary('s3', s.acts[3].length));
  out.push(`<div class="blk " id="b-rc"><div class="in">${renderCard(resultCard)}</div></div>`);
  const open = files.find((x) => x.kind === 'excel') ?? files[0];
  const page = files.find((x) => x.kind === 'html');
  const p2 = open ? `<p>Open ${chip(open.name)} first${open.kind === 'excel' ? ', as it opens on its Summary sheet' : ''}.${page ? ` The web page ${chip(page.name)} is the one to share with your manager.` : ''}</p>` : '';
  out.push(message('mc', `<p>${esc(s.closing[0])}</p>${p2}<p>${esc(s.closing[2])}</p>`, '12px'));
  out.push(`<div class="blk " id="b-fc"><div class="in"><div class="fcards">${files.map((x, i) => `<div class="fcard" id="fc${i}"><div class="ft"><svg class="f" width="28" height="28" viewBox="0 0 24 24"><use href="#${ICON[x.kind]}"/></svg></div><div class="nm"><b>${esc(shorten(stem(x.name), 27, 14, 10))}</b><span>${KIND_NAME[x.kind]}</span></div></div>`).join('')}<div class="fcarr"><svg class="i" ><use href="#i-cr"/></svg></div></div></div></div>`);
  out.push('<div class="blk " id="b-acts"><div class="in"><div class="acts"><svg class="i s16" ><use href="#i-copy"/></svg><svg class="i s16" ><use href="#i-up"/></svg><svg class="i s16" ><use href="#i-down"/></svg></div></div></div>');
  out.push(`<div class="blk " id="b-stat"><div class="in"><div class="status" style="padding-top:12px"><svg width="16" height="16" viewBox="0 0 16 16"><use href="#i-cop"/></svg><span class="sh" id="stattx">${esc(s.status[0])}</span></div></div></div>`);
  return out.join('');
}

/** The question card: where the information comes from. */
export function questionCard(s: Script): string {
  const opt = (n: number, t: string, d: string) => `<div class="opt" id="q${n}"><span class="n">${n}</span><div><div class="ot">${esc(t)}</div><div class="od">${esc(d)}</div></div></div>`;
  return `<div class="qhd"><div><div class="qq">${esc(s.question.q)}</div></div><span class="qx"><svg class="i" ><use href="#i-x"/></svg></span></div>`
    + opt(1, 'Use the sample files', s.question.sample) + opt(2, 'Use files I choose', 'Attach files or a folder, or name a SharePoint or OneDrive folder.') + opt(3, 'Search my Microsoft 365', s.question.search)
    + '<div class="other"><span class="pc"><svg class="i s14" ><use href="#i-pencil"/></svg></span><span class="ph2">Describe another option</span><span class="qbtn skip" id="qbtn"><span id="qbl">Skip</span><svg class="i s16" ><use href="#i-ret"/></svg></span></div>';
}

/** The workspace's four steps. */
export const stepsList = (tasks: string[]) => tasks.map((t, i) => `<div class="st pend" data-st=""><span class="si"></span><span class="tx">${esc(t)}</span>${i < tasks.length - 1 ? '<i class="sl"></i>' : ''}</div>`).join('');

/** The workspace's output files. */
export const outputFiles = (files: ShownFile[]) => files.map((x, i) => `<div class="ofile" id="of${i}"><svg class="f" width="22" height="22" viewBox="0 0 24 24"><use href="#${ICON[x.kind]}"/></svg><div class="on"><b>${esc(shorten(x.name, 22, 10, 9))}</b><span>Updated Just now</span></div><span class="oact"><svg class="i s16" ><use href="#i-dl"/></svg><svg class="i s16" ><use href="#i-dots"/></svg></span></div>`).join('');

/** The source previews that pop up while Cowork reads. */
export const sourcePops = (names: string[]) => names.map((n, i) => `<div class="pop" id="pop${i}"><div class="ph"><svg class="f" width="22" height="22" viewBox="0 0 24 24"><use href="#${sourceIcon(n)}"/></svg><span>${esc(stem(n))}</span></div><div class="pv"><i style="width:62%"></i><i style="width:88%"></i><i style="width:80%"></i><i style="width:92%"></i><i style="width:55%"></i><i style="width:84%"></i><i style="width:70%"></i><i style="width:90%"></i><i style="width:66%"></i></div></div>`).join('');

const BRAND = '<div class="brand"><svg width="38" height="38" viewBox="0 0 22 22"><use href="#ms"/></svg><span class="dv"></span><span>Cowork</span></div>';

/** The title card: who it is for, the request, what the movie shows and the four steps. */
export function titleCard(s: Script, seconds: number): string {
  const t = s.titleCard;
  return `${BRAND}<div class="wrap"><div class="lc"><div class="kick">${esc(t.kick)}</div><h1>${esc(t.h1)}</h1><div class="sub">${esc(t.sub)}</div><div class="pills"><span class="pill">Sample data</span><span class="pill">About ${Math.round(seconds / 10) * 10} seconds</span><span class="pill">Nothing posted or sent</span></div></div>`
    + `<div class="side"><h3>What Cowork does</h3>${t.steps.map((x, i) => `<div class="stp"><span class="n">${i + 1}</span><span>${esc(x)}</span></div>`).join('')}<div class="note">${esc(t.note)}</div></div></div><div class="foot">${esc(t.foot)}</div>`;
}

/** The end card: what Cowork did in three figures, and how to try it. */
export function endCard(s: Script, f: Facts): string {
  const e = s.endCard;
  const tiles = e.tiles.map((x) => `<div class="tile"><div class="t">${esc(x.label)}</div><div class="v${x.accent ? ' accent' : ''}">${esc(x.value)}</div><div class="e">${x.tone ? `<span class="${x.tone}">${esc(x.note)}</span>` : esc(x.note)}</div></div>`).join('');
  return `${BRAND}<div class="wrap"><div class="lc"><div class="kick">What Cowork did</div><h1 style="font-size:66px;line-height:76px">${esc(e.h1)}</h1>${tiles ? `<div class="tiles" style="--tc:${Math.max(1, e.tiles.length)}">${tiles}</div>` : ''}</div>`
    + `<div class="try"><h3>Try it yourself</h3><p>Download the skill and the sample files from this page. Then, in Cowork, ask:</p><div class="pr">${esc(f.prompt)}</div><div class="kpi">KPI it moves: <b>${esc(e.kpi)}</b></div></div></div><div class="foot">${esc(s.titleCard.foot)}</div>`;
}

/** The "What Cowork did" page as the movie embeds it for its iframe: always light, with any closing script tag escaped. */
export function pageSource(html: string, id: string): string {
  const light = html.replace(/(<meta\s+name="color-scheme"\s+content=")light dark(")/i, '$1light$2')
    .replace(/@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)/g, '@media (prefers-color-scheme: dark) and (max-width: 1px)');
  return `<script type="text/plain" id="${id}">${light.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>\n`;
}

/** The iframe pane that shows a web page from its embedded source. */
export const htmlView = (i: number, name: string) => `<div id="v-${i}" class="vk" style="position:absolute;inset:0"><iframe id="pgframe-${i}" class="pg-frame" title="${attr(name)}" data-src="src-${i}"></iframe></div>`;

/** Everything that fills the shell's slots. */
export type PageParts = {
  title: string; description: string; aria: string; avatar: string; topic: string; convo: string; qcard: string; steps: string; outfiles: string;
  skchip: string; pops: string; views: string; titlecard: string; endcard: string; sources: string; defs: string;
};

/** The finished page: the shell with the player's style and engine, the parts and the timeline (plain-text parts are escaped here). */
export function moviePage(p: PageParts, tl: Timeline): string {
  const { shell, style, engine } = playerParts();
  const fmt = (s: number) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const slots: Record<string, string> = {
    ...p, title: esc(p.title), description: attr(p.description), aria: attr(p.aria), avatar: esc(p.avatar), topic: esc(p.topic), skchip: esc(p.skchip),
    style, engine, time: `0:00 / ${fmt(tl.dur)}`, tl: JSON.stringify(tl).replace(/</g, '\\u003c'),
  };
  return shell.replace(/\{\{(\w+)\}\}/g, (m, k: string) => slots[k] ?? m);
}
