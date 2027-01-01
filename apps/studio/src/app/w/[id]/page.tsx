import { WorkshopView } from '@/components/workshop';

/** The workshop page, /w/<id>: one workshop's tabs, or an organisation's account plan read-only. Anonymous visitors are sent to sign in. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WorkshopView id={id} />;
}
