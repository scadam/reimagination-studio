'use client';

import { ChevronDown, ChevronRight, Sparkles } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { compactMoney } from '@/lib/case';
import type { Harvest, HarvestFit, HarvestGroup, HarvestItem, Realness } from '@/lib/scenario-library/harvest';
import type { Candidate } from '@/lib/scenario-library/promotions';
import { useT } from '../i18n';
import { Badge, Button, Card, cx, Empty } from '../ui';
import { labels } from './format';
import { SearchBox, Segmented, SortHead, useSort } from './parts';

type Tone = 'gray' | 'blue' | 'green' | 'amber' | 'purple';
/** How many groups show before "Show all". */
const FIRST = 15;
/** The most skills one promotion takes: the lead and seven others. */
const MOST = 8;
const FIT_TONE: Record<HarvestFit, Tone> = { promote: 'green', consider: 'blue', early: 'gray', promoted: 'purple', covered: 'gray', sample: 'gray' };
const REAL_TONE: Record<Realness, Tone> = { real: 'green', some: 'blue', library: 'gray', none: 'amber' };

/** Which groups the list shows: those to work on (strong, worth a look and early), those of one fit, or all of them. */
type Choice = 'work' | 'promote' | 'consider' | 'promoted' | 'covered' | 'all';
const CHOICES: Choice[] = ['work', 'promote', 'consider', 'promoted', 'covered', 'all'];
const FITS: Record<Choice, HarvestFit[] | null> = {
  work: ['promote', 'consider', 'early'], promote: ['promote'], consider: ['consider'], promoted: ['promoted'], covered: ['covered'], all: null,
};
/**
 * Whether a group belongs to a choice, by its fit. Under "To work on" a search looks at every group, so that someone looking for a skill
 * by name finds it even when it is promoted or in the library already.
 */
const inChoice = (g: HarvestGroup, choice: Choice, searching: boolean) => {
  const fits = choice === 'work' && searching ? null : FITS[choice];
  return !fits || fits.includes(g.fit);
};

const keyOf = (c: Candidate) => `${c.owner}/${c.workshopId}/${c.skill}`;
/** A skill as promote takes it, without what the harvest knows of it. */
const candidate = ({ owner, workshopId, skill, title, customer, process, sample, passed, updatedAt }: HarvestItem): Candidate =>
  ({ owner, workshopId, skill, title, customer, process, sample, passed, updatedAt });
/** A group's skills, its lead first. */
const skillsOf = (g: HarvestGroup): HarvestItem[] => [g, ...g.similar];
/** The latest change to any skill of a group. */
const latest = (g: HarvestGroup) => g.similar.reduce((at, s) => (s.updatedAt > at ? s.updatedAt : at), g.updatedAt);
/** What the page calls the person who forged a skill: their name, else their email address; empty when neither is known. */
const nameOf = (i: HarvestItem) => i.person.name || i.person.email;
/** Whether a skill can go into a group's promotion: not one already promoted, and not the sample's, which is promoted on its own. */
const promotable = (i: HarvestItem) => !i.promotion && !i.sample;

/** How each column sorts the groups. The sample's skills have no score, so they go last. */
const COLUMNS = {
  score: (g: HarvestGroup) => (g.fit === 'sample' ? null : g.score),
  skill: (g: HarvestGroup) => g.title,
  customer: (g: HarvestGroup) => g.customer,
  person: (g: HarvestGroup) => nameOf(g) || null,
  updated: (g: HarvestGroup) => Date.parse(latest(g)),
};

/**
 * What to promote next, on the Scenario library tab: every Cowork skill forged in the Studio, grouped with the skills alike and scored by
 * how much it would add to the library, real evidence first (lib/scenario-library/harvest.ts). Each row says who made it and
 * why it scores as it does; the columns sort and the list filters. A group is promoted as one: its lead, the most real of its skills, and
 * the other skills chosen under it, eight at most. Without `promote` (a service owner who is not one of the library's promoters) the
 * list is the same, without the buttons to promote.
 */
export function HarvestList({ harvest, promote, busy, running }: {
  harvest: Harvest | null; promote?: (lead: Candidate, members: Candidate[]) => void; busy: string | null; running: Set<string>;
}) {
  const { t, locale } = useT();
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState<Choice>('work');
  const [realOnly, setRealOnly] = useState(false);
  const [person, setPerson] = useState('');
  const [industry, setIndustry] = useState('');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  // What the service owner chose for the members of a group, by skill; a skill not in it follows the default.
  const [picked, setPicked] = useState<Map<string, boolean>>(new Map());
  const searching = query.trim().length > 0;

  // The people who forged the skills and the industries they were forged for, for the two lists, with how many skills each has.
  const { people, industries } = useMemo(() => {
    const byOwner = new Map<string, { owner: string; name: string; email: string; skills: number }>();
    const byIndustry = new Map<string, number>();
    for (const i of (harvest?.groups ?? []).flatMap(skillsOf)) {
      const p = byOwner.get(i.owner) ?? { owner: i.owner, name: i.person.name, email: i.person.email, skills: 0 };
      p.skills++;
      byOwner.set(i.owner, p);
      if (i.industry) byIndustry.set(i.industry.name, (byIndustry.get(i.industry.name) ?? 0) + 1);
    }
    const names = new Map<string, number>();
    for (const p of byOwner.values()) if (p.name) names.set(p.name, (names.get(p.name) ?? 0) + 1);
    // Two people of the same name are told apart by their email addresses.
    const list = [...byOwner.values()].map((p) => ({ ...p, label: p.name && (names.get(p.name) ?? 0) > 1 && p.email ? `${p.name} · ${p.email}` : p.name || p.email }));
    return {
      people: list.sort((a, b) => (a.label ? 0 : 1) - (b.label ? 0 : 1) || a.label.localeCompare(b.label, locale)),
      industries: [...byIndustry].sort(([a], [b]) => a.localeCompare(b, locale)),
    };
  }, [harvest, locale]);

  // A group is listed when one of its skills matches the search and the filters; the choice goes by the group's own fit.
  const matching = useMemo(() => {
    const words = query.toLocaleLowerCase(locale).split(/\s+/).filter(Boolean);
    const matches = (i: HarvestItem) => (!realOnly || i.realness === 'real') && (!person || i.owner === person) && (!industry || i.industry?.name === industry)
      && words.every((w) => [i.title, i.skill, i.customer, i.process, i.summary ?? '', i.person.name, i.person.email].join(' ').toLocaleLowerCase(locale).includes(w));
    return (harvest?.groups ?? []).filter((g) => skillsOf(g).some(matches));
  }, [harvest, query, realOnly, person, industry, locale]);
  const rows = useMemo(() => matching.filter((g) => inChoice(g, choice, searching)), [matching, choice, searching]);
  const counts = useMemo(() => new Map(CHOICES.map((c) => [c, matching.filter((g) => inChoice(g, c, searching)).length])), [matching, searching]);
  const { sorted, sort, toggle } = useSort(rows, COLUMNS, { key: 'score', dir: 'desc' });

  const flip = (key: string) => setOpen((o) => { const next = new Set(o); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const pick = (s: HarvestItem, on: boolean) => setPicked((p) => new Map(p).set(keyOf(s), on));
  /** The other skills that go into a group's promotion: those chosen, else the best that can be promoted, seven at most. */
  const membersOf = (g: HarvestGroup) => g.similar.filter(promotable).filter((s, i) => picked.get(keyOf(s)) ?? i < MOST - 1).slice(0, MOST - 1);
  const choiceLabel = (c: Choice) => (c === 'work' ? t('admin.library.choice.work') : c === 'promote' ? t('admin.library.choice.promote') : c === 'all' ? t('admin.library.choice.all') : t(`admin.library.fit.${c}`));
  const unnamed = t('admin.library.unnamed');

  return (
    <section className="space-y-2" aria-labelledby="harvest-h">
      <div className="min-w-0 max-w-3xl">
        <h3 id="harvest-h" className="eyebrow">{t('admin.library.next')}</h3>
        {harvest && harvest.skills > 0 && <p className="mt-0.5 text-xs text-muted">{t('admin.library.nextHint', { skills: harvest.skills, kinds: harvest.groups.length })}</p>}
      </div>
      {!harvest ? <p className="text-sm text-muted">{t('admin.loading')}</p> : !harvest.skills ? <Card><Empty icon={<Sparkles className="size-6 text-muted" />} title={t('admin.library.noCandidates')} /></Card> : (
        <>
          <div className="space-y-2">
            <Segmented
              value={choice} onChange={setChoice} label={t('admin.library.show')}
              options={CHOICES.map((c) => ({ value: c, label: <>{choiceLabel(c)} <span className="text-xs opacity-60">{(counts.get(c) ?? 0).toLocaleString(locale)}</span></> }))}
            />
            <div className="flex flex-wrap items-center gap-2">
              <SearchBox className="w-80" value={query} onChange={setQuery} placeholder={t('admin.library.find')} />
              <button
                type="button" aria-pressed={realOnly} onClick={() => setRealOnly((v) => !v)}
                className={cx('h-8 rounded-lg border px-2.5 text-sm', realOnly ? 'border-brand/40 bg-brand-soft font-medium text-brand-dark' : 'border-line bg-white text-muted hover:text-ink')}
              >{t('admin.library.realOnly')}</button>
              <FilterSelect
                value={person} onChange={setPerson} label={t('admin.library.col.person')} any={t('admin.library.anyone')}
                options={people.map((p) => ({ value: p.owner, label: p.label || unnamed, count: p.skills }))}
              />
              {industries.length > 0 && (
                <FilterSelect
                  value={industry} onChange={setIndustry} label={t('admin.library.industry')} any={t('admin.library.anyIndustry')}
                  options={industries.map(([name, skills]) => ({ value: name, label: name, count: skills }))}
                />
              )}
            </div>
          </div>
          <Card className="overflow-hidden p-0">
            {/* Fixed columns, so that long names are cut short and Promote stays in view at a laptop's width. */}
            <table className="w-full table-fixed text-start text-sm">
              <thead>
                <tr>
                  <SortHead id="score" label={t('admin.library.col.fit')} sort={sort} toggle={toggle} className="w-28 ps-4" />
                  <SortHead id="skill" label={t('admin.library.col.skill')} sort={sort} toggle={toggle} />
                  <SortHead id="customer" label={t('admin.library.col.customer')} sort={sort} toggle={toggle} className="w-40 max-md:hidden xl:w-48" />
                  <SortHead id="person" label={t('admin.library.col.person')} sort={sort} toggle={toggle} className="w-36 max-md:hidden xl:w-40" />
                  <SortHead id="updated" label={t('admin.library.col.updated')} sort={sort} toggle={toggle} className="w-24 max-md:hidden" />
                  <th className="sticky top-0 z-10 w-44 bg-white shadow-[0_1px_0_var(--color-line)]" />
                </tr>
              </thead>
              <tbody>
                {(all ? sorted : sorted.slice(0, FIRST)).map((g) => {
                  const key = keyOf(g);
                  const expanded = open.has(key);
                  const members = membersOf(g);
                  const chosen = new Set(members.map(keyOf));
                  // More skills alike than one promotion takes: the best are chosen, and the page says so.
                  const capped = g.similar.filter(promotable).length > MOST - 1;
                  const others = [...new Map(g.similar.filter((s) => s.owner !== g.owner).map((s) => [s.owner, nameOf(s) || unnamed])).values()];
                  return (
                    <Fragment key={key}>
                      <tr className="border-t border-line hover:bg-white/70">
                        <td className="px-4 py-3 align-top">
                          <Badge tone={FIT_TONE[g.fit]}>{t(`admin.library.fit.${g.fit}`)}</Badge>
                          {g.fit !== 'sample' && <Score item={g} className="mt-1" />}
                        </td>
                        <td className="px-2 py-3 align-top">
                          <span className="flex min-w-0 items-center gap-1.5">
                            {g.similar.length > 0 && <Badge tone="purple" className="shrink-0" title={t('admin.library.leadHint')}>{t('admin.library.lead')}</Badge>}
                            <span className="truncate font-medium text-ink" title={g.title}>{g.title}</span>
                          </span>
                          {g.summary && <span className="mt-0.5 line-clamp-2 text-xs text-muted" title={g.summary}>{g.summary}</span>}
                          <Reasons item={g} />
                          {g.similar.length > 0 && (
                            <button type="button" aria-expanded={expanded} onClick={() => flip(key)} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                              {expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5 rtl:rotate-180" />}{t('admin.library.alike', { count: g.similar.length })}
                            </button>
                          )}
                        </td>
                        <td className="px-2 py-3 align-top max-md:hidden"><Who item={g} /></td>
                        <td className="px-2 py-3 align-top max-md:hidden"><Person item={g} others={others} /></td>
                        <td className="px-2 py-3 align-top max-md:hidden"><When iso={latest(g)} /></td>
                        <td className="px-4 py-3 text-end align-top">
                          {g.promotion ? <Status item={g} /> : promote && (
                            <Button
                              size="sm" variant={g.fit === 'promote' ? 'primary' : 'ghost'} busy={busy === key} disabled={running.has(key)} icon={<Sparkles className="size-3.5" />}
                              title={members.length ? [t('admin.library.promoteGroupHint'), capped ? t('admin.library.cap', { max: MOST, best: MOST - 1 }) : ''].filter(Boolean).join(' ') : undefined}
                              onClick={() => promote(candidate(g), members.map(candidate))}
                            >{members.length ? t('admin.library.promoteGroup', { count: members.length + 1 }) : t('admin.library.promoteButton')}</Button>
                          )}
                        </td>
                      </tr>
                      {expanded && g.similar.map((s) => {
                        const sKey = keyOf(s);
                        const on = chosen.has(sKey);
                        return (
                          <tr key={sKey} className="border-t border-line/60 bg-white/40">
                            <td className="px-4 py-2 align-top">{s.fit !== 'sample' && <Score item={s} />}</td>
                            <td className="px-2 py-2 align-top">
                              <span className="block truncate text-[13px] text-ink" title={s.title}>{s.title}</span>
                              <Reasons item={s} own />
                            </td>
                            <td className="px-2 py-2 align-top max-md:hidden"><Who item={s} /></td>
                            <td className="px-2 py-2 align-top max-md:hidden"><Person item={s} /></td>
                            <td className="px-2 py-2 align-top max-md:hidden"><When iso={s.updatedAt} /></td>
                            <td className="px-4 py-2 text-end align-top">
                              {s.promotion ? <Status item={s} /> : !g.promotion && promote && (
                                <label className={cx('inline-flex items-center gap-1.5 text-xs', on ? 'text-ink' : 'text-muted')}>
                                  <input
                                    type="checkbox" checked={on} onChange={(e) => pick(s, e.target.checked)} className="size-4 accent-brand"
                                    disabled={!promotable(s) || running.has(sKey) || (!on && members.length >= MOST - 1)}
                                  />
                                  {t('admin.library.include')}
                                </label>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {expanded && capped && !g.promotion && promote && (
                        <tr className="border-t border-line/60 bg-white/40">
                          <td colSpan={6} className="px-4 py-2 text-xs text-muted">{t('admin.library.cap', { max: MOST, best: MOST - 1 })}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {!sorted.length && <tr><td colSpan={6} className="px-4 py-6 text-center text-sm text-muted">{t('admin.library.noMatch')}</td></tr>}
              </tbody>
            </table>
            {!all && sorted.length > FIRST && (
              <div className="flex justify-center border-t border-line px-4 py-2">
                <Button size="sm" variant="ghost" onClick={() => setAll(true)}>{t('admin.library.showAll', { count: sorted.length })}</Button>
              </div>
            )}
          </Card>
        </>
      )}
    </section>
  );
}

/** A list that narrows the skills to one person or industry, each with how many skills it has; the first option keeps them all. */
function FilterSelect({ value, onChange, label, any, options }: {
  value: string; onChange: (v: string) => void; label: string; any: string; options: { value: string; label: string; count: number }[];
}) {
  const { locale } = useT();
  const text = (o: { label: string; count: number }) => `${o.label} (${o.count.toLocaleString(locale)})`;
  const chosen = options.find((o) => o.value === value);
  return (
    // The chosen option's whole text is its tooltip, for when the box is narrower than the text.
    <select
      value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} title={chosen ? text(chosen) : label}
      className="h-8 max-w-56 rounded-lg border border-line bg-white px-2 text-sm outline-none focus:border-brand"
    >
      <option value="">{any}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{text(o)}</option>)}
    </select>
  );
}

/** A skill's score out of 100, with its five parts on hover. */
function Score({ item, className }: { item: HarvestItem; className?: string }) {
  const { t } = useT();
  return (
    <span className={cx('block w-fit cursor-help text-[11px] tabular-nums text-muted underline decoration-dotted underline-offset-2', className)} title={t('admin.library.parts', item.parts)}>
      {t('admin.library.score', { score: item.score })}
    </span>
  );
}

/** A skill's organisation, with the sample's mark, and its team or process. */
function Who({ item }: { item: HarvestItem }) {
  const { t } = useT();
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="min-w-0 truncate" title={item.customer}>{item.customer}</span>
        {item.sample && <Badge tone="gray" className="shrink-0">{t('admin.library.sample')}</Badge>}
      </span>
      <span className="block truncate text-xs text-muted" title={item.process}>{item.process}</span>
    </>
  );
}

/** Who forged a skill: their name with their email on hover, else their email, else Unnamed; on a group's row, the others who made skills in it. */
function Person({ item, others = [] }: { item: HarvestItem; others?: string[] }) {
  const { t } = useT();
  const name = nameOf(item);
  return (
    <>
      <span className={cx('block truncate', !name && 'text-muted')} title={item.person.email || undefined}>{name || t('admin.library.unnamed')}</span>
      {others.length > 0 && <span className="block truncate text-xs text-muted" title={others.join(', ')}>{t('admin.library.others', { count: others.length })}</span>}
    </>
  );
}

/** When a skill, or the latest of a group's skills, last changed: how long ago, with the date and time on hover. */
function When({ iso }: { iso: string }) {
  const { t, f } = useT();
  return <span className="whitespace-nowrap text-xs text-muted" title={f.dateTime(iso)}>{labels(t).ago(iso)}</span>;
}

/** Where the promotion of a skill is: being promoted, ready to publish, or published. */
function Status({ item }: { item: HarvestItem }) {
  const { t } = useT();
  const status = item.promotion?.status;
  return <span className="text-xs text-muted">{t(`admin.library.promotion.${status === 'published' ? 'published' : status === 'running' ? 'running' : 'ready'}`)}</span>;
}

/**
 * Why a skill scores as it does, as chips: how real it is first, then up to three facts of the organisation's evidence, then its use with the
 * organisation, then how it compares with the library and how many organisations have a skill alike, and last what holds it back. A skill listed
 * under its group (`own`) shows only what is its own: the library comparison and the organisations are on the group's row.
 */
function Reasons({ item, own = false }: { item: HarvestItem; own?: boolean }) {
  const { t, locale } = useT();
  const chips: { text: string; tone: Tone; title?: string }[] = [];
  // A demo organisation's evidence does not count, and its own chip says so; the sample is marked in the organisation's column.
  if (item.kind === 'demo') chips.push({ text: t('admin.library.why.demoCustomer'), tone: 'gray', title: t('admin.library.why.demoCustomerHint') });
  else if (!item.sample) chips.push({ text: t(`admin.library.real.${item.realness}`), tone: REAL_TONE[item.realness], title: t(`admin.library.realHint.${item.realness}`) });
  if (item.kind === 'real' || item.kind === 'review') {
    const e = item.evidence;
    const grounded = e.grounded ?? 0;
    const facts = [
      e.files > 0 ? t('admin.library.why.files', { count: e.files }) : '',
      e.notes ? t('admin.library.why.notes') : '',
      grounded >= 0.3 ? t('admin.library.why.grounded', { pct: Math.round(grounded * 100) }) : '',
      e.firm > 0 ? t('admin.library.why.firm', { count: e.firm }) : '',
    ].filter(Boolean);
    for (const text of facts.slice(0, 3)) chips.push({ text, tone: 'gray' });
  }
  if (item.imported) chips.push({ text: t('admin.library.why.imported'), tone: 'blue' });
  if (item.downloads > 0) chips.push({ text: t('admin.library.why.downloaded', { count: item.downloads }), tone: 'blue' });
  if (item.demos > 0) chips.push({ text: t('admin.library.why.demos', { count: item.demos }), tone: 'blue' });
  if (item.value) chips.push({ text: t('admin.library.why.value', { amount: compactMoney(item.value.amount, item.value.currency, locale) }), tone: 'blue' });
  if (item.pipeline) chips.push({ text: t('admin.library.why.pipeline'), tone: 'blue' });
  if (!own) {
    const n = item.nearest;
    const closest = n ? t('admin.library.why.closest', { title: n.title, pct: Math.round(n.alike * 100) }) : undefined;
    if (!n) chips.push({ text: t('admin.library.why.notCompared'), tone: 'gray' });
    else if (n.level === 'new') chips.push({ text: t('admin.library.why.new'), tone: 'green', title: closest });
    else if (n.level === 'close') chips.push({ text: t('admin.library.why.close', { title: n.title }), tone: 'amber', title: closest });
    else chips.push({ text: t('admin.library.why.covered', { title: n.title }), tone: 'gray', title: closest });
    if (item.customers >= 2) chips.push({ text: t('admin.library.why.customers', { count: item.customers }), tone: 'blue' });
  }
  if (item.kind === 'review') chips.push({ text: t('admin.library.why.reviewCustomer'), tone: 'amber', title: t('admin.library.why.reviewCustomerHint') });
  if (item.passed === false) chips.push({ text: t('admin.library.why.checksFailed'), tone: 'amber' });
  return (
    <span className="mt-1.5 flex flex-wrap gap-1">
      {chips.map((c) => <Badge key={c.text} tone={c.tone} title={c.title}>{c.text}</Badge>)}
    </span>
  );
}
