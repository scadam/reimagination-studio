import { isAdmin } from '@/lib/analytics';
import { readSettings } from '@/lib/data';
import { projectDoc } from '@/lib/env';
import { connection, expectedLogin, githubConfigured } from '@/lib/github';
import { api } from '@/lib/http';
import { actorOf } from '@/lib/identity/session';

export const dynamic = 'force-dynamic';

/**
 * The signed-in person, their GitHub Copilot connection and settings, and, when a service owner works in a colleague's workspace,
 * whose workspace it is; and the help links this Studio offers: the guide (STUDIO_GUIDE_URL, else this project's) and feedback (STUDIO_FEEDBACK_URL).
 */
export const GET = api(async (user) => {
  const me = actorOf(user);
  const link = (v: string | undefined) => (v && /^https:\/\/\S+$/.test(v.trim()) ? v.trim() : undefined);
  const links = { guide: link(process.env.STUDIO_GUIDE_URL) ?? projectDoc('docs/index.md'), feedback: link(process.env.STUDIO_FEEDBACK_URL) };
  return {
    user: { name: me.name, email: me.email, local: me.local, admin: isAdmin(me) },
    ...(user.actor ? { workspace: { partition: user.partition, name: user.name, email: user.email } } : {}),
    github: { configured: githubConfigured() || me.local, connection: await connection(user), expected: expectedLogin(user) },
    settings: await readSettings(user),
    links,
  };
});
