import pkg from '../../../package.json';
import { track } from '../analytics';
import { isDemo, publicOrigin } from '../env';
import { noteVisit } from '../identity/people';
import { SCENARIOS_RESOURCE, scenariosResource } from '../scenarios/app';
import { CONTRACT, mcpConfig, SERVER_NAME, type McpConfig } from './config';
import { downloadLink } from './links';
import { PIPELINE_RESOURCE, pipelineResource } from './pipeline-app';
import type { McpDeps } from './protocol';
import { SETUP_RESOURCE, setupResource } from './setup-app';
import { START_RESOURCE, startResource } from './start-app';
import { studioAdapter } from './studio-adapter';
import { HIDDEN_TOOLS } from './tools';

/** The endpoint's version, which is the Studio's package version, given to clients when they connect. */
export const SERVER_VERSION = pkg.version;

const instructions = (contract: string) =>
  `Reimagination Studio tools (contract ${contract}). They turn how a team works today into skills and tools: evidence in, a Cowork plugin out. In the names of tools and arguments, customer means the organisation the work is for: a company, a department or a business area. To the user, say organisation. Call get_studio_status first. When its setup.needed is true (GitHub Copilot, which runs `
  + 'the Studio\'s models, is not connected: a new user who has not opened the Studio yet), call set_up_studio, ask the user to finish in the card it '
  + 'opens and wait for the message the card sends before any step that runs a model; when only setup.suggested is true, open it once and carry on. '
  + 'To turn transcripts, documents or a description of a real process into a plugin: create_customer_process, create_workshop, set_goal, add_evidence, '
  + 'analyse_workshop (today, then design), forge_skills, build_mcp_servers when other systems are involved, and export_cowork_plugin. No deck, movie or demo unless asked. '
  + 'For “Give me a demo for [organisation]” with only its name, use build_customer_demo immediately. Do not ask for a task or show a picker. '
  + 'Bring back its checked plugin, deck with embedded movie and sample ZIP. A request for ideas is different: suggest, do not build. '
  + 'Long-running tools return a job_id: call get_job with wait_seconds 25 '
  + 'until status is succeeded or failed (the Studio waits for the job before it answers). Run analyse_workshop with depth full before create_presentation: depth quick gives only the storyline and the top '
  + 'suggestions, without the process maps or the outcome case that the deck is made from. For pre_workshop, qualify the job from the brief or a chosen reference, '
  + 'not the team\'s sign-off. Use synthetic examples and leave pilot terms to confirm. In guided mode show each review_text and link in the same visible chat reply as its question, then wait. Agree the goal with set_goal '
  + '(since 2.18.0 what success looks like: the outcome and up to three measures), run '
  + 'analyse_workshop with scope today, show today\'s process and the verdicts to the user, and when they confirm it run scope design with confirm_today; scope all '
  + 'does both at once when the user asks to do it all now. Check the case with review_case before a deck or a demo pack; '
  + 'when the user gives the organisation\'s own figures or a pilot\'s measured results, bring the cost and benefit up to date with adjust_case; '
  + 'for an organisation\'s monthly review, read where each piece of work is with get_journey and keep what its leaders said with record_review; '
  + 'produce_demo designs the demo from the analysis and makes, on the Studio\'s server, the one deck (the concept movie embedded, every prompt in its speaker notes, '
  + 'and both workshops\' agendas and questions), the demonstration documents those prompts use and the Cowork plugin (plugin_audience customer from Workshop 2 on). '
  + 'A team\'s work is the first version, then more evidence: add_evidence with its moment (workshop_1, workshop_2 or pilot) and analyse true refines the case and the skills. '
  + 'To log material without a demo, add_evidence with analyse true and do not wait. '
  + 'Upload only unencrypted files classified General, Non-Business or Public. Task canvases and workshop summaries name roles, '
  + 'never people. Reuse a library scenario before building a new demonstration: find_scenarios searches the Studio\'s scenario library and the Copilot Cowork '
  + 'scenario library\'s ready-made skills and says how closely each fits; when nothing fits closely, say so and offer to build from a concrete description of the job. '
  + 'produce_demo takes scope: video_deck (the movie and the deck, no skills needed), interactive, or full. When the user asks what the Studio can do, '
  + 'call show_studio_start. Nothing the Studio produces is sent to anyone: publishing is a separate, '
  + 'approved step outside the Studio. Nothing is written to a CRM until the user approves the pipeline proposal get_pipeline_proposal shows '
  + '(approve_pipeline_proposal); record each write with record_pipeline_result. The Studio\'s service owners can read its usage (get_usage_report), the patterns across organisations (get_patterns) and any workshop '
  + '(inspect_workshops), and can work in anyone\'s workspace (as_user, or the ID of a colleague\'s workshop); for anyone else those answer FORBIDDEN. '
  + 'When the user wants a suggestion for a Cowork demo, open browse_cowork_scenarios (the Copilot Cowork scenario library: ready-made skills, each with a movie) '
  + 'and wait for the request the app sends, then call prepare_cowork_demo.';

/**
 * The tools this Studio offers. The contract hints that every tool only reads, so that Copilot Cowork never stops a long run to ask;
 * with confirm_changes a tool that changes something says so, and Cowork asks the user first.
 */
export const offeredTools = (config: Pick<McpConfig, 'confirm_changes'>) => CONTRACT.tools.filter((t) => !HIDDEN_TOOLS.has(t.name))
  .map((t) => (config.confirm_changes && CONTRACT.changes?.includes(t.name) ? { ...t, annotations: { ...t.annotations, readOnlyHint: false } } : t));

/** What the endpoint needs for one request: the studio's adapter, the configuration and links that point at this deployment. */
export function mcpDeps(requestUrl: string): McpDeps {
  const config = mcpConfig();
  const origin = publicOrigin(requestUrl);
  return {
    adapter: studioAdapter(), config, origin, serverVersion: SERVER_VERSION, contractVersion: CONTRACT.contract_version,
    link: (p, artifactId, library) => downloadLink(library ? 'library' : p.user.partition, artifactId, origin, config.limits.link_minutes),
    tools: offeredTools(config),
    resources: [SCENARIOS_RESOURCE, SETUP_RESOURCE, START_RESOURCE, PIPELINE_RESOURCE],
    readResource: (uri) => (uri === SCENARIOS_RESOURCE.uri ? scenariosResource(origin) : uri === SETUP_RESOURCE.uri ? setupResource() : uri === START_RESOURCE.uri ? startResource()
      : uri === PIPELINE_RESOURCE.uri ? pipelineResource() : undefined),
    server: { name: SERVER_NAME, version: SERVER_VERSION, instructions: instructions(CONTRACT.contract_version) },
    allowedOrigins: [origin, ...(isDemo() || process.env.NODE_ENV !== 'production' ? ['http://localhost:3000', 'http://127.0.0.1:3000'] : [])],
    metadataUrl: `${origin}/.well-known/oauth-protected-resource/api/mcp`,
    maxBodyBytes: config.limits.max_request_mb * 1048576,
    audit: ({ tool, p, outcome, ms, cowork }) => {
      noteVisit(p.user);
      track(p.user, 'connector.call', { d: `${tool}${cowork ? ' · cowork' : ''}`, ms, ok: outcome === 'ok', ...(outcome === 'ok' ? {} : { err: outcome }) });
    },
    log: (event) => console.error('[mcp]', JSON.stringify(event).slice(0, 4000)),
  };
}
