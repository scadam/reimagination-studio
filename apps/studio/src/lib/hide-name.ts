/** Text with an organisation's name hidden (Hide names): every mention of the name, in any case, becomes the alias. */
export function hideName(text: string, name: string | undefined, alias: string): string {
  const n = name?.trim();
  if (!n || n.length < 2) return text;
  return text.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), alias);
}
