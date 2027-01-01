// Shared types for the Reimagination Studio MCP endpoint (contract 2.0.0). The wire shapes follow the reference package in
// docs/reference/mcp-endpoint; the records the Studio keeps for the same things are in lib/model.ts.
import type { User } from '../identity/session';
import type { AccountLinks, EvidenceMoment, EvidencePurpose, Storyline, TaskCanvas, TestStatus } from '../model';

/** The person a connector call is for, from their verified access token: Entra IDs, sign-in name, granted scopes and their Studio user. */
export type Principal = {
  tid: string;            // Entra tenant ID of the signed-in user
  oid: string;            // Entra object ID: the stable user key
  upn: string;            // preferred_username
  name: string;
  scopes: string[];
  user: User;             // the same person as the web interface knows: tenant and object ID give the same storage partition
};

/** Where a connector job stands: queued and running are live; succeeded, failed and cancelled are final. */
export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
/** The kinds of long work a connector tool runs as a job. */
export type JobKind = 'analysis' | 'forge' | 'mcp_build' | 'presentation' | 'plugin_export' | 'personalise' | 'case_review' | 'case_adjust' | 'production' | 'goal';

/** An error as a tool or a job reports it: its code (CODES), the message, what to do about it, and when to try again where that applies. */
export type ToolErrorInfo = { code: string; message: string; remediation?: string; retry_after_seconds?: number };

/** A connector job as its record keeps it: what it is and whose, how far it has got, and its result or error. */
export type Job = {
  job_id: string;
  kind: JobKind;
  owner_oid: string;
  workshop_id: string;    // empty for multi-workshop jobs, or until an organisation demo has chosen its task
  customer_name?: string; // for list_jobs filters and briefs
  tpid?: number;
  status: JobStatus;
  progress: number;       // 0 to 100
  step: string;           // human-readable current step
  created_at: string;
  started_at?: string;
  finished_at?: string;
  result?: unknown;
  error?: ToolErrorInfo;
  /** When the replica running the job last wrote its record: a job whose heartbeat stopped was ended by a restart. */
  beat_at?: string;
};

/** The kinds of file the connector hands out (app_package since 2.17.0: an app's package for Copilot Managed Runtime). */
export type ArtifactKind = 'presentation' | 'cowork_plugin' | 'mcp_package' | 'studio_package' | 'report' | 'video' | 'demo_documents' | 'cowork_skill' | 'app_package';
/** Who a file is for: the organisation, or the account team (internal); a file for the organisation is checked for what must not reach them. */
export type Audience = 'customer' | 'internal';
/**
 * contract 2.17.0: where a file goes, as the Studio's Downloads tab sorts it (lib/destination.ts): to you, to your demo tenant, to the
 * organisation, or to the organisation's tenant. It is not who may see the file: that is its audience.
 */
export type ArtifactDestination = 'you' | 'demo' | 'customer' | 'customer_tenant';

/** A file the connector made, as the tools describe it: kind, name, type, size, SHA-256, version, build tag, audience and organisation. */
export type ArtifactInfo = {
  artifact_id: string;
  workshop_id: string;
  kind: ArtifactKind;
  file_name: string;
  mime_type: string;
  bytes: number;
  sha256: string;
  created_at: string;
  version: number;
  build_tag?: string;     // RS-XXXXXX: in the file name and document properties, for tracking signals
  audience?: Audience;
  customer_name?: string;
  tpid?: number;
  /** contract 2.17.0 */
  destination?: ArtifactDestination;
};

/** One evidence file add_evidence hands to the Studio once it has passed the checks: its bytes, name, kind, classification and moment. */
export type EvidenceUpload = {
  file: Buffer;
  file_name: string;
  kind: string;
  classification: string;
  description?: string;
  purpose?: EvidencePurpose;
  /** contract 2.14.0: the moment of the journey the file comes from. */
  moment?: EvidenceMoment;
};

/** What add_evidence says of each file: accepted, with its evidence ID, or rejected, with the reason. */
export type EvidenceResult = {
  evidence_id?: string;
  file_name: string;
  bytes: number;
  status: 'accepted' | 'rejected';
  reason?: string;
};

/** A place on a deck's slide for a picture (set_presentation_image): its size in pixels, a prompt to make one, and its alt text. */
export type ImageSlot = {
  slot_id: string;
  slide_number: number;
  shape_name: string;
  width_px: number;
  height_px: number;
  suggested_prompt: string;
  alt_text?: string;
};

/** Moves a job's progress on (a percentage) and names the step it is on. */
export type Report = (progress: number, step: string) => void;
/** What a job's work gets: explicit progress for work that knows its steps, and a way to pass on the studio's own progress notes. */
export type JobContext = { report: Report; say: (note: string) => void; setWorkshop?: (id: string) => void };

// ---- contract 2.0.0 ----

/** The organisation segment a scenario or an account is in. */
export type Segment = 'enterprise' | 'smec';

export type { AccountLinks, Storyline, TaskCanvas, TestStatus };

/** How a library scenario has been used: times, accounts reached, plugin downloads, accounts using Cowork afterwards, outcomes recorded. */
export type ScenarioStats = { times_used: number; accounts_reached: number; plugin_downloads: number; accounts_with_cowork_use: number; outcomes: number };

/** A library scenario as find_scenarios returns it: what it is for, its four tests and version, its files, demo servers and use. */
export type Scenario = {
  scenario_id: string;
  title: string;
  industry: string;
  persona_role?: string;
  segment: Segment;
  summary: string;
  tests: NonNullable<TaskCanvas['tests']>;
  library_version: number;
  updated_at: string;
  artifacts: ArtifactInfo[];
  demo_servers: { server_id: string; name: string; endpoint_url: string; expires_at: string }[];
  stats?: ScenarioStats;
};

/** An account to personalise a scenario for: the organisation, its identifiers and segment, the persona, and a hook (the objective). */
export type PersonaliseAccount = {
  customer_name: string;
  tpid?: number;
  msx_opportunity_number?: string;
  engagement_hub_id?: string;
  segment?: Segment;
  persona_role?: string;
  hook?: string;
};

/** A hosted demo MCP server: its address, state, expiry, calls in the last seven days, and the build tags of the plugins that use it. */
export type HostedServer = {
  server_id: string;
  name: string;
  workshop_id: string;
  customer_name?: string;
  tpid?: number;
  endpoint_url: string;
  status: 'running' | 'stopped' | 'expired';
  expires_at: string;
  last_called_at?: string;
  calls_7d: number;
  build_tags: string[];
};

/** What happened, as record_outcome logs it: from a workshop held through a pilot going live to usage reported, or no go. */
export type OutcomeEvent = 'workshop_held' | 'canvases_confirmed' | 'demo_shown' | 'pack_published' | 'plugin_downloaded' | 'pilot_agreed' | 'pilot_live' | 'usage_reported' | 'no_go';

/** One outcome as record_outcome takes it: for a workshop or a library scenario, what happened and when, any usage figures, and a note. */
export type OutcomeInput = {
  workshop_id?: string;
  scenario_id?: string;
  event: OutcomeEvent;
  date: string;
  kit_version?: string;
  metrics?: { cowork_users?: number; licensed_copilot_users?: number; tasks_per_month?: number; returning_users?: number; products?: string[] };
  note?: string;
};
