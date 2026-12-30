import JSZip from 'jszip';
import { compute, figurePaths, getFigure, normaliseCase } from '../case';
import {
  budgetLines, capacityLine, cash, cashRange, complexityKey, constraintKey, costLines, type Fmt, figureLabel, figureText, goalKey, indicatorKey, kindKey, lineText, moneyAYear, movement,
  outcomeLine, paybackText, percent, profileKey, profileLine, returnLines, riskTerm, verdictText,
} from '../case/explain';
import { diagramSvg, type DiagramText } from '../diagram/layout';
import { decodeAsset, isBinary } from '../forge/assets';
import { tFor } from '../i18n/catalogs';
import { DEFAULT_LOCALE, isRtl, type Locale } from '../i18n/locales';
import type { User } from '../identity/session';
import { pluginSkill, routingNow, type Routing, type Workshop } from '../model';
import { readDemoServer } from '../mcp/servers';
import { addStudioSection } from '../share/export';
import { cmrAppPackage } from './cmr-app';
import { coworkPlugin, fileSlug, loadSkills, PLUGIN_CONNECTOR_LIMIT, PLUGIN_SKILL_LIMIT, serversUsed, coworkSkills, distinctSkills } from './plugin';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Folder names inside the pack stay ASCII. */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';

/**
 * The workshop pack: everything the workshop produced, readable offline by whoever takes it over, with the evidence as
 * uploaded and a `studio/` folder so someone else can import the whole workshop and carry on.
 * Headings and labels are in the person's language; the workshop's own content keeps the language it was written in.
 */
export async function factoryPack(user: User, workshop: Workshop, locale: Locale = DEFAULT_LOCALE): Promise<{ zip: Buffer; fileName: string }> {
  const t = tFor(locale);
  const words: DiagramText = { kind: (k) => t(`diagram.kind.${k}`), returnsTo: (label) => t('diagram.returnsTo', { label }) };
  const zip = new JSZip();
  const skills = await loadSkills(user, workshop, []);
  const c = workshop.case ? normaliseCase(workshop.case, t) : undefined;
  const r = c ? compute(c) : undefined;
  const f: Fmt | undefined = c ? { t, locale, currency: c.currency } : undefined;
  const cell = (s: string) => s.replace(/\|/g, '/').replace(/\r?\n/g, ' ');

  if (workshop.asIs) { zip.file('diagrams/today.svg', diagramSvg(workshop.asIs, t('diagram.today'), words)); zip.file('diagrams/today.json', JSON.stringify(workshop.asIs, null, 2)); }
  if (workshop.toBe) { zip.file('diagrams/with-agent.svg', diagramSvg(workshop.toBe, t('diagram.withAgent'), words)); zip.file('diagrams/with-agent.json', JSON.stringify(workshop.toBe, null, 2)); }
  if (c && r && f) {
    zip.file('case/case.json', JSON.stringify({ ...c, computed: r }, null, 2));
    const cap = capacityLine(c, r, f);
    const how = returnLines(c, r, f);
    zip.file('case/case.md', [
      `# ${t('factory.caseTitle', { name: r.headline?.name ?? workshop.context.process })}`, '',
      ...(c.headline ? [c.headline, ''] : []),
      [c.team.role, c.team.owner, c.team.industry, t(constraintKey[c.team.constraint])].filter(Boolean).join(' · '), '',
      ...(c.challenge ? [`**${t('case.challenge')}:** ${c.challenge}`, ''] : []),
      ...(c.solution ? [`**${t('case.solution')}:** ${c.solution}`, ''] : []),
      ...(c.complexity ? [`**${t('case.complexity')}:** ${t(complexityKey[c.complexity.level])}${c.complexity.reason ? ` — ${c.complexity.reason}` : ''}`, ''] : []),
      `## ${t('case.outcomesTitle')}`, '',
      `| ${t('case.col.goal')} | ${t('case.col.strategy')} | ${t('case.col.tactic')} | ${t('case.col.kpi')} | ${t('factory.movement')} | ${t('case.col.benefit')} | ${t('factory.workings')} |`, '|---|---|---|---|---|---|---|',
      ...c.outcomes.map((o, i) => {
        const l = outcomeLine(o, r.outcomes[i], f, riskTerm(c, r.risk));
        const money = r.outcomes[i].money;
        return `| ${cell(o.goal ? t(goalKey[o.goal]) : '')} | ${cell(o.strategy ?? '')} | ${cell(o.link)} | ${cell(`${o.headline ? '★ ' : ''}${o.name}${o.indicator ? ` (${t(indicatorKey[o.indicator])})` : ''}`)} | ${cell(movement(o, f))} | ${cell(`${t(kindKey[o.kind])}${money !== null ? `: ${moneyAYear(money, f)}` : ''}`)} | ${cell(l ? lineText(l) : '')} |`;
      }),
      ...(r.money > 0 ? ['', `**${t('case.totalBenefit')}:** ${cash(r.money, f)}${r.risk > 0 && r.gross > r.money ? ` — ${t('case.afterRisk', { risk: percent(r.risk, f, 1), gross: cash(r.gross, f) })}` : ''}`] : []),
      ...(cap ? ['', `${t('case.capacityTitle')}: ${lineText(cap)}${c.team.use ? ` — ${c.team.use}` : ''}`] : []),
      '', `## ${t('case.costTitle')}`, '',
      ...r.profiles.map((p) => `- ${p.key === 'team' && c.team.role ? c.team.role : t(profileKey[p.key])}: ${lineText(profileLine(c, p, f))}`),
      ...costLines(c, r, f).map((l) => `- ${lineText(l)}`),
      ...(how ? ['', `## ${t('case.return.howTitle')}`, '',
        ...(how.benefit ? [`- ${t('case.return.benefitLine')}: ${lineText(how.benefit)}`] : []),
        `- ${t('case.return.netLine')}: ${lineText(how.net)}`, `- ${t('case.return.roiLine')}: ${lineText(how.roi)}`, `- ${t('case.return.paybackLine')}: ${lineText(how.payback)}`] : []),
      '', `**${verdictText(c, r, f)}**`, '',
      `## ${t('case.budgetTitle')}`, '', ...budgetLines(c, r, f).map((l) => `- ${l}`), '',
      `## ${t('case.sourcesTitle')}`, '',
      `| ${t('factory.figure')} | ${t('factory.value')} | ${t('factory.basis')} | ${t('factory.source')} |`, '|---|---|---|---|',
      ...figurePaths(c).map((p) => {
        const fig = getFigure(c, p)!;
        return `| ${cell(figureLabel(c, p, f))} | ${cell(figureText(c, p, f))} | ${t(`case.basis.${fig.basis}`)} | ${cell([fig.quote && `“${fig.quote}”`, fig.source].filter(Boolean).join(' '))} |`;
      }),
      '', t('factory.planningNote'),
    ].join('\n'));
  }
  for (const s of skills) for (const f of s.files) zip.file(`skills/${s.ref.name}/${f.path}`, isBinary(f.body) ? decodeAsset(f.body).bytes : f.body);
  const packaged = distinctSkills(coworkSkills(skills));
  if (packaged.length && (packaged.length > PLUGIN_SKILL_LIMIT || serversUsed(workshop, packaged).length > PLUGIN_CONNECTOR_LIMIT)) {
    // Never lose the importable workshop because the optional companion plugin would exceed Cowork's limits.
    zip.file('plugin/README.txt', t('field.overLimit'));
  } else if (skills.some((s) => pluginSkill(s.ref))) {
    const plugin = await coworkPlugin(user, workshop, skills, { locale });
    zip.file(`plugin/${plugin.fileName}`, plugin.zip);
  }
  for (const s of workshop.suggestions.filter((x) => routingNow(x.routing) === 'cmr')) {
    const app = await cmrAppPackage(workshop, s.id, locale);
    zip.file(`apps/${app.fileName}`, app.zip);
  }
  for (const server of workshop.servers) {
    const folder = `tools/${slug(server.name)}`;
    zip.file(`${folder}/tools.json`, JSON.stringify({ tools: server.tools ?? [] }, null, 2));
    if (server.kind === 'demo' && server.token) {
      const demo = await readDemoServer(server.token);
      if (demo) {
        zip.file(`${folder}/data-model.json`, JSON.stringify(Object.fromEntries(Object.entries(demo.seed).map(([k, rows]) => [k, { fields: Object.keys(rows[0] ?? {}), sample: rows.slice(0, 5) }])), null, 2));
        zip.file(`${folder}/operations.json`, JSON.stringify(demo.tools.map((x) => ({ name: x.name, op: x.op, example: x.example })), null, 2));
      }
    }
    zip.file(`${folder}/README.md`, `# ${server.name}\n\n${server.kind === 'demo' ? t('factory.demoReadme', { system: server.system ?? t('export.systemOfRecord') }) : t('factory.connectedReadme')}\n`);
  }
  const files = await addStudioSection(zip, user, workshop);
  const link = (name: string, file?: string) => (file ? `[${name.replace(/[[\]]/g, '')}](${encodeURI(file.slice('evidence/'.length))})` : name);
  zip.file('evidence/index.md', [`# ${t('factory.evidenceTitle')}`, '', `| ${t('factory.file')} | ${t('factory.read')} | ${t('factory.note')} |`, '|---|---|---|',
    ...workshop.evidence.map((e) => `| ${link(e.name, files.get(e.id)).replace(/\|/g, '/')} | ${e.status} | ${e.note.replace(/\|/g, '/')} |`)].join('\n'));

  const routing = (r: Routing) => t(`skills.routing.${routingNow(r)}`);
  const skillRows = workshop.suggestions.map((s) => `<tr><td><b>${esc(s.title)}</b><br><small>${esc(s.job)}</small></td><td>${esc(routing(s.routing))}</td><td>${esc(s.triggers.slice(0, 3).join(' · '))}</td></tr>`).join('');
  const caseRows = c && r && f ? [
    [r.headline?.name ?? t('case.headlineOutcome'), r.headline ? movement(r.headline, f) : '—'],
    ...(r.money > 0 ? [[t('case.worthLabel'), moneyAYear(r.money, f)]] : r.atStake ? [[t('case.atStake'), `${r.atStake.amount === null ? t('case.stake.notQuantified') : cash(r.atStake.amount, f)} · ${r.atStake.label}`]] : []),
    [t('case.costLabel'), r.year ? cashRange(r.year, f) : '—'],
    ...(r.ret ? [[t('case.return.net'), cash(r.ret.net.low, f)], [t('case.return.roi'), percent(r.ret.roi.low, f)], [t('case.return.payback'), paybackText(r.ret, f)]] : []),
    [t('case.chartTitle'), verdictText(c, r, f)],
  ].map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('') : '';
  const date = new Date().toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  zip.file('index.html', `<!doctype html><html lang="${esc(locale)}"${isRtl(locale) ? ' dir="rtl"' : ''}><head><meta charset="utf-8"><title>${esc(workshop.context.customer)} — ${esc(workshop.context.process)}</title>
<style>body{font-family:"Segoe UI","Yu Gothic UI","Malgun Gothic","Microsoft YaHei UI",Arial,sans-serif;margin:32px auto;padding:0 24px;color:#0f1725;max-width:1200px}h1{margin:0;padding:24px;border-radius:16px;background:linear-gradient(#c2e6fd,#e7f4fa)}h2{margin-top:32px}a{color:#1356a0}table{border-collapse:collapse;width:100%}th{background:#f1f8fc}td,th{border-bottom:1px solid #d4e3ed;padding:8px;text-align:start;vertical-align:top}.muted{color:#41556f}.svg{overflow:auto;border:1px solid #d4e3ed;border-radius:12px;direction:ltr}html:lang(he) body{font-family:"Segoe UI","Noto Sans Hebrew",Arial,sans-serif}html:lang(ar) body{font-family:"Segoe UI",Tahoma,"Noto Sans Arabic","Geeza Pro",Arial,sans-serif}</style></head><body>
<h1>${esc(workshop.context.customer)} · ${esc(workshop.context.process)}</h1><p class="muted">${esc(t('factory.exported', { name: workshop.name, date }))}</p>
${workshop.summary ? `<p><b>${esc(workshop.summary.headline)}</b></p><ul>${workshop.summary.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
${c && r ? `<h2>${esc(t('factory.caseTitle', { name: r.headline?.name ?? workshop.context.process }))}</h2><table>${caseRows}</table><p class="muted">${esc(t('factory.planningShort'))}</p>` : ''}
${workshop.asIs ? `<h2>${esc(t('diagram.today'))}</h2><div class="svg">${diagramSvg(workshop.asIs, undefined, words)}</div>` : ''}
${workshop.toBe ? `<h2>${esc(t('diagram.withAgent'))}</h2><div class="svg">${diagramSvg(workshop.toBe, undefined, words)}</div>` : ''}
<h2>${esc(t('factory.skills'))}</h2><table><tr><th>${esc(t('factory.skill'))}</th><th>${esc(t('factory.routing'))}</th><th>${esc(t('factory.triggers'))}</th></tr>${skillRows}</table>
<p>${t('factory.forgedPackages', { list: skills.map((s) => `<a href="skills/${esc(s.ref.name)}/SKILL.md">${esc(s.ref.name)}</a>`).join(', ') || esc(t('factory.noneYet')) })}</p>
<h2>${esc(t('factory.tools'))}</h2><ul>${workshop.servers.map((s) => `<li>${esc(s.name)} — ${s.toolNames.map(esc).join(', ')}</li>`).join('') || `<li>${esc(t('factory.noServers'))}</li>`}</ul>
<p class="muted">${esc(t('factory.importLine'))}</p>
</body></html>`);
  zip.file('README.md', [
    `# ${t('factory.readmeTitle', { customer: workshop.context.customer, process: workshop.context.process })}`, '', t('factory.readmeOpen'), '',
    `- ${t('factory.readmeCase')}`, `- ${t('factory.readmeDiagrams')}`, `- ${t('factory.readmeSkills')}`,
    `- ${t('factory.readmePlugin')}`, `- ${t('factory.readmeTools')}`, `- ${t('factory.readmeEvidence')}`, `- ${t('factory.readmeStudio')}`, '',
    t('factory.importLine'), '',
  ].join('\n'));
  const name = `${fileSlug(workshop.context.customer) || 'customer'}-${fileSlug(workshop.context.process) || 'process'}`;
  return { zip: await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }), fileName: `${name}-agent-factory.zip` };
}
