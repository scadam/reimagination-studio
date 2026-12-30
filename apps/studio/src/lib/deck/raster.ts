import { C } from './palette';

export type ArtworkKind = 'cover' | 'content' | 'video';

/** The browser (canvas) and server (sharp) turn the same artwork into pptxgenjs data: `image/png;base64,…`. */
export interface Raster {
  /** An icon from its SVG markup (see `iconSvg` in lib/diagram/icons.ts), as a 96-pixel PNG. */
  icon(svg: string): Promise<string>;
  /** A logo (a data URL of any image) contained in a square PNG, or null when it cannot be read. */
  logo(dataUrl: string): Promise<string | null>;
  /** The cover, content and video backgrounds: 1600 × 900. */
  artwork(kind: ArtworkKind): Promise<string>;
  /** Replaceable picture on the cover and next steps. All dimensions in inches. */
  placeholder(w: number, h: number, radius: number): Promise<string>;
}

/** Only covers carry the sky; work pages stay white and video letterboxing stays dark. */
export function artworkSvg(kind: ArtworkKind): string {
  const sky = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#${C.sky}"/><stop offset="0.32" stop-color="#${C.horizon}"/><stop offset="0.78" stop-color="#${C.white}"/></linearGradient></defs>`;
  const fill = kind === 'cover' ? 'url(#sky)' : `#${kind === 'video' ? C.ink : C.white}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">${kind === 'cover' ? sky : ''}<rect width="1600" height="900" fill="${fill}"/></svg>`;
}

/** Pixels per inch of the picture before replacement. */
export const PANEL_DPI = 160;

/** Source documents coming together for review. Keep the mark square in both portrait and landscape slots. */
export function placeholderSvg(w: number, h: number, radius: number): string {
  const width = Math.max(2, Math.round(w * PANEL_DPI)), height = Math.max(2, Math.round(h * PANEL_DPI));
  const side = Math.min(width, height), r = Math.max(0, Math.min(side / 2, radius * PANEL_DPI));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" rx="${r}" fill="#${C.tile}"/>
    <g transform="translate(${(width - side) / 2} ${(height - side) / 2}) scale(${side / 200})" stroke-linejoin="round" stroke-linecap="round">
      <rect x="41" y="37" width="85" height="106" rx="8" fill="#${C.wash}" transform="rotate(-12 83 90)"/>
      <rect x="55" y="43" width="86" height="107" rx="8" fill="#${C.sky}" transform="rotate(-6 98 96)"/>
      <rect x="69" y="48" width="86" height="109" rx="8" fill="#${C.white}"/>
      <path d="M85 71H112 M85 87H138 M85 101H138 M85 115H108" stroke="#${C.navy}" stroke-width="4"/>
      <circle cx="145" cy="145" r="22" fill="#${C.action}"/>
      <path d="M135 145L142 152L156 138" stroke="#${C.white}" stroke-width="4" fill="none"/>
    </g></svg>`;
}
