import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { NotFound } from '@/lib/data';
import { filmFonts } from '@/lib/film/page';
import { api, type Params } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Fonts are read once and kept: six faces, a few megabytes. */
const cache = new Map<string, Buffer>();

/** The six faces the concept movie is set in, for the Demo tab's player: the full fonts where the Studio has them. */
export const GET = api<Params<{ file: string }>>(async (_user, _request, { params }) => {
  const { file } = await params;
  const face = filmFonts().find((f) => path.basename(f.file) === decodeURIComponent(file));
  if (!face) throw new NotFound('Not found.');
  let bytes = cache.get(face.file);
  if (!bytes) { bytes = await readFile(face.file); cache.set(face.file, bytes); }
  return new NextResponse(new Uint8Array(bytes), { headers: { 'content-type': 'font/ttf', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } });
});
