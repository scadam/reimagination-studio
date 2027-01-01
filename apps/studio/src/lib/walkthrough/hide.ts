import { hideName } from '../hide-name';
import type { WalkthroughItem, WalkthroughScene } from '../model';

/**
 * The scenes with the organisation's name hidden (Hide names, for sharing the screen): every mention of the name in every word the screen or
 * the talk track shows, file names included, becomes the alias.
 */
export function hideScenes(scenes: WalkthroughScene[], name: string | undefined, alias: string): WalkthroughScene[] {
  if (!name?.trim()) return scenes;
  const h = (s: string) => hideName(s, name, alias);
  const item = (i: WalkthroughItem): WalkthroughItem => ({
    ...i, title: h(i.title), ...(i.text ? { text: h(i.text) } : {}), ...(i.tag ? { tag: h(i.tag) } : {}), ...(i.file ? { file: h(i.file) } : {}), ...(i.note ? { note: h(i.note) } : {}),
  });
  return scenes.map((s) => ({
    ...s, title: h(s.title), ...(s.lead ? { lead: h(s.lead) } : {}), ...(s.prompt ? { prompt: h(s.prompt) } : {}), items: s.items.map(item), say: h(s.say),
  }));
}
