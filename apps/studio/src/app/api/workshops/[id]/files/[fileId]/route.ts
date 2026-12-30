import { NextResponse } from 'next/server';
import { track } from '@/lib/analytics';
import { getWorkshop, NotFound } from '@/lib/data';
import { api, attachment, type Params } from '@/lib/http';
import { artifactBytes, findStored } from '@/lib/studio-mcp/artifacts';

export const dynamic = 'force-dynamic';

const FILE_ID = /^art_[0-9a-f]{18}$/;

/**
 * A file Cowork made for this workshop (a deck, a plugin, a server package), for its owner, whenever they want it: the links the connector
 * hands out work for fifteen minutes. Only the owner's own files, and only from the workshop they belong to.
 */
export const GET = api<Params<{ id: string; fileId: string }>>(async (user, _request, { params }) => {
  const { id, fileId } = await params;
  await getWorkshop(user, id);
  const meta = FILE_ID.test(fileId) ? await findStored(user, fileId) : undefined;
  if (!meta || meta.workshop_id !== id) throw new NotFound('File not found.');
  const bytes = await artifactBytes(user, meta);
  if (!bytes) throw new NotFound('File not found.');
  track(user, 'files.download', { w: id, d: meta.kind });
  return new NextResponse(new Uint8Array(bytes), {
    headers: { 'content-type': meta.mime_type, 'content-disposition': attachment(meta.file_name), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
});
