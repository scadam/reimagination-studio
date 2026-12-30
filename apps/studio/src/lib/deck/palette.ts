/** PowerPoint uses six hex digits; the shared SVG artwork adds the #. */
const field = {
  ink: '0F1725', body: '293E56', muted: '41556F', white: 'FFFFFF',
  sky: 'C2E6FD', horizon: 'E7F4FA', wash: 'F1F8FC', tile: 'DDEFFB', line: 'D4E3ED',
  action: '2464B4', link: '1356A0', navy: '123D70',
  good: '15803D', warn: '8A5A00', bad: 'B42318',
};
export const C = { ...field, eyebrow: field.link, faint: field.muted, track: field.line };

export const TONE = {
  plain: { fill: C.wash, color: C.body },
  info: { fill: C.tile, color: C.navy },
  good: { fill: 'E7F6EC', color: C.good },
  warn: { fill: 'FFF3DC', color: C.warn },
  bad: { fill: 'FDECEC', color: C.bad },
};
