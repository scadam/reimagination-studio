/**
 * A small XML reader for the parts of Office files the movie draws (workbooks, documents, charts, decks): elements with their
 * attributes and children, matched by local name so a part's namespace prefixes do not matter. Office files from the output kit
 * are well formed; anything that is not is read as far as it goes, never thrown on.
 */

/** An element: its qualified name, its attributes and its children (elements and text). */
export type XNode = { name: string; attrs: Record<string, string>; kids: (XNode | string)[] };

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
/** Text with its character and entity references read. */
export const decodeXml = (s: string) => s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e: string) => {
  if (e[0] === '#') {
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
  }
  return ENTITIES[e] ?? m;
});

/** The local part of a qualified name ("w:p" is "p"). */
const local = (name: string) => name.slice(name.indexOf(':') + 1);

/** Reads an XML document into its root element (an empty element when there is none). */
export function parseXml(xml: string): XNode {
  const root: XNode = { name: '#root', attrs: {}, kids: [] };
  const stack: XNode[] = [root];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.kids.push(m[1]);
    else if (m[2] !== undefined) { if (stack.length > 1) stack.pop(); }
    else if (m[3] !== undefined) {
      const attrs: Record<string, string> = {};
      for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decodeXml(a[2] ?? a[3] ?? '');
      const el: XNode = { name: m[3], attrs, kids: [] };
      top.kids.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[6] !== undefined) top.kids.push(decodeXml(m[6]));
  }
  return root.kids.find((k): k is XNode => typeof k !== 'string') ?? { name: '#empty', attrs: {}, kids: [] };
}

/** The element children of a node, all of them or those with a local name. */
export function kids(node: XNode | undefined, name?: string): XNode[] {
  if (!node) return [];
  return node.kids.filter((k): k is XNode => typeof k !== 'string' && (!name || local(k.name) === name));
}
/** The first element child with a local name. */
export const kid = (node: XNode | undefined, name: string): XNode | undefined => kids(node, name)[0];
/** The first element at the end of a path of local names ("rPr/sz"). */
export function at(node: XNode | undefined, path: string): XNode | undefined {
  let cur = node;
  for (const step of path.split('/')) cur = kid(cur, step);
  return cur;
}
/** Every descendant with a local name, in document order. */
export function all(node: XNode | undefined, name: string, out: XNode[] = []): XNode[] {
  if (!node) return out;
  for (const k of node.kids) {
    if (typeof k === 'string') continue;
    if (local(k.name) === name) out.push(k);
    all(k, name, out);
  }
  return out;
}
/** An attribute by its local name (w:val is "val"). */
export function attrOf(node: XNode | undefined, name: string): string | undefined {
  if (!node) return undefined;
  if (name in node.attrs) return node.attrs[name];
  for (const [k, v] of Object.entries(node.attrs)) if (local(k) === name) return v;
  return undefined;
}
/** The text inside a node, all of it. */
export function textOf(node: XNode | undefined): string {
  if (!node) return '';
  return node.kids.map((k) => (typeof k === 'string' ? k : textOf(k))).join('');
}
/** The local name of an element. */
export const nameOf = (node: XNode) => local(node.name);
