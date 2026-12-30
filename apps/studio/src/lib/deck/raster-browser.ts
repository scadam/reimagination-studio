import { artworkSvg, placeholderSvg, type Raster } from './raster';

// The deck's pictures drawn on a canvas, for the browser. Nothing here touches the DOM until a picture is asked for.

const toData = (c: HTMLCanvasElement) => c.toDataURL('image/png').replace(/^data:/, '');

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, g: c.getContext('2d')! };
}

const cache = new Map<string, Promise<string>>();
function render(svg: string): Promise<string> {
  let png = cache.get(svg);
  if (!png) {
    png = new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const { c, g } = canvas(img.naturalWidth, img.naturalHeight);
        g.drawImage(img, 0, 0);
        resolve(toData(c));
      };
      img.onerror = reject;
      img.src = `data:image/svg+xml;base64,${btoa(svg)}`;
    });
    cache.set(svg, png);
    png.catch(() => cache.delete(svg));
  }
  return png;
}

function logo(dataUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 256, { c, g } = canvas(size, size);
      const s = Math.min(size / (img.naturalWidth || size), size / (img.naturalHeight || size));
      const w = (img.naturalWidth || size) * s, h = (img.naturalHeight || size) * s;
      g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      resolve(toData(c));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export const browserRaster: Raster = {
  icon: render, logo, artwork: (kind) => render(artworkSvg(kind)), placeholder: (w, h, radius) => render(placeholderSvg(w, h, radius)),
};
