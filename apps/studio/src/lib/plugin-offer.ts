import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { publicOrigin } from './env';
import { pluginAsset } from './plugin';
import { forStudio, packPlugin, pluginSource, readPluginSource, releaseDate } from './plugin-package';

/** The plugin for Cowork a Studio offers for download: its file name, version and size, and its bytes when they are wanted. */
export type OfferedPlugin = { file: string; version: string; bytes: number; read: () => Promise<Buffer> };

let built: { key: string; plugin: Promise<OfferedPlugin> } | undefined;

/**
 * The plugin this Studio offers: the newest zip it is packaged with (config/cowork-plugin), else the plugin's own source packed for this
 * Studio, once the ID of its OAuth client registration is known (STUDIO_PLUGIN_REFERENCE_ID; docs/connector.md). Nothing before then: a
 * package Cowork could not sign in with would only fail at the person who installs it.
 */
export async function offeredPlugin(): Promise<OfferedPlugin | undefined> {
  const packaged = pluginAsset();
  if (packaged) return { file: packaged.file, version: packaged.version, bytes: packaged.bytes, read: () => readFile(packaged.path) };
  const referenceId = process.env.STUDIO_PLUGIN_REFERENCE_ID?.trim();
  const origin = publicOrigin();
  const source = pluginSource();
  if (!referenceId || !origin.startsWith('https://') || !existsSync(path.join(source, 'manifest.json'))) return undefined;
  const deployment = {
    host: new URL(origin).host, referenceId, id: process.env.STUDIO_PLUGIN_ID, organisation: process.env.STUDIO_ORGANISATION,
    privacyUrl: process.env.STUDIO_PRIVACY_URL, termsUrl: process.env.STUDIO_TERMS_URL,
  };
  const key = JSON.stringify([source, deployment]);
  if (built?.key !== key) {
    built = {
      key,
      plugin: (async () => {
        const files = forStudio(readPluginSource(source), deployment);
        const text = (name: string) => files.find((f) => f.path === name)?.bytes.toString('utf8') ?? '';
        const { version } = JSON.parse(text('manifest.json')) as { version: string };
        const zip = await packPlugin(files, releaseDate(text('CHANGELOG.md'), version) ?? new Date(Date.UTC(2026, 0, 1)));
        return { file: `reimagination-studio-${version}.zip`, version, bytes: zip.length, read: async () => zip };
      })(),
    };
    built.plugin.catch(() => { built = undefined; });
  }
  try {
    return await built.plugin;
  } catch (error) {
    console.error('[plugin] the Cowork plugin could not be packed:', (error as Error).message);
    return undefined;
  }
}
