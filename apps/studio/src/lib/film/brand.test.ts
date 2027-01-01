import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { luminance } from '../brand';
import { createCustomerProcess, createWorkshop, getWorkshop, keys, updateWorkshop } from '../data';
import { addEvidence } from '../evidence';
import { partitionOf, type User } from '../identity/session';
import { filmReady } from '../kit/basis';
import { newToken, saveDemoServer } from '../mcp/servers';
import type { DemoKit, Evidence, ServerRef, SkillRef, Workshop } from '../model';
import { putJson, store } from '../store';
import { brandColours, filmBrand, filmBrandOf, skillLogo } from './brand';
import { ensureFilmMedia } from './render';

process.env.STUDIO_DATA_DIR = mkdtempSync(path.join(tmpdir(), 'studio-film-brand-'));
process.env.STUDIO_ANALYTICS = 'off';
delete process.env.STUDIO_STORAGE_ACCOUNT;
// A Studio that can draw films (any file stands in for Chromium and ffmpeg: nothing here draws one).
process.env.STUDIO_CHROMIUM_PATH = process.execPath;
process.env.STUDIO_FFMPEG_PATH = process.execPath;

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const lum = (c: string) => luminance(c.slice(1));
/** How much brighter the lighter of two colours is than the darker (WCAG contrast). */
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hue = (c: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  return (((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) + 360) % 360;
};

describe('the organisation\'s colours in a film', () => {
  it('keeps a dark brand accent, takes the brand colour nearest it in hue for the gradients, and a light tint of it', () => {
    const [a1, a2, tint] = brandColours({ accent: '#00539F', palette: ['#EE1C2E', '#00A3E0', '#FFD100', '#1F2A44'] });
    expect(a1).toBe('#00539F');
    // The light blue, not the red or the yellow: the gradients stay blue, and white words still read on them.
    expect(Math.abs(hue(a2) - hue('#00A3E0'))).toBeLessThan(2);
    expect(lum(a2)).toBeLessThanOrEqual(0.3);
    expect(lum(tint)).toBeGreaterThan(0.85);
    expect(Math.abs(hue(tint) - hue(a1))).toBeLessThan(4);
  });

  it('darkens a light brand colour until white words read on it and it reads on the film\'s backdrop', () => {
    const [a1, a2] = brandColours({ accent: '#F7A600', palette: [] });
    expect(contrast(a1, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(a1, '#F7F6F3')).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(hue(a1) - hue('#F7A600'))).toBeLessThan(3);
    // No other brand colour: a lighter shade of the first, still dark enough for white words.
    expect(contrast(a2, '#FFFFFF')).toBeGreaterThanOrEqual(3);
    expect(lum(a2)).toBeGreaterThan(lum(a1));
  });

  it('is a brand only with colours or a logo; its key follows what is drawn and nothing else', () => {
    const theme = { accent: '#6D2077', palette: ['#00A0AF', '#E35205'] };
    expect(filmBrandOf(null, undefined, 'Contoso')).toBeNull();
    // Only a picture is a logo.
    expect(filmBrandOf(null, 'data:text/html;base64,PGI+', 'Contoso')).toBeNull();
    expect(filmBrandOf(null, `data:image/png;base64,${'A'.repeat(400_000)}`, 'Contoso')).toBeNull();
    const words = filmBrandOf(theme, undefined, 'Contoso')!;
    const logo = filmBrandOf(null, PNG, 'Contoso')!;
    const both = filmBrandOf(theme, PNG, 'Contoso')!;
    expect(words).toMatchObject({ colours: brandColours(theme), name: 'Contoso' });
    expect(words.logo).toBeUndefined();
    expect(logo).toMatchObject({ logo: PNG, name: 'Contoso' });
    expect(logo.colours).toBeUndefined();
    expect(new Set([words.key, logo.key, both.key]).size).toBe(3);
    expect(filmBrandOf(theme, undefined, 'Contoso')!.key).toBe(words.key);
    // The name is drawn only where it stands in for a logo.
    expect(filmBrandOf(theme, undefined, 'Contoso Ltd')!.key).not.toBe(words.key);
    expect(filmBrandOf(theme, PNG, 'Contoso Ltd')!.key).toBe(both.key);
  });

  it('finds a logo added to a skill, never one named for Microsoft', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
    expect(skillLogo([{ path: 'SKILL.md', body: '# Skill' }, { path: 'assets/microsoft-logo.png', body: PNG }, { path: 'assets/Contoso-Logo.png', body: PNG }])).toBe(PNG);
    expect(skillLogo([{ path: 'assets/logo.svg', body: svg }])).toBe(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
    expect(skillLogo([{ path: 'assets/template.docx', body: 'data:application/octet-stream;base64,AAAA' }, { path: 'assets/copilot_logo.png', body: PNG }])).toBeUndefined();
    expect(skillLogo([{ path: 'assets/logo.emf', body: 'data:image/emf;base64,AAAA' }])).toBeUndefined();
  });
});

describe('the organisation\'s brand where the Studio holds it', () => {
  const user: User = { ownerKey: 'film-brand', partition: partitionOf('film-brand'), name: 'Film brand', email: 'film-brand@contoso.com', local: false };
  const evidence = (id: string, name: string, type: string): Evidence =>
    ({ id, name, size: 2_000, type, uploadedAt: '2026-12-01T10:00:00Z', note: '', status: 'read', chars: 10, images: 0 });
  const theme = `<?xml version="1.0"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="T"><a:themeElements>
<a:clrScheme name="Brand"><a:dk2><a:srgbClr val="1F2A44"/></a:dk2><a:accent1><a:srgbClr val="6D2077"/></a:accent1><a:accent2><a:srgbClr val="00A0AF"/></a:accent2>
<a:accent3><a:srgbClr val="E35205"/></a:accent3></a:clrScheme></a:themeElements></a:theme>`;

  it('takes the colours of the organisation\'s own deck and the logo uploaded for the demo server\'s views, else a skill\'s', async () => {
    const id = 'w_filmbrand1';
    const zip = new JSZip();
    zip.file('ppt/theme/theme1.xml', theme);
    await store().putBytes(keys.evidence(user, id, 'e_deck', 'original'), await zip.generateAsync({ type: 'nodebuffer' }), 'application/octet-stream');
    const token = newToken();
    await saveDemoServer({
      token, partition: user.partition, workshopId: id, name: 'Contoso Orders (demo)', system: 'Orders', description: '', createdAt: 'x', expiresAt: '2099-01-01T00:00:00Z',
      tools: [], seed: {}, data: {}, calls: 0, brand: { name: 'Contoso', primary: '#6D2077', accent: '#00A0AF', logoText: 'CO', logo: PNG },
    });
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>';
    await putJson(keys.skillVersion(user, id, 'k_1', 2), { files: [{ path: 'SKILL.md', body: '# Skill' }, { path: 'assets/contoso-logo.svg', body: svg }] });
    const server = { id: 'm_1', kind: 'demo', name: 'Contoso Orders (demo)', url: 'x', token, toolNames: [], createdAt: 'x' } as ServerRef;
    const skill = { id: 'k_1', name: 's', title: 'S', target: 'cowork', version: 2, updatedAt: 'x' } as SkillRef;
    const w: Pick<Workshop, 'id' | 'evidence' | 'servers' | 'skills'> = {
      id, evidence: [evidence('e_deck', 'Contoso strategy.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation')], servers: [server], skills: [skill],
    };
    const brand = await filmBrand(user, w, 'Contoso');
    expect(brand).toMatchObject({ colours: brandColours({ accent: '#6D2077', palette: ['#00A0AF', '#E35205', '#1F2A44'] }), logo: PNG, name: 'Contoso' });
    expect((await filmBrand(user, { ...w, servers: [] }, 'Contoso'))?.logo).toBe(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
    expect((await filmBrand(user, { ...w, servers: [], skills: [] }, 'Contoso'))?.logo).toBeUndefined();
    expect(await filmBrand(user, { id: 'w_filmbrand2', evidence: [], servers: [], skills: [] }, 'Contoso')).toBeNull();
  });

  it('takes a logo the person put in the evidence as a picture named as one', async () => {
    const id = 'w_filmbrand3';
    await store().putBytes(keys.evidence(user, id, 'e_logo', 'original'), Buffer.from(PNG.split(',')[1], 'base64'), 'image/png');
    const w = { id, evidence: [evidence('e_logo', 'Fabrikam logo.png', 'image/png'), evidence('e_shot', 'screen.png', 'image/png')], servers: [], skills: [] };
    expect(await filmBrand(user, w, 'Fabrikam')).toMatchObject({ logo: PNG, name: 'Fabrikam' });
  });
});

describe('a film drawn before its organisation\'s brand was known', () => {
  const user: User = { ownerKey: 'film-brand-media', partition: partitionOf('film-brand-media'), name: 'Film', email: 'film-media@contoso.com', local: false };
  const kit = (): DemoKit => ({
    version: 2, title: 't', premise: 'p', persona: 'r', steps: [], documents: [], film: {}, narration: [], locale: 'en-GB', basis: 'b', createdAt: 'x',
    media: { key: 'v2-en-GB', seconds: 70, beats: {}, sound: true, poster: true, video: { bytes: 10, at: 'x' }, at: '2026-12-01T10:00:00Z' },
  });
  const workshop = async (name: string) => {
    const { process } = await createCustomerProcess(user, 'Contoso', name);
    const w = await createWorkshop(user, process.id, name);
    await updateWorkshop(user, w.id, (x) => { x.demoKit = kit(); x.customerBrand = true; });
    return w.id;
  };
  const deck = async () => {
    const zip = new JSZip();
    zip.file('ppt/theme/theme1.xml', '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:clrScheme name="C"><a:accent1><a:srgbClr val="6D2077"/></a:accent1>'
      + '<a:accent2><a:srgbClr val="00A0AF"/></a:accent2><a:accent3><a:srgbClr val="E35205"/></a:accent3></a:clrScheme></a:theme>');
    return zip.generateAsync({ type: 'nodebuffer' });
  };

  it('keeps it, without drawing it again, for an organisation with no brand: it goes in the deck as it is', async () => {
    const id = await workshop('Unbranded');
    expect(filmReady(await getWorkshop(user, id), true)).toBe(false);
    const media = await ensureFilmMedia(user, id, () => undefined);
    expect(media).toMatchObject({ brand: '', video: { bytes: 10 }, at: '2026-12-01T10:00:00Z' });
    expect(filmReady(await getWorkshop(user, id), true)).toBe(true);
  });

  it('lets its MP4 go when the organisation\'s own file brings their brand, so the next deck draws it in their colours', async () => {
    const id = await workshop('Branded later');
    await ensureFilmMedia(user, id, () => undefined);
    await addEvidence(user, id, 'notes.md', Buffer.from('# Notes'));
    expect((await getWorkshop(user, id)).demoKit!.media).toMatchObject({ brand: '', video: { bytes: 10 } });
    // A Studio that cannot draw films keeps the MP4 it has.
    process.env.STUDIO_FILMS = '0';
    await addEvidence(user, id, 'Contoso brand.pptx', await deck());
    expect((await getWorkshop(user, id)).demoKit!.media).toMatchObject({ brand: '', video: { bytes: 10 } });
    delete process.env.STUDIO_FILMS;
    await addEvidence(user, id, 'Contoso plan.pptx', await deck());
    const w = await getWorkshop(user, id);
    expect(w.demoKit!.media!.video).toBeUndefined();
    expect(w.demoKit!.media!.brand).toBe('');
    expect(filmReady(w, true)).toBe(false);
  });
});
