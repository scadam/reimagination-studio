import { randomBytes } from 'node:crypto';
import { open, seal } from './crypto';
import { keys } from './data';
import { isDemo } from './env';
import { isLocale } from './i18n/locales';
import { actorOf, type User } from './identity/session';
import { getJson, putJson, store } from './store';

const AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const ACCESS_TOKEN_URL = 'https://github.com/login/oauth/access_token';
/** Where on the Studio GitHub sends the browser back to once the person has answered: the redirect address it is given ends with it. */
export const CALLBACK_PATH = '/api/auth/github/callback';

type Stored = { sealed: string; login: string; name: string; avatarUrl: string; connectedAt: string };
type Pending = { state: string; redirectUri: string; expiresAt: string; returnTo?: string };
/** The GitHub account a person has connected, as the Studio shows it: never the token. */
export type Connection = { login: string; name: string; avatarUrl: string; connectedAt: string };

/** Model runs need the person's own GitHub Copilot; the studio asks them to connect rather than starting a run that fails. */
export class GithubRequired extends Error {
  constructor() { super('Connect GitHub Copilot first.'); }
}

/**
 * Where the browser goes back to after GitHub: the home page, a workshop, or the page that sends someone who connected from Cowork back to
 * it (in their language), nothing else. It is kept on the server with the pending connection, so the callback never redirects anywhere a
 * URL asked for.
 */
export function safeReturn(path: unknown): string {
  if (typeof path !== 'string') return '/';
  if (/^\/(w\/w_[A-Za-z0-9_-]{6,40})?$/.test(path)) return path;
  const cowork = /^\/connected(?:\?lang=([A-Za-z-]{2,10}))?$/.exec(path);
  if (cowork) return cowork[1] && isLocale(cowork[1]) ? path : '/connected';
  return '/';
}

const clientId = () => process.env.STUDIO_GITHUB_CLIENT_ID?.trim() ?? '';
const clientSecret = () => process.env.STUDIO_GITHUB_CLIENT_SECRET?.trim() ?? '';
/** Whether this deployment has a GitHub OAuth app to connect people with (STUDIO_GITHUB_CLIENT_ID and STUDIO_GITHUB_CLIENT_SECRET). */
export const githubConfigured = () => Boolean(clientId() && clientSecret());

const pendingKey = (u: User) => `u/${actorOf(u).partition}/github-pending.json`;

/** Organisations whose people have GitHub Enterprise Managed Users, by email domain, with the short code their logins end in. */
function managedUsers(): Map<string, string> {
  const own = (process.env.STUDIO_GITHUB_MANAGED_USERS ?? '').split(',').map((pair) => pair.split('=').map((x) => x.trim().toLowerCase()));
  return new Map([['microsoft.com', 'microsoft'], ...own.filter((p): p is [string, string] => p.length === 2 && Boolean(p[0]) && /^[a-z0-9]+$/.test(p[1]))]);
}

/**
 * The GitHub Enterprise Managed User of this person, from their sign-in: jo@contoso.com is jo_contoso when STUDIO_GITHUB_MANAGED_USERS
 * says contoso.com=contoso (comma separated for more). Undefined where the organisation has none: any account with Copilot will do.
 */
export function expectedLogin(user: User): string | undefined {
  const me = actorOf(user);
  const id = (me.upn || me.email || '').toLowerCase();
  const [alias, domain] = id.split('@');
  const code = managedUsers().get(domain ?? '');
  return alias && code && /^[a-z0-9-]+$/.test(alias) ? `${alias}_${code}` : undefined;
}

/**
 * Starts connecting GitHub Copilot (scope read:user): stores a random state, the callback address and the checked page to return to, for
 * ten minutes, and gives the GitHub address to send the browser to, with the account picker and, where the organisation gives one, the person's own login suggested.
 */
export async function startAuthorisation(user: User, origin: string, returnTo?: unknown): Promise<string> {
  if (!githubConfigured()) throw new Error('GitHub is not configured on this deployment.');
  const state = randomBytes(24).toString('base64url');
  const redirectUri = `${origin}${CALLBACK_PATH}`;
  await putJson(pendingKey(user), { state, redirectUri, expiresAt: new Date(Date.now() + 600_000).toISOString(), returnTo: safeReturn(returnTo) } satisfies Pending);
  // Always show GitHub's account picker, suggesting the person's managed account, so a personal account that happens
  // to be signed in on github.com is never used by mistake (it would otherwise end on a GitHub 404).
  const expected = expectedLogin(user);
  const query = new URLSearchParams({ client_id: clientId(), redirect_uri: redirectUri, scope: 'read:user', state, prompt: 'select_account', ...(expected ? { login: expected } : {}) });
  return `${AUTHORIZE_URL}?${query}`;
}

/** Completes the connection; returns the page to go back to (also when it fails, when the start is known). */
export async function completeAuthorisation(user: User, code: string, state: string): Promise<string> {
  const pending = await getJson<Pending>(pendingKey(user));
  await store().delete(pendingKey(user));
  const back = safeReturn(pending?.returnTo);
  if (!pending || pending.state !== state || Date.parse(pending.expiresAt) < Date.now()) {
    throw Object.assign(new Error('That connection could not be matched to the one this browser started. Try again.'), { returnTo: back });
  }
  const response = await fetch(ACCESS_TOKEN_URL, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId(), client_secret: clientSecret(), code, redirect_uri: pending.redirectUri }),
  });
  const payload = (await response.json().catch(() => null)) as Record<string, string> | null;
  if (!payload?.access_token) throw Object.assign(new Error(payload?.error_description || payload?.error || `GitHub answered ${response.status}.`), { returnTo: back });
  try { await saveToken(user, payload.access_token); } catch (error) { throw Object.assign(error as Error, { returnTo: back }); }
  return back;
}

/** Where a declined consent goes back to (GitHub sends no code then); forgets the pending connection. */
export async function abandonAuthorisation(user: User): Promise<string> {
  const pending = await getJson<Pending>(pendingKey(user));
  await store().delete(pendingKey(user));
  return safeReturn(pending?.returnTo);
}

async function saveToken(user: User, token: string): Promise<Connection> {
  const who = await fetch('https://api.github.com/user', {
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'reimagination-studio' },
  });
  if (!who.ok) throw new Error('GitHub did not accept the token.');
  const body = (await who.json()) as { login: string; name?: string; avatar_url?: string };
  const record: Stored = {
    sealed: seal(token), login: body.login, name: body.name ?? body.login, avatarUrl: body.avatar_url ?? '', connectedAt: new Date().toISOString(),
  };
  await putJson(keys.github(user), record);
  return { login: record.login, name: record.name, avatarUrl: record.avatarUrl, connectedAt: record.connectedAt };
}

async function stored(user: User): Promise<Stored | null> {
  const record = await getJson<Stored | { disconnectedAt: string }>(keys.github(user));
  return record && 'sealed' in record ? record : null;
}

/** The person's own GitHub connection (the actor's, in a colleague's workspace too), or null; a stand-in locally and in demo mode. */
export async function connection(user: User): Promise<Connection | null> {
  if (user.local) return { login: 'local', name: 'Signed-in Copilot CLI', avatarUrl: '', connectedAt: '' };
  if (isDemo()) return { login: 'demo', name: 'Demo mode', avatarUrl: '', connectedAt: '' };
  const record = await stored(user);
  return record ? { login: record.login, name: record.name, avatarUrl: record.avatarUrl, connectedAt: record.connectedAt } : null;
}

/** The token for model calls, or null locally (the SDK then uses the logged-in CLI user). */
export async function githubToken(user: User): Promise<string | null> {
  if (user.local || isDemo()) return null;
  const record = await stored(user);
  if (!record) throw new GithubRequired();
  return open(record.sealed);
}

/** Before any model run starts: the person has connected GitHub Copilot (always true locally). */
export async function requireGithub(user: User): Promise<void> {
  if (user.local || isDemo()) return;
  if (!(await stored(user))) throw new GithubRequired();
}

/** Forgets the person's GitHub token, the stored record being replaced by the time they disconnected, and has GitHub revoke it. */
export async function disconnect(user: User): Promise<void> {
  const record = await stored(user).catch(() => null);
  await putJson(keys.github(user), { disconnectedAt: new Date().toISOString() });
  if (!record || !githubConfigured()) return;
  try {
    const response = await fetch(`https://api.github.com/applications/${clientId()}/token`, {
      method: 'DELETE', signal: AbortSignal.timeout(10_000), body: JSON.stringify({ access_token: open(record.sealed) }),
      headers: {
        authorization: `Basic ${Buffer.from(`${clientId()}:${clientSecret()}`).toString('base64')}`, accept: 'application/vnd.github+json', 'user-agent': 'reimagination-studio',
      },
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
  } catch (error) { console.warn('[github] token not revoked:', (error as Error).message); }
}
