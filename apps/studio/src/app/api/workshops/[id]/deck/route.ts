import { NextResponse } from 'next/server';
import { track } from '@/lib/analytics';
import { getWorkshop, readTree } from '@/lib/data';
import { deckFresh } from '@/lib/deck/basis';
import { serverDetails } from '@/lib/deck/details';
import { FILM_STYLES, INTERNAL_STYLES, PACK_STYLES, renderDeckBuffer, type DeckMedia, type DeckStyle, type DeckVariant } from '@/lib/deck/render';
import { filmPart } from '@/lib/film/render';
import { api, attachment, BadRequest, type Params } from '@/lib/http';
import { requestLocale, tFor } from '@/lib/i18n/catalogs';
import { FILM_VISUAL, filmKey, kitFresh } from '@/lib/kit/basis';
import { briefingPersonas } from '@/lib/position';
import { customerPosition } from '@/lib/position/load';
import { deckPack } from '@/lib/studio-mcp/deck-pack';
import { deckBaseName, findingsText, customerDeckFindings, identifiersOf } from '@/lib/studio-mcp/packs';
import { CONTACTS_REMOVED_HEADER } from '@/lib/deck/contacts-note';

export const dynamic = 'force-dynamic';

/**
 * A deck drawn on the Studio: the one deck (executive: the story, the movie, the demo, both workshops' agendas and questions, the pilot), the
 * customer pre-read, or a workshop-pack deck (its data, from the scenario library, the question bank and the pilot, lives here):
 * ?style=executive|customer_pre_read|discovery|build|pilot|readout|account_plan|account_briefing&variant=internal|customer.
 * The pre-read is always the customer's; the account plan and the account briefing (from the workshop's account position) always internal.
 * An internal one deck, discovery or build deck carries the concept movie when the Studio has drawn it for the current design. A deck for
 * the customer is checked for the account's identifiers, as the Cowork connector checks it.
 */
export const GET = api<Params<{ id: string }>>(async (user, request, { params }) => {
  const { id } = await params;
  const url = new URL(request.url);
  const style = url.searchParams.get('style') as DeckStyle;
  const pack = PACK_STYLES.includes(style);
  const one = style === 'executive';
  const briefing = style === 'account_briefing';
  if (!pack && !one && !briefing && style !== 'customer_pre_read') throw new BadRequest('Unknown deck.');
  const variant: DeckVariant = style === 'customer_pre_read' ? 'customer' : !INTERNAL_STYLES.includes(style) && url.searchParams.get('variant') === 'customer' ? 'customer' : 'internal';
  const w = await getWorkshop(user, id);
  if (briefing && !w.position) throw new BadRequest('This workshop has no account position: send one from Cowork with the account-position skill.');
  const known = briefing || pack || one ? await customerPosition(user, id) : {};
  const journey = briefing ? known.journey : undefined;
  const locale = requestLocale(request);
  if (style === 'customer_pre_read' && ((w.deck && !deckFresh(w, locale)) || (w.demoKit && !kitFresh(w, locale)))) {
    throw new BadRequest('The workshop has changed since this demo was designed.');
  }
  const tree = await readTree(user);
  const process = tree.processes.find((p) => p.id === w.processId);
  const customer = tree.customers.find((c) => c.id === w.customerId)?.name ?? w.context.customer;

  let media: DeckMedia | undefined;
  const kit = w.demoKit;
  if (variant === 'internal' && FILM_STYLES.includes(style) && kit?.media?.video && kit.media.visual === FILM_VISUAL && kit.media.key === filmKey(kit) && kitFresh(w, locale)) {
    const [data, poster] = await Promise.all([filmPart(user, w, 'video'), filmPart(user, w, 'poster')]);
    if (data && poster) media = { film: { data, poster, mime: 'video/mp4' } };
  }
  const rendered = await renderDeckBuffer({
    workshop: w, details: await serverDetails(w), locale, style, variant, displayCustomer: customer, imageSlots: false,
    pack: pack || one ? await deckPack(user, w, locale, known.position ?? null) : undefined, ...(media ? { media } : {}), ...(journey ? { journey } : {}),
    ...(briefing && w.position ? { personas: briefingPersonas(w.position, known.workshops) } : {}),
  });
  if (variant === 'customer') {
    const found = await customerDeckFindings(rendered.bytes, identifiersOf(process?.account));
    if (found.length) throw new BadRequest(`The customer deck contains ${findingsText(found)}. Find it under the same heading in the facilitator's copy or the executive deck, remove it from the workshop and make the deck again.`);
  }
  track(user, 'export.deck', { w: id, d: `${style} · ${variant}` });
  const name = `${deckBaseName(customer, w.name, style)}${variant === 'customer' && pack ? ` (${tFor(locale)('downloads.forCustomer')})` : ''}.pptx`;
  return new NextResponse(new Uint8Array(rendered.bytes), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'content-disposition': attachment(name),
      'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
      // What the customer copy left out, for the Downloads tab to say (counts and slide numbers only).
      ...(rendered.contactsRemoved ? { [CONTACTS_REMOVED_HEADER]: JSON.stringify(rendered.contactsRemoved) } : {}),
    },
  });
});
