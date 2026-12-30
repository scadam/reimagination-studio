import { NextResponse } from 'next/server';
import { track } from '@/lib/analytics';
import { getWorkshop, NotFound, readTree } from '@/lib/data';
import { api, attachment, type Params } from '@/lib/http';
import { tFor } from '@/lib/i18n/catalogs';
import { documentsZip, renderDocument } from '@/lib/kit/documents';

export const dynamic = 'force-dynamic';

/**
 * The demonstration documents of the workshop's demo design, written on the Studio: all of them as a zip, or one with ?file=<its name>.
 * They are synthetic, made for the demo's prompts, and say so inside.
 */
export const GET = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const w = await getWorkshop(user, id);
  const kit = w.demoKit;
  if (!kit) throw new NotFound('The demo has not been designed yet.');
  const tree = await readTree(user);
  const customer = tree.customers.find((c) => c.id === w.customerId)?.name ?? w.context.customer;
  const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  const file = new URL(request.url).searchParams.get('file');
  if (file !== null) {
    const doc = kit.documents.find((d) => d.file === file);
    if (!doc) throw new NotFound('File not found.');
    const made = await renderDocument(doc, kit.locale, customer);
    track(user, 'export.documents', { w: id, d: doc.kind });
    return new NextResponse(new Uint8Array(made.bytes), { headers: { ...headers, 'content-type': made.mime, 'content-disposition': attachment(made.file) } });
  }
  const zip = await documentsZip(kit, customer);
  track(user, 'export.documents', { w: id, d: 'zip' });
  const name = `${customer} - ${w.name} - ${tFor(kit.locale)('demo.documentsName')}.zip`;
  return new NextResponse(new Uint8Array(zip), { headers: { ...headers, 'content-type': 'application/zip', 'content-disposition': attachment(name) } });
});
