/**
 * Binary files in a skill package (logos, icons, Word, Excel or PowerPoint templates) are stored as data URLs in the
 * version record, so every package stays a simple path → text map everywhere else.
 */
export const isBinary = (body: string) => body.startsWith('data:') && body.slice(0, 120).includes(';base64,');

/** A binary file's bytes and content type, from the data URL it is kept as. */
export function decodeAsset(body: string): { bytes: Buffer; mime: string } {
  const comma = body.indexOf(',');
  return { bytes: Buffer.from(body.slice(comma + 1), 'base64'), mime: body.slice(5, body.indexOf(';')) || 'application/octet-stream' };
}

/** The size in bytes of a binary file kept as a data URL, worked out from the length of its base64 without decoding it. */
export const assetBytes = (body: string) => Math.floor(((body.length - body.indexOf(',') - 1) * 3) / 4);

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', bmp: 'image/bmp',
  tif: 'image/tiff', tiff: 'image/tiff', emf: 'image/emf', wmf: 'image/wmf',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  dotx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xltx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.template',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  potx: 'application/vnd.openxmlformats-officedocument.presentationml.template',
  doc: 'application/msword', dot: 'application/msword', xls: 'application/vnd.ms-excel', xlt: 'application/vnd.ms-excel',
  ppt: 'application/vnd.ms-powerpoint', pot: 'application/vnd.ms-powerpoint', thmx: 'application/vnd.ms-officetheme',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', zip: 'application/zip',
};
/** Text assets are kept as text so the author and the reviewer can read them. */
export const TEXT_ASSET = /\.(svg|md|txt|csv|tsv|json|ya?ml|html?|xml)$/i;
/**
 * The kinds of file a person may add to a skill package: pictures (logos too: SVG, EMF and WMF), PDFs, Word, Excel and PowerPoint files
 * and templates (older formats and Office themes too), fonts, zips and text.
 */
export const ASSET_TYPES = /\.(png|jpe?g|gif|webp|ico|bmp|tiff?|emf|wmf|pdf|docx|dotx|xlsx|xltx|pptx|potx|doc|dot|xls|xlt|ppt|pot|thmx|ttf|otf|woff2?|zip|svg|md|txt|csv|tsv|json|ya?ml|html?|xml)$/i;
/** The file picker's list of what a skill package takes (see ASSET_TYPES). */
export const ASSET_ACCEPT = '.png,.jpg,.jpeg,.gif,.webp,.ico,.bmp,.tif,.tiff,.emf,.wmf,.svg,.pdf,.docx,.dotx,.xlsx,.xltx,.pptx,.potx,.doc,.dot,.xls,.xlt,.ppt,.pot,.thmx,.ttf,.otf,.woff,.woff2,.zip,.md,.txt,.csv,.tsv,.json,.yaml,.yml,.html,.htm,.xml';

/** A file as a skill package keeps it: text as it is, anything else as a data URL whose content type follows the extension. */
export function encodeAsset(name: string, bytes: Buffer): string {
  if (TEXT_ASSET.test(name)) return bytes.toString('utf8');
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return `data:${MIME[ext] ?? 'application/octet-stream'};base64,${bytes.toString('base64')}`;
}

/** Where an added file goes in a skill package: assets/ and its own name made safe (no folders or leading dot, 80 characters at most). */
export function assetPath(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  const clean = base.normalize('NFKD').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').replace(/^[.-]+/, '').slice(0, 80) || 'file';
  return `assets/${clean}`;
}
