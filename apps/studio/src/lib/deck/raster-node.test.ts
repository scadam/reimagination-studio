import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { iconSvg } from '../diagram/icons';
import { PANEL_DPI } from './raster';
import { nodeRaster } from './raster-node';

const decode = (data: string) => Buffer.from(data.replace(/^image\/png;base64,/, ''), 'base64');
const raw = async (data: string) => sharp(decode(data)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const pixel = (r: { data: Buffer; info: { width: number; channels: number } }, x: number, y: number) => [...r.data.subarray((y * r.info.width + x) * r.info.channels, (y * r.info.width + x) * r.info.channels + 4)];
const dataUrl = (mime: string, bytes: Buffer | string) => `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;

describe('the server’s pictures', () => {
  const raster = nodeRaster();

  it('draws the three artworks at 1600 × 900 in the studio’s colours', async () => {
    for (const kind of ['cover', 'content', 'video'] as const) {
      const png = await raster.artwork(kind);
      expect(png).toMatch(/^image\/png;base64,/);
      const meta = await sharp(decode(png)).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(['png', 1600, 900]);
    }
    const cover = await raw(await raster.artwork('cover'));
    // A single sky, edge to edge. Work pages and video have no overlay.
    for (const x of [0, 800, 1599]) {
      expect(pixel(cover, x, 0)).toEqual([194, 230, 253, 255]);
      expect(pixel(cover, x, 288)).toEqual([231, 244, 250, 255]);
      expect(pixel(cover, x, 800)).toEqual([255, 255, 255, 255]);
    }
    const page = await raw(await raster.artwork('content'));
    expect(page.data.every((v) => v === 255)).toBe(true);
    const video = await raw(await raster.artwork('video'));
    expect(pixel(video, 300, 300).slice(0, 3).every((v) => v < 60)).toBe(true);
    // The same picture is asked for again and again; it is made once.
    expect(await raster.artwork('cover')).toBe(await raster.artwork('cover'));
  });

  it('keeps the same document mark centred and undistorted in both picture slots', async () => {
    const tall = await raw(await raster.placeholder(1, 2, 0.25));
    const wide = await raw(await raster.placeholder(2, 1, 0.25));
    expect([wide.info.width, wide.info.height]).toEqual([2 * PANEL_DPI, PANEL_DPI]);
    expect([tall.info.width, tall.info.height]).toEqual([PANEL_DPI, 2 * PANEL_DPI]);
    expect(pixel(wide, 0, 0)[3]).toBe(0);
    expect(pixel(tall, 80, 30)).not.toEqual(pixel(tall, 80, 160));
    for (const [x, y] of [[30, 80], [90, 80], [122, 113]]) {
      expect(pixel(wide, x + 80, y)).toEqual(pixel(tall, x, y + 80));
    }
  });

  it('draws an icon at 96 pixels from its SVG', async () => {
    const png = await raster.icon(iconSvg('sparkles', '#2464B4', 96, 2.2));
    const meta = await sharp(decode(png)).metadata();
    expect([meta.width, meta.height, meta.hasAlpha]).toEqual([96, 96, true]);
    const img = await raw(png);
    expect(pixel(img, 1, 1)[3]).toBe(0);
    expect(img.data.some((_, i) => i % 4 === 3 && img.data[i] > 200)).toBe(true);
  });

  it('contains a logo in a square, whatever its shape, or says it cannot', async () => {
    const wide = await sharp({ create: { width: 400, height: 100, channels: 3, background: '#D24BC4' } }).png().toBuffer();
    const logo = await raster.logo(dataUrl('image/png', wide));
    const img = await raw(logo!);
    expect([img.info.width, img.info.height]).toEqual([256, 256]);
    expect(pixel(img, 128, 128)[3]).toBe(255);
    expect(pixel(img, 128, 10)[3]).toBe(0);
    const jpeg = await sharp({ create: { width: 64, height: 128, channels: 3, background: '#2F80ED' } }).jpeg().toBuffer();
    expect(await raster.logo(dataUrl('image/jpeg', jpeg))).toMatch(/^image\/png;base64,/);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20"><rect width="40" height="20" fill="#0E8F86"/></svg>';
    const fromSvg = await raw((await raster.logo(dataUrl('image/svg+xml', svg)))!);
    expect(pixel(fromSvg, 128, 128).slice(0, 3)).toEqual([14, 143, 134]);
    expect(pixel(fromSvg, 128, 10)[3]).toBe(0);

    expect(await raster.logo('not a data url')).toBeNull();
    expect(await raster.logo(dataUrl('image/png', 'not a picture'))).toBeNull();
    expect(await raster.logo('data:text/html;base64,PGI+')).toBeNull();
    expect(await raster.logo(`data:image/png;base64,${Buffer.alloc(3_100_000).toString('base64')}`)).toBeNull();
  });

  it('draws no logo from an SVG that reaches outside itself or runs anything', async () => {
    const hostile = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10"><image xlink:href="file:///C:/Windows/win.ini" width="10" height="10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><image href="http://169.254.169.254/latest/meta-data" width="10" height="10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" style="fill:url(http://example.test/x.svg#a)"/></svg>',
      '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///C:/Windows/win.ini">]><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text>&x;</text></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><foreignObject width="10" height="10"/></svg>',
    ];
    for (const svg of hostile) expect(await nodeRaster().logo(dataUrl('image/svg+xml', svg)), svg).toBeNull();
    // Inside references are what a real logo uses.
    const fine = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><defs><linearGradient id="a"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><rect width="10" height="10" fill="url(#a)"/></svg>';
    expect(await nodeRaster().logo(dataUrl('image/svg+xml', fine))).toMatch(/^image\/png;base64,/);
  });
});
