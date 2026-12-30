import { existsSync } from 'node:fs';
import path from 'node:path';

/** Hosting markers that only exist when a platform front door (Easy Auth) sits in front of the app. */
export function deploymentMarkers(): string[] {
  return ['STUDIO_DEPLOYMENT', 'WEBSITE_SITE_NAME', 'CONTAINER_APP_NAME', 'KUBERNETES_SERVICE_HOST']
    .filter((name) => Boolean(process.env[name]?.trim()));
}

/** Whether the app is hosted behind a platform's sign-in front door; local mode and demo mode are then never on. */
export const isDeployed = () => deploymentMarkers().length > 0;

/** Local mode: a developer laptop with no front door. Never true when deployed. */
export const isLocal = () => !isDeployed() && process.env.STUDIO_LOCAL === '1';

/** Demo mode: model runs return canned results and nothing leaves the machine (tests, demos without a network). Never true when deployed. */
export const isDemo = () => !isDeployed() && process.env.STUDIO_DEMO === '1';

/** Where this project lives. Its guide and policies are the ones a Studio links to when its settings name no others. */
export const PROJECT_URL = 'https://github.com/scadam/reimagination-studio';
/** A document of the project, by its path in the repository. */
export const projectDoc = (file: string) => `${PROJECT_URL}/blob/main/${file}`;

let root: string | undefined;
/** The repository (or image) root that holds config/ and fixtures/. */
export function repoRoot(): string {
  if (root) return root;
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (existsSync(path.join(dir, 'config', 'access.yaml'))) return (root = dir);
    dir = path.dirname(dir);
  }
  return (root = process.cwd());
}

/** A path under the repository (or image) root. */
export const repoPath = (...parts: string[]) => path.join(repoRoot(), ...parts);

/**
 * The Studio's public address, for the links and MCP endpoints it gives out: STUDIO_PUBLIC_URL when set, else the Container App's own
 * address, else the origin of the request, else http://localhost:3000.
 */
export function publicOrigin(requestUrl?: string): string {
  const configured = process.env.STUDIO_PUBLIC_URL?.trim().replace(/\/$/, '');
  if (configured) return configured;
  const app = process.env.CONTAINER_APP_NAME, env = process.env.CONTAINER_APP_ENV_DNS_SUFFIX;
  if (app && env) return `https://${app}.${env}`;
  if (requestUrl) return new URL(requestUrl).origin;
  return 'http://localhost:3000';
}
