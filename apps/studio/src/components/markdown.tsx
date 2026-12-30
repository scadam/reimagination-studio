'use client';

import { Fragment, type ReactNode } from 'react';
import { ownDirection } from './direction';
import { useT } from './i18n';

/** A small, safe Markdown renderer for skill files (headings, lists, tables, code, emphasis, links). */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${i++}`;
    if (t.startsWith('`')) out.push(<code key={k}>{t.slice(1, -1)}</code>);
    else if (t.startsWith('**')) out.push(<strong key={k}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('*')) out.push(<em key={k}>{t.slice(1, -1)}</em>);
    else {
      const lm = /\[([^\]]+)\]\(([^)]+)\)/.exec(t)!;
      out.push(<span key={k} className="text-brand underline decoration-dotted" title={lm[2]}>{lm[1]}</span>);
    }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * A skill's Markdown file as the Skills tab shows it: built as React elements, never raw HTML, with links shown but not followed. Each
 * heading, paragraph, list and table reads in the direction of its own words (right to left for Hebrew and Arabic, whatever the page's
 * language); code and front matter read left to right (globals.css).
 */
export function Markdown({ source }: { source: string }) {
  const { dir } = useT();
  const own = (text: string) => ownDirection(text, dir);
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let n = 0;
  // Front matter shown as a code block.
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) { blocks.push(<pre key="fm" className="!bg-brand-soft/70">{lines.slice(0, end + 1).join('\n')}</pre>); i = end + 1; }
  }
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${n++}`;
    if (/^```/.test(line)) {
      const end = lines.findIndex((l, j) => j > i && /^```/.test(l));
      const stop = end < 0 ? lines.length : end;
      blocks.push(<pre key={key}>{lines.slice(i + 1, stop).join('\n')}</pre>);
      i = stop + 1;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const content = inline(h[2], key);
      blocks.push(level === 1 ? <h1 key={key} dir={own(h[2])}>{content}</h1> : level === 2 ? <h2 key={key} dir={own(h[2])}>{content}</h2> : <h3 key={key} dir={own(h[2])}>{content}</h3>);
      i++;
      continue;
    }
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const rows: string[][] = [];
      let j = i;
      while (j < lines.length && /^\s*\|/.test(lines[j])) { rows.push(lines[j].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())); j++; }
      const [head, , ...body] = rows;
      blocks.push(
        <table key={key} dir={own(rows.flat().join(' '))}><thead><tr>{head.map((c, k) => <th key={k}>{inline(c, `${key}h${k}`)}</th>)}</tr></thead>
          <tbody>{body.map((r, ri) => <tr key={ri}>{r.map((c, k) => <td key={k}>{inline(c, `${key}r${ri}c${k}`)}</td>)}</tr>)}</tbody></table>,
      );
      i = j;
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (/^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
        else items[items.length - 1] += ` ${lines[i].trim()}`;
        i++;
      }
      const list = items.map((it, k) => <li key={k}>{inline(it, `${key}i${k}`)}</li>);
      blocks.push(ordered ? <ol key={key} dir={own(items.join(' '))}>{list}</ol> : <ul key={key} dir={own(items.join(' '))}>{list}</ul>);
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\s*\||\s*([-*]|\d+\.)\s)/.test(lines[i])) { para.push(lines[i]); i++; }
    blocks.push(<p key={key} dir={own(para.join(' '))}>{inline(para.join(' '), key)}</p>);
  }
  return <div className="prose-skill space-y-2">{blocks.map((b, k) => <Fragment key={k}>{b}</Fragment>)}</div>;
}
