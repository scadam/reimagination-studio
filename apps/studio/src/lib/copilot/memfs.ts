import type { PermissionHandler, SessionFsProvider } from '@github/copilot-sdk';
import { SESSION_STATE_PATH } from './client';

type Entry = { name: string; type: 'file' | 'directory' };
const enoent = (p: string) => Object.assign(new Error(`ENOENT: no such file or directory, '${p}'`), { code: 'ENOENT' });

/** The runtime's own file tools a run with a package folder gets; MemoryFolder keeps them inside it (view may also read the guide). */
export const NATIVE_FILE_TOOLS = ['view', 'create', 'edit', 'apply_patch'] as const;

/** The most one package folder may hold: files and folders, and characters of text in all. */
const MAX_ENTRIES = 400;
const MAX_CHARS = 40_000_000;

/**
 * An in-memory folder served to the Copilot runtime's own file tools (view/create/edit/
 * apply_patch). Nothing touches the server disk: the package lives in `files`, and a
 * read-only `guide/` folder can carry reference material the model may view.
 */
export class MemoryFolder {
  readonly files = new Map<string, string>();
  readonly guide = new Map<string, string>();
  private readonly dirs = new Set<string>();
  private readonly state = new Map<string, string>();
  private readonly stateDirs = new Set<string>([SESSION_STATE_PATH]);
  private readonly windows: boolean;
  private readonly rootText: string;
  private readonly rootKey: string;
  writes = 0;
  onWrite?: (path: string) => void;

  constructor(readonly root: string, readonly folder: string, conventions: 'windows' | 'posix', initial: Iterable<[string, string]> = []) {
    this.windows = conventions === 'windows';
    const canonical = this.canonical(root);
    if (!canonical) throw new Error('Invalid session root.');
    this.rootText = canonical.text;
    this.rootKey = canonical.key;
    for (const [path, body] of initial) this.files.set(path, body);
  }

  /** Folders that exist from the start (the file tools will not create a file whose parent folder is missing). */
  addFolders(names: Iterable<string>): void {
    for (const name of names) {
      const parts = name.split('/').filter(Boolean);
      for (let i = 1; i <= parts.length; i++) this.dirs.add(parts.slice(0, i).join('/'));
    }
  }

  /** Absolute path of the package folder, in the platform's own separator style. */
  get packagePath(): string {
    const text = `${this.rootText}/${this.folder}`;
    return this.windows ? text.replace(/\//g, '\\') : text;
  }

  get guidePath(): string {
    const text = `${this.rootText}/guide`;
    return this.windows ? text.replace(/\//g, '\\') : text;
  }

  private canonical(raw: unknown): { text: string; key: string } | undefined {
    if (typeof raw !== 'string' || !raw || raw.length > 4096 || raw.includes('\0')) return undefined;
    let text = this.windows ? raw.replace(/\\/g, '/') : raw;
    text = text.replace(/\/{2,}/g, '/');
    if (text.length > 1 && text.endsWith('/')) text = text.slice(0, -1);
    const absolute = this.windows ? /^[A-Za-z]:\//.test(text) : text.startsWith('/');
    if (!absolute || text.split('/').some((p) => p === '.' || p === '..')) return undefined;
    return { text, key: this.windows ? text.toLowerCase() : text };
  }

  /** Classify an absolute (or root-relative) path. */
  locate(raw: unknown): { kind: 'state'; path: string } | { kind: 'root' } | { kind: 'package'; rel: string } | { kind: 'guide'; rel: string } | { kind: 'outside' } {
    if (typeof raw !== 'string') return { kind: 'outside' };
    const slashed = this.windows ? raw.replace(/\\/g, '/') : raw;
    if (slashed === SESSION_STATE_PATH || slashed.startsWith(`${SESSION_STATE_PATH}/`)) {
      const path = slashed.replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1');
      return path.split('/').some((p) => p === '..') ? { kind: 'outside' } : { kind: 'state', path };
    }
    const absolute = this.windows ? /^[A-Za-z]:[\\/]/.test(raw) : raw.startsWith('/');
    const path = this.canonical(absolute ? raw : `${this.rootText}/${slashed}`);
    if (!path) return { kind: 'outside' };
    if (path.key === this.rootKey) return { kind: 'root' };
    for (const [kind, name] of [['package', this.folder], ['guide', 'guide']] as const) {
      const base = `${this.rootKey}/${this.windows ? name.toLowerCase() : name}`;
      if (path.key === base) return { kind, rel: '' };
      if (path.key.startsWith(`${base}/`)) return { kind, rel: path.text.slice(this.rootText.length + name.length + 2) };
    }
    return { kind: 'outside' };
  }

  private isDir(map: Map<string, string>, rel: string, dirs?: Set<string>): boolean {
    if (rel === '') return true;
    if (dirs?.has(rel)) return true;
    return [...map.keys()].some((p) => p.startsWith(`${rel}/`));
  }

  private listing(map: Map<string, string>, rel: string, dirs?: Set<string>): Entry[] {
    const prefix = rel ? `${rel}/` : '';
    const found = new Map<string, Entry['type']>();
    for (const p of [...map.keys(), ...[...(dirs ?? [])].map((d) => `${d}/`)]) {
      if (!p.startsWith(prefix)) continue;
      const [head, ...rest] = p.slice(prefix.length).split('/');
      if (head) found.set(head, rest.length ? 'directory' : 'file');
    }
    return [...found].sort(([a], [b]) => a.localeCompare(b)).map(([name, type]) => ({ name, type }));
  }

  private write(rel: string, content: string): void {
    if (!rel || rel.length > 240 || !/^[A-Za-z0-9 ._\-/()!]+$/.test(rel) || rel.split('/').some((p) => !p || p.startsWith('.'))) {
      throw new Error(`Path not allowed in the package: ${rel}`);
    }
    if (Buffer.byteLength(content, 'utf8') > 4 * 1024 * 1024) throw new Error('File too large (4 MB limit for authored text).');
    if (!this.files.has(rel) && this.files.size + this.dirs.size >= MAX_ENTRIES) throw new Error(`The package may hold at most ${MAX_ENTRIES} files.`);
    let held = content.length;
    for (const [path, body] of this.files) if (path !== rel) held += body.length;
    if (held > MAX_CHARS) throw new Error('The package is too large (40 MB limit in all).');
    if ([...this.files.keys()].some((p) => p.startsWith(`${rel}/`)) || this.dirs.has(rel)) {
      if (content === '') { this.dirs.add(rel); return; }
      throw new Error(`${rel} is a folder.`);
    }
    // An empty "file" created where a folder was meant is a folder.
    const parts = rel.split('/');
    for (let i = 1; i < parts.length; i++) {
      const parent = parts.slice(0, i).join('/');
      if (this.files.has(parent)) {
        if (this.files.get(parent) === '') { this.files.delete(parent); this.dirs.add(parent); }
        else throw new Error(`${parent} is a file, not a folder.`);
      }
    }
    if (content === '' && !/\.[A-Za-z0-9]+$/.test(rel)) { this.dirs.add(rel); return; }
    this.files.set(rel, content.replace(/\r\n/g, '\n'));
    this.writes++;
    this.onWrite?.(rel);
  }

  readonly provider: SessionFsProvider = {
    readFile: async (p) => {
      const t = this.locate(p);
      if (t.kind === 'state') { const v = this.state.get(t.path); if (v === undefined) throw enoent(t.path); return v; }
      if (t.kind === 'package' && this.files.has(t.rel)) return this.files.get(t.rel)!;
      if (t.kind === 'guide' && this.guide.has(t.rel)) return this.guide.get(t.rel)!;
      throw enoent(String(p));
    },
    writeFile: async (p, content) => {
      const t = this.locate(p);
      if (t.kind === 'state') { this.state.set(t.path, content); return; }
      if (t.kind !== 'package') throw new Error('Only the package folder is writable.');
      this.write(t.rel, content);
    },
    appendFile: async (p, content) => {
      const t = this.locate(p);
      if (t.kind === 'state') { this.state.set(t.path, (this.state.get(t.path) ?? '') + content); return; }
      if (t.kind !== 'package') throw new Error('Only the package folder is writable.');
      this.write(t.rel, (this.files.get(t.rel) ?? '') + content);
    },
    exists: async (p) => {
      const t = this.locate(p);
      if (t.kind === 'state') return this.state.has(t.path) || this.stateDirs.has(t.path);
      if (t.kind === 'root') return true;
      if (t.kind === 'package') return this.files.has(t.rel) || this.isDir(this.files, t.rel, this.dirs);
      if (t.kind === 'guide') return this.guide.has(t.rel) || this.isDir(this.guide, t.rel);
      return false;
    },
    stat: async (p) => {
      const t = this.locate(p);
      const at = new Date().toISOString();
      const info = (isFile: boolean, size: number) => ({ isFile, isDirectory: !isFile, size, mtime: at, birthtime: at });
      if (t.kind === 'state') {
        if (this.state.has(t.path)) return info(true, Buffer.byteLength(this.state.get(t.path)!, 'utf8'));
        if (this.stateDirs.has(t.path)) return info(false, 0);
      } else if (t.kind === 'root') return info(false, 0);
      else if (t.kind === 'package') {
        if (this.files.has(t.rel)) return info(true, Buffer.byteLength(this.files.get(t.rel)!, 'utf8'));
        if (this.isDir(this.files, t.rel, this.dirs)) return info(false, 0);
      } else if (t.kind === 'guide') {
        if (this.guide.has(t.rel)) return info(true, Buffer.byteLength(this.guide.get(t.rel)!, 'utf8'));
        if (this.isDir(this.guide, t.rel)) return info(false, 0);
      }
      throw enoent(String(p));
    },
    mkdir: async (p) => {
      const t = this.locate(p);
      if (t.kind === 'state') { this.stateDirs.add(t.path); return; }
      if (t.kind === 'root' || (t.kind === 'package' && t.rel === '')) return;
      if (t.kind !== 'package') throw new Error('Only the package folder is writable.');
      const parts = t.rel.split('/');
      for (let i = 1; i <= parts.length; i++) this.dirs.add(parts.slice(0, i).join('/'));
    },
    readdir: async (p) => (await this.provider.readdirWithTypes(p)).map((e) => e.name),
    readdirWithTypes: async (p) => {
      const t = this.locate(p);
      if (t.kind === 'state') {
        const prefix = `${t.path}/`;
        const names = new Map<string, Entry['type']>();
        for (const k of [...this.state.keys(), ...[...this.stateDirs].map((d) => `${d}/`)]) {
          if (!k.startsWith(prefix)) continue;
          const [head, ...rest] = k.slice(prefix.length).split('/');
          if (head) names.set(head, rest.length ? 'directory' : 'file');
        }
        return [...names].map(([name, type]) => ({ name, type }));
      }
      if (t.kind === 'root') return [{ name: this.folder, type: 'directory' as const }, ...(this.guide.size ? [{ name: 'guide', type: 'directory' as const }] : [])];
      if (t.kind === 'package' && this.isDir(this.files, t.rel, this.dirs)) return this.listing(this.files, t.rel, this.dirs);
      if (t.kind === 'guide' && this.isDir(this.guide, t.rel)) return this.listing(this.guide, t.rel);
      throw enoent(String(p));
    },
    rm: async (p, recursive, force) => {
      const t = this.locate(p);
      if (t.kind === 'state') { this.state.delete(t.path); this.stateDirs.delete(t.path); return; }
      if (t.kind !== 'package' || t.rel === '') throw new Error('Only files inside the package folder can be removed.');
      if (this.files.delete(t.rel)) { this.writes++; this.onWrite?.(t.rel); return; }
      const inside = [...this.files.keys()].filter((k) => k.startsWith(`${t.rel}/`));
      if (inside.length && !recursive) throw new Error('Directory not empty.');
      for (const k of inside) this.files.delete(k);
      if (inside.length) { this.writes++; this.onWrite?.(t.rel); }
      for (const d of [...this.dirs]) if (d === t.rel || d.startsWith(`${t.rel}/`)) this.dirs.delete(d);
      if (!inside.length && !force && !this.dirs.has(t.rel)) throw enoent(String(p));
    },
    rename: async (src, dest) => {
      const from = this.locate(src), to = this.locate(dest);
      if (from.kind === 'state' && to.kind === 'state') {
        const v = this.state.get(from.path);
        if (v === undefined) throw enoent(from.path);
        this.state.delete(from.path); this.state.set(to.path, v); return;
      }
      if (from.kind !== 'package' || to.kind !== 'package' || !this.files.has(from.rel)) throw new Error('Rename is limited to files inside the package folder.');
      const body = this.files.get(from.rel)!;
      this.files.delete(from.rel);
      this.write(to.rel, body);
    },
  };

  /** Confine every native file tool call to the package folder (view may also read the guide). */
  readonly onPreToolUse = async (input: { toolName: string; toolArgs: unknown }, customTools: readonly string[]) => {
    const deny = (reason: string) => ({ permissionDecision: 'deny' as const, permissionDecisionReason: reason });
    if (customTools.includes(input.toolName)) return { permissionDecision: 'allow' as const };
    if (!(NATIVE_FILE_TOOLS as readonly string[]).includes(input.toolName)) return deny('Only the package file tools and the listed custom tools are available.');
    let args = input.toolArgs;
    if (typeof args === 'string' && args.trimStart().startsWith('{')) { try { args = JSON.parse(args); } catch { /* raw patch text */ } }
    const targets: unknown[] = [];
    if (input.toolName === 'apply_patch') {
      const patch = typeof args === 'string' ? args : (args as { input?: string; patch?: string })?.input ?? (args as { patch?: string })?.patch;
      if (typeof patch !== 'string') return deny('apply_patch needs patch text.');
      targets.push(...[...patch.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)[ \t]*\r?$/gm)].map((m) => m[1]));
      if (!targets.length) return deny('No file paths found in the patch.');
    } else targets.push((args as { path?: unknown })?.path);
    for (const raw of targets) {
      const t = this.locate(raw);
      const ok = t.kind === 'package' || (input.toolName === 'view' && (t.kind === 'guide' || t.kind === 'root'));
      if (!ok) return deny(`Work only inside ${this.packagePath} (the guide folder is read-only).`);
    }
    return { permissionDecision: 'allow' as const };
  };

  readonly onPermissionRequest: PermissionHandler = async (request) => {
    const r = request as { kind?: string; path?: string; fileName?: string; toolName?: string };
    if (r.kind === 'custom-tool') return { kind: 'approved' };
    if (r.kind === 'read' || r.kind === 'write') {
      const t = this.locate(r.kind === 'read' ? r.path : r.fileName);
      if (t.kind === 'package' || (r.kind === 'read' && (t.kind === 'guide' || t.kind === 'root'))) return { kind: 'approved' };
    }
    return { kind: 'denied-no-approval-rule-and-could-not-request-from-user' };
  };
}
