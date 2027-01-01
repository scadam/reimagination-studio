"""Writes contract/tools.json: the Reimagination Studio MCP tool contract that Copilot Cowork uses, version 2.20.0.

It starts from the 1.1.0 contract (contract/tools.v1.json, sixteen tools) and makes additive changes only, so that a plugin made for an
earlier version keeps working. What each version added:

2.0   account links, task canvases, quick analysis, exports that are safe to share with build tags, the scenario library, personalising for many
      accounts, job and hosting views, finding artifacts and recording outcomes
2.1   web research, the outcome case, the process diagnosis, review_case and produce_demo
2.2   reports for the service owners: get_usage_report, get_patterns, inspect_workshops
2.3   service owners work in anyone's workspace (as_user), and the scenarios app in Copilot Cowork (ui://)
2.4   every tool is annotated read-only (see the end of this file), get_job waits, demos designed on the server, move_workshop
2.5   large files in parts
2.6   setting up from Copilot Cowork (set_up_studio)
2.7   grounding in public sources, how closely a scenario fits, output scopes and the start card
2.8   the workshop pack: set_engagement, get_question_bank, next_questions, plan_pilot, and packaged Cowork skills
2.9   get_journey, and the account position for a Studio that keeps one (lib/position in the app; not offered otherwise)
2.10  every part of a file as a ZIP archive, which Copilot Cowork keeps
2.11  the teams' work an account plan suggests; contact details left out of a deck to share
2.12  adjust_case
2.13  record_review: the monthly review of each piece of work
2.14  a team's work in four moments, and one deck in sections
2.15  import_skills, and one organisation for each account number
2.16  the Copilot Cowork scenario library (github.com/scadam/cowork-scenario-library), read live
2.17  the goal, analysis in two steps, film styles and languages, app packages, the pipeline proposal and Autopilot pairing
2.18  the goal as what success looks like
2.19  evidence roles, and assets approved for each skill
2.20  build_customer_demo: a demo from just an organisation's name

terms.json holds the words an organisation uses for its CRM and its account records, and the form of an opportunity number. Change them
there, not here.

Run: python3 contract/make_tools.py   (checks backward compatibility and the Cowork limits, then writes tools.json)
"""
import copy
import json
import re
from pathlib import Path

HERE = Path(__file__).parent
V1 = json.loads((HERE / "tools.v1.json").read_text(encoding="utf-8"))["tools"]
# The organisation's own words: its CRM, its account records, who leads a workshop.
W = json.loads((HERE / "terms.json").read_text(encoding="utf-8"))
CONTRACT_VERSION = "2.20.0"

RID = {"type": "string", "format": "uuid", "description": "Optional UUID chosen by the caller. Repeating a call with the same value returns the original result instead of creating a duplicate."}
JOB_OUT = {"type": "object", "properties": {
    "job_id": {"type": "string"}, "status": {"type": "string", "enum": ["queued", "running", "succeeded", "failed", "cancelled"]},
    "poll_after_seconds": {"type": "integer"}, "estimated_minutes": {"type": "number"}}, "required": ["job_id", "status"]}
TEST = {"type": "string", "enum": ["met", "likely", "unknown", "not_met"]}
TPID = {"type": "integer", "minimum": 1, "description": W["account_number"]}
OPP = {"type": "string", "pattern": W["opportunity_pattern"], "description": W["opportunity_number"]}
TAG = {"type": "string", "pattern": "^RS-[A-Z2-7]{6}$", "description": "Build tag of an artifact, for example RS-K3F9QZ."}
SEGMENT = {"type": "string", "enum": ["enterprise", "smec"], "description": "Coverage segment. Default enterprise."}
KIT = {"type": "string", "pattern": "^[a-z0-9-]+@\\d+\\.\\d+\\.\\d+$", "description": f"Skill and version that produced the input, for example {W['kit']}. Used to learn which kit version works."}

ACCOUNT = {"type": "object", "additionalProperties": False,
           "description": W["account_links"],
           "properties": {
               "tpid": TPID,
               "msx_account_id": {"type": "string", "format": "uuid", "description": f"{W['crm']} account ID, when known."},
               "msx_opportunity_numbers": {"type": "array", "maxItems": 10, "items": OPP, "description": f"{W['crm']} opportunity numbers this work supports."},
               "engagement_hub_id": {"type": "string", "maxLength": 100, "description": W["engagement_hub"]},
               "segment": SEGMENT}}

CANVAS = {"type": "object", "additionalProperties": False, "required": ["title", "persona_role"],
          "description": f"One task canvas from {W['the_kit']}. Roles, never names. Rounded or public figures only.",
          "properties": {
              "title": {"type": "string", "maxLength": 120, "description": "The task in a few words, for example 'Enhanced due diligence pack for a new supplier'."},
              "persona_role": {"type": "string", "maxLength": 120, "description": "Role of the people who do the task today."},
              "steps": {"type": "array", "maxItems": 12, "items": {"type": "string", "maxLength": 200}, "description": "The steps as done today."},
              "sources": {"type": "array", "maxItems": 12, "items": {"type": "string", "maxLength": 120}, "description": "Systems and documents the task draws on, by type, for example 'supplier master record'."},
              "output": {"type": "string", "maxLength": 200, "description": "What the task produces and which role reviews it."},
              "frequency": {"type": "string", "enum": ["daily", "weekly", "monthly", "quarterly", "ad_hoc"]},
              "runners": {"type": "integer", "minimum": 1, "description": "How many people would run the task."},
              "designers": {"type": "integer", "minimum": 1, "description": "How many people would design and maintain it."},
              "measure": {"type": "object", "additionalProperties": False, "required": ["name"], "properties": {
                  "name": {"type": "string", "maxLength": 120, "description": "The number the benefit is measured by, for example 'days to onboard a supplier'."},
                  "unit": {"type": "string", "maxLength": 40},
                  "baseline": {"type": "number"},
                  "target": {"type": "number"},
                  "basis": {"type": "string", "maxLength": 300, "description": "Where the figures come from."}}},
              "budget_owner_role": {"type": "string", "maxLength": 120, "description": "Role of the person who owns the budget for the outcome."},
              "tests": {"type": "object", "additionalProperties": False, "description": f"Status of the four tests in {W['the_kit']}.", "properties": {
                  "suits_cowork": TEST, "has_number": TEST, "has_budget_owner": TEST, "designed_by_few_run_by_many": TEST}}}}


def ro(title):
    return {"title": title, "readOnlyHint": True, "destructiveHint": False, "idempotentHint": True, "openWorldHint": False}


def rw(title, destructive=False, idempotent=True):
    return {"title": title, "readOnlyHint": False, "destructiveHint": destructive, "idempotentHint": idempotent, "openWorldHint": False}


tools = copy.deepcopy(V1)
T = {t["name"]: t for t in tools}


def props(name):
    return T[name]["inputSchema"]["properties"]


# ---- the words of the sixteen 1.1.0 tools: names keep "customer", for the plugins made for them; the words say organisation ----
T["find_customer_processes"]["annotations"]["title"] = "Find processes"
props("find_customer_processes")["customer_name"]["description"] = "The organisation's name as it appears in the Studio, for example 'Contoso Bank'. Partial matches are returned."
T["create_customer_process"]["annotations"]["title"] = "Create a process"
T["create_customer_process"]["description"] = (
    "Create a process in Reimagination Studio: the organisation it belongs to (a company, a department or a business area), the business unit and "
    "the business process to reimagine. Returns the process ID and its web link.")
props("create_customer_process")["customer_name"]["description"] = "The organisation's name: a company, a department or a business area."
T["create_workshop"]["description"] = T["create_workshop"]["description"].replace("under a customer process", "under a process")
props("create_presentation")["audience"]["description"] = "Who will see the deck, for example 'business sponsor'."


# ---- additive changes to the sixteen 1.1.0 tools ----
T["get_studio_status"]["description"] = (
    "Check the signed-in user's Reimagination Studio access before any other call: who they are, their Studio roles, whether their "
    "GitHub Copilot connection (which runs the Studio's models) is connected or expired, with the link to connect it, the contract "
    "version and capabilities, the upload limits, the user's quotas and which features are switched on. Call this first in every session.")

T["find_customer_processes"]["description"] = (
    f"Find existing processes of an organisation, and their workshops, by {W['find_by']} (give at least one), "
    "so that a run can reuse a process rather than create a duplicate, and so that a call brief can show what has already been built for the account.")
props("find_customer_processes")["tpid"] = TPID
props("find_customer_processes")["msx_opportunity_number"] = OPP
T["find_customer_processes"]["inputSchema"]["required"] = []

props("create_customer_process")["account"] = ACCOUNT
T["create_customer_process"]["description"] += (f" Pass account to link the process to {W['link_account']}. "
                                                f"Pass account.tpid whenever {W['the_number']} is known: the Studio keeps one organisation for each {W['number']}, so the process goes "
                                                f"under the organisation with that {W['number']} whatever name is given (since 2.15.1).")

props("create_workshop")["stage"] = {"type": "string", "enum": ["pre_workshop", "post_workshop", "self_serve"],
                                      "description": "pre_workshop: likely tasks before meeting the team. post_workshop: tasks confirmed in the room. self_serve: tasks people found through a task finder. Default pre_workshop."}
props("create_workshop")["task_canvases"] = {"type": "array", "maxItems": 12, "items": CANVAS,
                                              "description": f"Task canvases from {W['the_kit']}. The analysis treats them as the primary evidence."}
props("create_workshop")["kit_version"] = KIT
T["create_workshop"]["description"] += (f" Task canvases from {W['the_kit']} can be passed directly: they must name roles, never people, and use rounded or public figures; "
                                        "canvases containing email addresses or telephone numbers are refused.")

items = props("add_evidence")["items"]["items"]["properties"]
items["kind"]["enum"] = items["kind"]["enum"] + ["task_canvas", "workshop_summary"]
T["add_evidence"]["description"] += (" Task canvases and workshop summaries come from real meetings: they must name roles, never people, "
                                     "and are rejected when they contain email addresses or telephone numbers. With analyse, the full analysis starts once "
                                     "the files are added and the call answers at once with its job: there is no need to wait for it.")
props("add_evidence")["analyse"] = {"type": "boolean", "description": (
    "Start the full analysis of the workshop once the files are added, and answer without waiting for it. When an analysis of the workshop "
    "is already running, one more runs after it, so every file is read. Default false.")}

props("analyse_workshop")["depth"] = {"type": "string", "enum": ["quick", "full"],
                                       "description": "quick: only the storyline and the top suggestions, in about two minutes, for a meeting within 24 hours; it draws no "
                                                      "process maps and builds no case, so run full after it. full: the complete analysis, with the as-is and to-be "
                                                      "process maps and the outcome case. Default full."}
# What a quick analysis leaves out is said here as well as on depth: a client that chose quick for speed went on to make the deck
# without the process maps or the case (Reimagination Studio, 2 November 2026).
T["analyse_workshop"]["description"] = (
    "Start the Studio's analysis of a workshop's evidence. The full analysis (the default, several minutes) draws the as-is and to-be "
    "process maps, builds the outcome case, lists the evidence gaps and suggests the skills and MCP servers; the workshop deck and the "
    "Studio's Diagram and Case tabs are made from it. A quick analysis (depth quick, about two minutes) gives only the storyline and the "
    "top suggestions, for a meeting within 24 hours: it draws no process maps and builds no case, so run the full analysis after it and "
    "before create_presentation. With web_research, the full analysis first reads the organisation's published figures and benchmarks for "
    "the process, so the case is sized from evidence (about ten minutes). Returns a job ID to poll with get_job.")
props("analyse_workshop")["web_research"] = {"type": "boolean",
                                              "description": "Full analysis only: research the organisation's published results and targets and the process's industry benchmarks on the web "
                                                             "before analysing, and size the case from them. Several minutes longer. Default false."}

T["get_job"]["description"] = (
    "Check a long-running job started by analyse_workshop, forge_skills, build_mcp_servers, create_presentation, export_cowork_plugin, "
    "personalise_scenario, review_case or produce_demo. Returns its status, progress, current step, result references or an error with the remedy, and when to poll again. "
    "Pass wait_seconds (up to 25) to have the Studio wait for the job to finish before it answers, so that a long job needs far fewer calls.")
props("get_job")["wait_seconds"] = {"type": "integer", "minimum": 0, "maximum": 25, "description": (
    "Wait up to this many seconds for the job to finish before answering (at most 25, inside Cowork's 30 seconds a call). When it finishes "
    "sooner the answer comes at once. Default 0: answer at once.")}

inc = props("get_workshop")["include"]["items"]
inc["enum"] = inc["enum"] + ["canvases", "storyline", "links", "case", "diagnosis"]
T["get_workshop"]["description"] = (
    "Read a workshop: its evidence, task canvases, the analysis summary and gaps, the storyline (today's steps, the steps with Cowork and the "
    "benefit measure, ready for a talk track or a video), the suggested skills and MCP servers with their status, the account links, the outcome "
    "case in figures (each KPI's movement and why it moves, the money, the costs and the first-year return, with what is still open), the process "
    "diagnosis (what goes wrong today, how firmly the evidence shows it, and what the redesign does about it) and the exported artifacts.")

props("build_mcp_servers")["hosting_days"] = {"type": "integer", "minimum": 1, "maximum": 90,
                                               "description": "Days a demo-hosted server stays up before it expires. Default 30. Extend later with set_demo_hosting."}
T["build_mcp_servers"]["description"] += (" Each demo-hosted server reports when it expires. Each server's MCP App views are written for the demo's "
                                          "storyline and checked in a browser before they are saved, so a server takes 10 to 25 minutes.")

st = props("create_presentation")["style"]
st["enum"] = st["enum"] + ["customer_pre_read"]
st["description"] = "executive, workshop (the demonstration block of a facilitated workshop) or customer_pre_read (five to seven slides). Default executive."
props("create_presentation")["variant"] = {"type": "string", "enum": ["customer", "internal"],
                                            "description": f"customer: nothing internal (no {W['crm']} data, no account identifiers, no speaker notes about the deal). internal: speaker notes with the talk track. Default internal."}
T["create_presentation"]["description"] += " Every deck carries a build tag in its file name and document properties so that a tracking email can be traced back to the account."

props("export_cowork_plugin")["audience"] = {"type": "string", "enum": ["customer", "internal"],
                                              "description": "customer: a scenario plugin an organisation can install, with synthetic data only, installation notes for their administrator and no internal identifiers. Default internal."}
props("export_cowork_plugin")["include_task_finder"] = {"type": "boolean", "description": "Add the guided task finder skill, the self-serve form of the workshop questions. Default false."}
props("export_cowork_plugin")["task_finder_file"] = {"type": "string", "contentEncoding": "base64",
                                                      "description": "Optional SKILL.md of the task finder from the agentic sales skills repository, so the plugin carries the latest reviewed version. The Studio's own copy is used when omitted."}
T["export_cowork_plugin"]["description"] += (" An export to share is checked for internal content (account identifiers, opportunity numbers, email addresses) and fails validation if any is found. "
                                              "The result carries the build tag.")

T["list_artifacts"]["description"] = (
    "List the files the Studio has produced for a workshop (decks, Cowork plugins, MCP server packages, Studio packages, demonstration documents and "
    "the videos of an earlier demo pack), newest first, with size, checksum, build tag, audience and a short-lived download link for the user.")

# ---- new tools ----
tools += [
    {"name": "find_scenarios",
     "description": ("Search the Studio's scenario library: reviewed demonstration packs (a pre-read deck, a scenario plugin with synthetic data, a task finder "
                     "and any demo-hosted MCP servers) that can be reused across accounts. Filter by words describing the task, industry, persona role or segment. "
                     "Returns each scenario with the status of the four tests and, unless include_stats is false, how it has performed: times used, accounts reached, "
                     "plugin downloads and accounts with Cowork use afterwards."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {
         "query": {"type": "string", "maxLength": 200, "description": "Words describing the task or process, for example 'month-end close commentary'."},
         "industry": {"type": "string", "maxLength": 80, "description": "Industry, for example 'Banking' or 'Retail'."},
         "persona_role": {"type": "string", "maxLength": 120, "description": "Role of the person who does the work."},
         "segment": SEGMENT,
         "include_stats": {"type": "boolean", "description": "Return performance figures. Default true."},
         "limit": {"type": "integer", "minimum": 1, "maximum": 25, "description": "Most results to return. Default 10."}}},
     "annotations": ro("Find library scenarios")},
    {"name": "personalise_scenario",
     "description": ("Create personalised copies of a library scenario for up to 50 accounts in one call. For each account the Studio creates a process and "
                     "workshop linked to the account, a pre-read deck with the organisation's name and a scenario plugin with synthetic data, each with its own "
                     "build tag. Nothing is sent or published. Returns a job ID to poll with get_job; the result lists each account's workshop and artifacts."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["scenario_id", "accounts"], "properties": {
         "scenario_id": {"type": "string", "description": "Scenario ID from find_scenarios."},
         "accounts": {"type": "array", "minItems": 1, "maxItems": 50, "description": "The accounts to personalise for.", "items": {
             "type": "object", "additionalProperties": False, "required": ["customer_name"], "properties": {
                 "customer_name": {"type": "string", "maxLength": 120},
                 "tpid": TPID,
                 "msx_opportunity_number": OPP,
                 "engagement_hub_id": {"type": "string", "maxLength": 100},
                 "segment": SEGMENT,
                 "persona_role": {"type": "string", "maxLength": 120},
                 "hook": {"type": "string", "maxLength": 300, "description": "One or two sentences on why this scenario matters to this organisation, from public sources."}}}},
         "outputs": {"type": "array", "items": {"type": "string", "enum": ["customer_pre_read", "cowork_plugin"]}, "description": "Artifacts to create for each account. Default both."},
         "plugin_version": {"type": "string", "pattern": "^\\d+\\.\\d+\\.\\d+$", "description": "Plugin version, semver. Default 1.0.0."},
         "client_request_id": RID}},
     "outputSchema": JOB_OUT, "annotations": rw("Personalise library scenario")},
    {"name": "publish_scenario",
     "description": (f"Publish a de-identified copy of a workshop's reviewed demonstration pack to the scenario library so that {W['colleagues']} can reuse it. "
                     "Only library curators can publish; other users receive FORBIDDEN. The workshop must have a pre-read deck and an exported plugin for the organisation that "
                     "passed validation. The library copy replaces the organisation's name with the industry, and task canvases, workshop summaries and account links are not copied."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id", "title", "industry"], "properties": {
         "workshop_id": {"type": "string", "description": "Workshop whose pack to publish."},
         "title": {"type": "string", "maxLength": 120, "description": "Scenario title without an organisation's name, for example 'Supplier enhanced due diligence pack'."},
         "industry": {"type": "string", "maxLength": 80},
         "persona_role": {"type": "string", "maxLength": 120},
         "segment": SEGMENT,
         "summary": {"type": "string", "maxLength": 1000, "description": "What the scenario shows and why it works, without names of organisations."},
         "client_request_id": RID}},
     "annotations": rw("Publish scenario to library")},
    {"name": "list_jobs",
     "description": ("List the signed-in user's jobs, newest first, optionally filtered by status, kind, start time, workshop or account. Use it in a morning brief to "
                     "report builds that finished, failed or are still running since the last brief."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {
         "status": {"type": "string", "enum": ["queued", "running", "succeeded", "failed", "cancelled"]},
         "kind": {"type": "string", "enum": ["analysis", "forge", "mcp_build", "presentation", "plugin_export", "personalise", "case_review", "production", "demo_design"]},
         "since": {"type": "string", "format": "date-time", "description": "Only jobs created at or after this time, ISO 8601 in UTC."},
         "workshop_id": {"type": "string"},
         "tpid": TPID,
         "limit": {"type": "integer", "minimum": 1, "maximum": 100, "description": "Default 25."}}},
     "annotations": ro("List jobs")},
    {"name": "find_artifacts",
     "description": (f"Find artifacts by build tag, by the file name shown in {W['tracking']}, or by account ({W['number']} or the organisation's name). "
                     f"Give at least one. Returns each artifact with its workshop, organisation, {W['number']} and opportunity links and a short-lived download link, so that a "
                     "signal can be traced to the account and the pack."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {
         "build_tag": TAG,
         "file_name": {"type": "string", "maxLength": 255, "description": "File or content name as it appears in the tracking email. A build tag inside it is used when present."},
         "tpid": TPID,
         "customer_name": {"type": "string", "maxLength": 120},
         "kind": {"type": "string", "enum": ["presentation", "cowork_plugin", "mcp_package", "studio_package", "report", "video", "demo_documents"]},
         "limit": {"type": "integer", "minimum": 1, "maximum": 50, "description": "Default 10."}}},
     "annotations": ro("Find artifacts")},
    {"name": "get_demo_hosting",
     "description": ("List the signed-in user's demo-hosted MCP servers, optionally for one workshop or account or only those expiring soon, with their endpoint, status, "
                     "expiry, the build tags of the plugins that use them, when they were last called and how many calls they received in the last seven days. "
                     "Calls are counted, never recorded, so this shows that an organisation is trying a scenario plugin without showing what they did."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {
         "workshop_id": {"type": "string"},
         "tpid": TPID,
         "expiring_within_days": {"type": "integer", "minimum": 1, "maximum": 90, "description": "Only servers that expire within this many days."}}},
     "annotations": ro("Check demo hosting")},
    {"name": "set_demo_hosting",
     "description": ("Extend or stop a demo-hosted MCP server. Stopping it breaks every scenario plugin that uses it, including copies an organisation has installed, so call "
                     "this only with the user's explicit approval. Returns the server's new status and expiry."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["server_id", "action"], "properties": {
         "server_id": {"type": "string", "description": "Server ID from get_demo_hosting or a build_mcp_servers job result."},
         "action": {"type": "string", "enum": ["extend", "stop"]},
         "days": {"type": "integer", "minimum": 1, "maximum": 90, "description": "For extend: days to add from today. Default 30."},
         "client_request_id": RID}},
     "annotations": rw("Extend or stop demo hosting", destructive=True)},
    {"name": "record_outcome",
     "description": ("Record what happened after the Studio's work was used: a workshop held, task canvases confirmed, a demo shown, a pack published, a plugin downloaded, "
                     "a pilot agreed or live, usage reported, or no go. Give a workshop or a library scenario. Figures and roles only, never names or an organisation's content. "
                     "Outcomes feed the scenario library's statistics and the improvement of the workshop kit."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["event", "date"], "properties": {
         "workshop_id": {"type": "string"},
         "scenario_id": {"type": "string"},
         "event": {"type": "string", "enum": ["workshop_held", "canvases_confirmed", "demo_shown", "pack_published", "plugin_downloaded", "pilot_agreed", "pilot_live", "usage_reported", "no_go"]},
         "date": {"type": "string", "pattern": "^\\d{4}-\\d{2}-\\d{2}$", "description": "Date of the event, YYYY-MM-DD."},
         "kit_version": KIT,
         "metrics": {"type": "object", "additionalProperties": False, "description": "Usage figures when known, measured as Finance does.", "properties": {
             "cowork_users": {"type": "integer", "minimum": 0, "description": "Active Cowork users."},
             "licensed_copilot_users": {"type": "integer", "minimum": 0},
             "tasks_per_month": {"type": "integer", "minimum": 0},
             "returning_users": {"type": "integer", "minimum": 0},
             "products": {"type": "array", "items": {"type": "string", "enum": ["cowork", "copilot_studio", "foundry", "fabric", "other"]}}}},
         "note": {"type": "string", "maxLength": 500, "description": "One or two sentences, without names or an organisation's content."},
         "client_request_id": RID}},
     "annotations": rw("Record outcome")},
]

# ---- contract 2.1.0: the case check and the demo pack ----
MUSIC = ["original", "uplifting", "dramatic", "calm", "confident"]
tools += [
    {"name": "review_case",
     "description": ("Check an analysed workshop's outcome case and make it realistic. For each KPI the Studio finds the money behind it (its revenue, cost or "
                     "risk reason) and sizes how far it moves from the mechanism: the share of today's shortfall the redesign reaches and how much of that it "
                     "removes, rather than a cautious guess. It works from the evidence and, unless web_research is false, from the organisation's published figures "
                     "and benchmarks for the process. Returns a job ID to poll with get_job; the result is the case in figures with every formula written out, the first-year cost "
                     "and return, a note on what changed and what is still open (KPIs with no money, figures that are assumptions, movements with no mechanism). "
                     "Run it after analyse_workshop (full) and before create_presentation or produce_demo."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id"], "properties": {
         "workshop_id": {"type": "string"},
         "web_research": {"type": "boolean", "description": "Research the organisation's published figures and the process's benchmarks on the web. Default true."},
         "client_request_id": RID}},
     "outputSchema": JOB_OUT,
     "annotations": {"title": "Review the outcome case", "readOnlyHint": False, "destructiveHint": False, "idempotentHint": False, "openWorldHint": True}},
    {"name": "produce_demo",
     "description": ("Make a workshop's demo pack on the Studio's server, as one job. The Studio designs the demo once, from the analysis, so that "
                     "everything agrees: the demo flow with each prompt in full, the synthetic demonstration documents those prompts use (with one planted "
                     "issue for Cowork to catch) and a concept movie of the transformed process, with sound and a narration, in the user's language. The pack "
                     "is the internal executive deck with the movie embedded on its video slide, the prompts on the demo slide and in full in the speaker notes "
                     "and the diagnosis on the agent's process slide; the Cowork plugin (a new version each time); and the demonstration documents as a zip. "
                     "Run it after analyse_workshop (full), forge_skills and build_mcp_servers. It takes 5 to 15 minutes; poll get_job with wait_seconds. "
                     "The result lists the deck, the plugin, the documents and the design. Nothing is recorded in Cowork and no demo tenant is used. "
                     "sizzle_video, demo_recording, theme and music are ignored since 2.4.0."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id"], "properties": {
         "workshop_id": {"type": "string"},
         "redesign": {"type": "boolean", "description": "Design the demo again even when the saved design still matches the analysis. Default false."},
         "sizzle_video": {"type": "boolean", "description": "Ignored since 2.4.0: the deck carries the concept movie."},
         "demo_recording": {"type": "boolean", "description": "Ignored since 2.4.0: the Studio no longer records Cowork."},
         "theme": {"type": "string", "enum": ["light", "dark"], "description": "Ignored since 2.4.0."},
         "music": {"type": "string", "enum": MUSIC, "description": "Ignored since 2.4.0."},
         "client_request_id": RID}},
     "outputSchema": JOB_OUT,
     "annotations": {"title": "Produce the demo pack", "readOnlyHint": False, "destructiveHint": False, "idempotentHint": False, "openWorldHint": True}},
]

# ---- contract 2.2.0: the service owners' view ----
OWNERS = "Service owners only (platform_admins in the Studio's access policy); anyone else receives FORBIDDEN. "
tools += [
    {"name": "get_usage_report",
     "description": (OWNERS + "The Studio's Impact and usage report for the last 7, 30 or 90 days, as the service owners' page shows it: people building for "
                     "real organisations, real organisations and workshops worked on and how far each got, analyses, skills, demo servers and hand-offs against the "
                     "period before, the modelled value of the cases a year after the risk adjustment by currency (never realised), sectors, kinds of work, "
                     "workshops gone quiet, insights in plain words and a summary to paste into an update. Add include for the lists behind it: customers "
                     "(each once however typed, real or demo, with sector, stage and value), workshops (organisation, process, owner, stage, value, return, hero "
                     "KPI, kind of work), people (activity by colleague) and activity (daily use, run times, actions). Only organisations marked real count in "
                     "the headline numbers."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {
         "days": {"type": "integer", "enum": [7, 30, 90], "description": "The period. Default 30."},
         "include": {"type": "array", "maxItems": 4, "items": {"type": "string", "enum": ["customers", "workshops", "people", "activity"]},
                     "description": "The lists to add to the report. Default none."},
         "limit": {"type": "integer", "minimum": 1, "maximum": 1000, "description": "Most rows in each list, newest first. Default 200."}}},
     "annotations": ro("Read the usage report")},
    {"name": "get_patterns",
     "description": (OWNERS + "The Studio's Patterns page: all real work so far grouped by kind of work, to see what recurs across organisations and what to "
                     "package for reuse. For each kind of work: how many real organisations, sectors and colleagues it spans, how many workshops were analysed, "
                     "built and handed on, the yearly value its cases claim in their commonest currency (typical is the median, best the highest case, and "
                     "the total), the commonest problems found in today's process, what the redesigns do, the systems reached, its readiness (package: built "
                     "for two or more organisations; emerging: seen with two or more) and its workshops with their IDs. Also the value cases and the Lean and Six "
                     "Sigma diagnoses across all real work, and Copilot's last commentary for scaling (named patterns, why they recur, what to package, "
                     "findings, gaps, next steps; the numbers are the Studio's own). Read the work behind a pattern with inspect_workshops."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {}},
     "annotations": ro("Read the patterns across organisations")},
    {"name": "inspect_workshops",
     "description": (OWNERS + "Read up to 10 workshops by ID, whoever owns them (IDs from get_patterns or get_usage_report), to understand the work behind "
                     "a pattern. For each: organisation, process, owner, stage, kind of work and sector; the evidence summary (the files by name and kind, the "
                     "analysis summary, the questions and their answers, task canvases); the outcome case in figures; the diagnosis of today's process; the "
                     "skills, planned and forged (what each does, when it runs, its inputs, outputs and steps, the tools it uses, its SKILL.md description, "
                     "and with skill_text the SKILL.md itself); and the tools (the MCP servers built with each tool's purpose, and the systems the analysis "
                     "said are needed). With evidence_text, the text of each evidence file; with library_entry, a draft scenario-library entry. The "
                     "workshop notes and demo server addresses are never returned. Each read is recorded in the usage log."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_ids"], "properties": {
         "workshop_ids": {"type": "array", "minItems": 1, "maxItems": 10, "items": {"type": "string", "maxLength": 60}, "description": "The workshops to read."},
         "include": {"type": "array", "maxItems": 8, "items": {"type": "string", "enum": ["evidence", "case", "diagnosis", "skills", "tools", "skill_text", "evidence_text", "library_entry"]},
                     "description": ("The parts to return. Default all but skill_text, evidence_text and library_entry. evidence_text: the text the Studio read "
                                     "from each evidence file (up to 20,000 characters a file). library_entry: a draft entry for the offline scenario "
                                     "library in the shape of the Cowork industry scenarios (persona, work, steps today and with Cowork, KPIs, value, "
                                     "skills), built from the workshop, for a service owner to anonymise and edit.")}}},
     "annotations": ro("Inspect workshops")},
]

# ---- contract 2.3.0: service owners in any workspace, and the Cowork industry scenarios ----
CATALOG = json.loads((HERE.parents[3] / "config" / "scenarios" / "catalog.json").read_text(encoding="utf-8"))
INDUSTRIES = [l["id"] for l in CATALOG["industries"]]
FUNCTIONS = [l["id"] for l in CATALOG["functions"]]
APP = "ui://reimagination-studio/cowork-scenarios.html"
APP_ONLY = {"ui": {"visibility": ["app"]}}
SCENARIO_ID = {"type": "string", "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$", "maxLength": 100,
               "description": "The scenario's ID, for example monthly-p-and-l-variance-commentary."}
AS_USER = {"type": "string", "maxLength": 254,
           "description": ("Service owners only: the email or sign-in name of the colleague whose workspace this call works in; anyone else receives "
                           "FORBIDDEN. Leave it out to work in your own workspace. A service owner who passes the ID of a colleague's workshop, "
                           "process, artifact or demo server works in that colleague's workspace without it.")}
WORKSPACE_TOOLS = ["find_customer_processes", "create_customer_process", "create_workshop", "add_evidence", "analyse_workshop", "get_workshop",
                   "forge_skills", "build_mcp_servers", "create_presentation", "set_presentation_image", "export_cowork_plugin", "list_artifacts",
                   "get_artifact", "deliver_artifacts", "personalise_scenario", "publish_scenario", "find_artifacts", "get_demo_hosting",
                   "set_demo_hosting", "record_outcome", "review_case", "produce_demo"]
T = {t["name"]: t for t in tools}
for name in WORKSPACE_TOOLS:
    props(name)["as_user"] = AS_USER

tools += [
    {"name": "browse_cowork_scenarios",
     "description": ("Open the Cowork industry scenarios app in Copilot Cowork: the work Cowork does across 13 industries and 8 functions, from the "
                     f"{W['field_work']}, anonymised. Each scenario shows its persona, the work today and with Cowork, its value in "
                     "comparable accounts (US dollars), its reusable skills and a concept movie with sound. Use it when the user says 'I need to build a "
                     "new Cowork demo', or asks what Cowork does in an industry, a function or a role. Give industry, function, query or scenario_id to "
                     "open it there. The user picks a scenario and chooses Build this demo; the app then sends the request (the scenario, the "
                     "organisation, the persona and what they know) as the user's next message. Wait for it, then call prepare_cowork_demo."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {
         "industry": {"type": "string", "enum": INDUSTRIES, "description": "Open the app at this industry."},
         "function": {"type": "string", "enum": FUNCTIONS, "description": "Open the app at this function."},
         "query": {"type": "string", "maxLength": 100, "description": "Open the app searching for this: an industry, a role or a piece of work."},
         "scenario_id": SCENARIO_ID}},
     "annotations": ro("Browse the Cowork scenarios"),
     "_meta": {"ui": {"resourceUri": APP}, "ui/resourceUri": APP}},
    {"name": "list_cowork_scenarios",
     "description": ("For the Cowork scenarios app: the catalogue of scenarios, industries and functions, each scenario with its persona, work, "
                     "the accounts it was seen in, its hero KPI and its expected benefit a year."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {}},
     "annotations": ro("List the Cowork scenarios"),
     "_meta": APP_ONLY},
    {"name": "get_cowork_scenario",
     "description": ("One Cowork industry scenario in full: persona, function and industry, who decides, when the work happens, the problem, the "
                     "steps today and with Cowork, inputs and outputs, the hero KPI and the other KPIs that move, its value in comparable accounts "
                     "(benefit and cost a year in US dollars, payback, how the benefit is worked out, how time becomes value), how many accounts it was "
                     "seen in, related scenarios, and its reusable skills (what each does, when to use it, steps, inputs and outputs). Add include for "
                     "more: skill_text (each SKILL.md), film (the concept movie's script) or media (signed links to its sound track, still, fonts and "
                     "SKILL.md downloads, for 12 hours)."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["scenario_id"], "properties": {
         "scenario_id": SCENARIO_ID,
         "include": {"type": "array", "maxItems": 3, "items": {"type": "string", "enum": ["film", "skill_text", "media"]}, "description": "Parts to add. Default none."}}},
     "annotations": ro("Read a Cowork scenario"),
     "_meta": {"ui": {"visibility": ["model", "app"]}}},
    {"name": "get_cowork_media",
     "description": ("For the Cowork scenarios app, where its frame cannot load the media from their links: a concept movie's sound track or still, "
                     "or one of the movies' fonts, in base64 parts of up to 384 KiB. Ask again from next_offset until done is true."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["kind", "name"], "properties": {
         "kind": {"type": "string", "enum": ["sound", "stills", "fonts"]},
         "name": {"type": "string", "pattern": "^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$", "description": "The file, for example monthly-p-and-l-variance-commentary.m4a or Rubik-Bold.ttf."},
         "offset": {"type": "integer", "minimum": 0, "description": "Where the part starts, in bytes. Default 0."}}},
     "annotations": ro("Read a Cowork scenario medium"),
     "_meta": APP_ONLY},
    {"name": "prepare_cowork_demo",
     "description": ("Gather what building a new Cowork demo from a Cowork industry scenario needs, for one organisation: the scenario in full with its "
                     "skills, the inputs for the solution brief (the process, persona, buyer, hero KPI and the value in comparable accounts), a "
                     "reference-scenario file to upload to the new workshop as evidence, and the steps to build everything. Call it when the user "
                     "chooses Build this for my organisation in browse_cowork_scenarios, or asks to build a demo from a scenario. When customer_name is left out, the "
                     "Studio asks the user in a form where the client supports one, and otherwise answers needs_input: ask the user, then call again. "
                     "Changes nothing in the Studio."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["scenario_id"], "properties": {
         "scenario_id": SCENARIO_ID,
         "customer_name": {"type": "string", "maxLength": 120, "description": "The organisation the demo is for."},
         "persona_role": {"type": "string", "maxLength": 120, "description": "The role to start with, if not the scenario's own persona. A role, never a person's name."},
         "business_unit": {"type": "string", "maxLength": 120, "description": "The organisation's business unit or function, when known."},
         "notes": {"type": "string", "maxLength": 4000, "description": "What the user knows: meetings, emails, documents, volumes, KPIs, the buyer, by role. No names or contact details."},
         "stage": {"type": "string", "enum": ["pre_workshop", "post_workshop"], "description": "Before or after meeting the team. Default pre_workshop."},
         "look_in_microsoft_365": {"type": "boolean", "description": "Use the user's mail, meetings and files only when requested for this demo. Default false."}}},
     "annotations": ro("Prepare a Cowork demo from a scenario")},
]

# ---- contract 2.4.0: the demo designed on the Studio, and moving work ----
WORKSPACE_TOOLS_24 = ["move_workshop", "get_demo_design"]
tools += [
    {"name": "move_workshop",
     "description": ("Move a workshop, with everything in it, under another process of the same workspace: for example to bring together the "
                     "work of one organisation entered twice. Give the workshop and the process to move it to (from find_customer_processes; create the "
                     "process first when it does not exist). The workshop keeps its ID, evidence, analysis, skills, servers and files. Returns where it is now."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id", "process_id"], "properties": {
         "workshop_id": {"type": "string"},
         "process_id": {"type": "string", "description": "The process to move the workshop under."},
         "client_request_id": RID}},
     "annotations": rw("Move a workshop")},
    {"name": "get_demo_design",
     "description": ("Read a workshop's demo design, as produce_demo or the Studio's Demo tab made it: the premise, the demo flow with each "
                     "prompt in full and the documents it uses, the meeting story, any exception, the demonstration documents (name, kind and purpose), the narration of "
                     "the concept movie and whether the movie is ready for the deck, with the language it is written in and whether it still matches the "
                     "analysis. With documents, also the demonstration documents as a zip (an artifact with a short-lived download link). Changes nothing "
                     "but the zip; returns not_designed when there is no design yet (run produce_demo)."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id"], "properties": {
         "workshop_id": {"type": "string"},
         "documents": {"type": "boolean", "description": "Also make the demonstration documents' zip and return its download link. Default false."}}},
     "annotations": ro("Read the demo design")},
]
T = {t['name']: t for t in tools}
for name in WORKSPACE_TOOLS_24:
    props(name)["as_user"] = AS_USER

# ---- contract 2.5.0: a large file comes back in parts ----
T["get_artifact"]["description"] = (
    "Retrieve one artifact. Returns its metadata and a short-lived download link and, when the file is no larger than the inline size limit "
    "(get_studio_status limits.inline_max_mb) and inline is not false, the file itself as an embedded resource. A larger file is listed in "
    "parts of that size, each with its sha256: call again with part (1 to the number of parts) for each, and join them in order; the joined "
    "file matches the artifact's sha256. A client that cannot follow the download link, such as Copilot Cowork, receives every file this way.")
props("get_artifact")["part"] = {"type": "integer", "minimum": 1,
                                 "description": "Return only this part of the file (from 1), as an embedded resource. The parts are listed when the file is larger than the inline limit."}

# ---- contract 2.6.0: setting up from Cowork ----
SETUP_APP = "ui://reimagination-studio/studio-setup.html"
LOCALES_TS = (HERE.parents[3] / "apps" / "studio" / "src" / "lib" / "i18n" / "locales.ts").read_text(encoding="utf-8")
LANGUAGES = re.findall(r"code: '([a-z]{2}-[A-Z]{2})'", LOCALES_TS)
assert len(LANGUAGES) >= 2 and LANGUAGES[0] == "en-GB", LANGUAGES
tools += [
    {"name": "set_up_studio",
     "description": ("Open the Reimagination Studio setup card in Copilot Cowork, where the signed-in user connects their GitHub Copilot account, which "
                     "runs the Studio's models, and chooses the models for the analysis, the skill author and the reviewer, the reasoning and the "
                     "language, as in the Studio's Settings. Call it when get_studio_status reports setup.needed (a new user who has not opened the Studio, "
                     "or a connection that has gone) or setup.suggested, or when the user asks to connect GitHub, switch account or change models. Connect "
                     "opens the Studio's sign-in and GitHub in the user's browser, and the card notices the connection by itself. When the Studio could not "
                     "run models yet, the card sends 'I have set up Reimagination Studio' as the user's next message once they save: wait for it before any "
                     "step that runs a model. Returns the setup: the connection, the models offered and the choices."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {}},
     "annotations": ro("Set up Reimagination Studio"),
     "_meta": {"ui": {"resourceUri": SETUP_APP}, "ui/resourceUri": SETUP_APP}},
    {"name": "get_studio_setup",
     "description": ("For the setup card: the signed-in user's GitHub Copilot connection, with the link that starts connecting it, the models it offers "
                     "them, the defaults, and their choices of models, reasoning and language."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {}},
     "annotations": ro("Read the Studio setup"),
     "_meta": APP_ONLY},
    {"name": "save_studio_setup",
     "description": ("For the setup card: save the signed-in user's choices, as the Studio's Settings do. Each model must be one that GitHub Copilot offers "
                     "them; default keeps the default model, none means no separate review and auto (the default) has a model of another family review "
                     "every skill Claude Opus did not write. Choosing models or reasoning, even unchanged, records that "
                     "the user has chosen. Returns the setup as saved, with the fields saved."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {
         "language": {"type": "string", "enum": LANGUAGES, "description": "The Studio's language: its pages and everything its models write from now on."},
         "analysis_model": {"type": "string", "maxLength": 80, "description": "The model for the analysis: a model ID from get_studio_setup, or default."},
         "author_model": {"type": "string", "maxLength": 80, "description": "The model that writes skills: a model ID from get_studio_setup, or default."},
         "reviewer_model": {"type": "string", "maxLength": 80, "description": "The model that reviews skills: a model ID from get_studio_setup, none for no separate review, or auto for a review by another model family whenever Claude Opus did not write the skill."},
         "effort": {"type": "string", "enum": ["balanced", "max", "xhigh", "high", "medium"],
                    "description": "Reasoning: balanced (deep analysis, fast skills) or max (maximum everywhere, slower)."}}},
     "annotations": rw("Save the Studio setup"),
     "_meta": APP_ONLY},
]
T = {t['name']: t for t in tools}

# ---- contract 2.7.0: grounding, how closely a scenario fits, what a pack makes, and the start card ----
START_APP = "ui://reimagination-studio/studio-start.html"
T["find_scenarios"]["description"] = (
    "Find a scenario to start from: the Studio's scenario library (reviewed packs ready to personalise: a pre-read deck, a "
    "plugin with synthetic data and any demo MCP servers) and, unless include_cowork is false, the Cowork industry scenarios (the work Cowork "
    "does across 13 industries, each with a concept movie and skills). Filter by words describing the task, industry, persona role or segment. "
    "Each result says how closely it fits (fit: close, related or loose, with the words it matched); best_fit names the closest and next_step "
    "says what to do: personalise a close library scenario, prepare a demo from a close Cowork scenario, or, when nothing fits closely, offer "
    "the user a new scenario built from their own evidence. Library results carry the four tests and, unless include_stats is "
    "false, how they have performed.")
props("find_scenarios")["include_cowork"] = {"type": "boolean", "description": "Also search the Cowork industry scenarios. Default true."}
inc = props("get_workshop")["include"]["items"]
inc["enum"] = inc["enum"] + ["grounding"]
T["get_workshop"]["description"] += (
    " Since 2.7.0 also the grounding: how this kind of process works in general (its stages and who does each, its rules, the real documents "
    "and data it uses with their fields), as the analysis was grounded in it, with its sources (regulators, standards and professional bodies, "
    "Microsoft Learn), most authoritative first; and the diagnosis lists where today's process differs from recommended practice "
    "(practice_gaps), each with its source.")
T["get_demo_design"]["description"] += (
    " Since 2.7.0 also the to-be process as the movie's strip shows it (flow: its stages, who does each, the stage of each step and where the "
    "person decides), the expert review of the design against how the process works, the real data each document is modelled on and the "
    "movie's voice.")
T["produce_demo"]["description"] = (
    "Make a workshop's demo pack on the Studio's server, as one job. The Studio designs the demo once from the analysis, grounded in how the "
    "process works, so that everything agrees: the demo flow with each prompt in full, synthetic documents modelled on the real ones (with one "
    "planted issue for Cowork to catch) and a concept movie that follows the designed process, with music and a spoken narration, in the user's "
    "language. scope chooses what is made: video_deck, the movie as an MP4 and the executive deck that embeds it (needs only the analysis); "
    "interactive, those and the demonstration documents, with the plugin when skills are forged; full (the default), everything, the Cowork "
    "plugin included (run forge_skills and build_mcp_servers first). It takes 5 to 15 minutes; poll get_job with wait_seconds. The result "
    "lists the deck, the video, the documents, the plugin and the design. sizzle_video, demo_recording, theme and music are ignored since 2.4.0.")
props("produce_demo")["scope"] = {"type": "string", "enum": ["video_deck", "interactive", "full"],
                                  "description": ("What to make: video_deck (the concept movie as an MP4 and the deck; no skills needed), interactive (those and "
                                                  "the demonstration documents for a live demo, with the plugin when skills are forged) or full (everything, "
                                                  "the plugin included; needs forged skills). Default full.")}
T["get_studio_status"]["description"] += (
    " Since 2.7.0 its capabilities include process_grounding and microsoft_learn (an analysis with web research is grounded in how the "
    "process works, from authoritative sources and Microsoft Learn), scenario_fit, output_scopes and start_card.")
tools += [
    {"name": "show_studio_start",
     "description": ("Show what Reimagination Studio can do, as a card in Copilot Cowork (an MCP App): five ways to start (find an existing scenario "
                     "for an organisation, create a scenario of their own, build a demo, make a video and presentation, retrieve an "
                     "existing demo), each with an example the user sends with one click, and whether the user's GitHub Copilot connection, which "
                     "runs the Studio's models, is set up. Call it when the user asks what the Studio or its plugin can do, or seems unsure where to "
                     "start. Returns the same choices as data. Changes nothing."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {}},
     "annotations": ro("Show what the Studio can do"),
     "_meta": {"ui": {"resourceUri": START_APP}, "ui/resourceUri": START_APP}},
]
T = {t['name']: t for t in tools}

# ---- contract 2.8.0: the workshop pack, and the packaged Cowork skills ----
DATE = {"type": "string", "pattern": "^\\d{4}-\\d{2}-\\d{2}$"}
ROLE = {"type": "string", "maxLength": 120}
st = props("create_presentation")["style"]
st["enum"] = st["enum"] + ["discovery", "build", "pilot", "readout", "account_plan"]
st["description"] = (
    f"executive, workshop (the demonstration block of a facilitated workshop), customer_pre_read (five to seven slides {W['pre_read']}), "
    "or the workshop pack: discovery (Workshop 1: the agenda, the sponsor's number, KPI cards, a draft of today's work to correct, "
    "capture canvases, redesign options with the four tests, measures, readiness and the pilot hypothesis; the internal deck adds the "
    "facilitator guide, objection handling, the question bank, the account context and the case), build (Workshop 2: the brief, the redesign "
    "to correct, agent charters, the build list, a test plan, controls, the FinOps checklist and the pilot plan), pilot (the dated pilot plan, "
    "measures, roles and the FinOps checklist), readout (results against the baseline, use, phase two and the decision) or account_plan (the "
    "internal page and the sponsor prep; always internal). Default executive.")
T["create_presentation"]["description"] += (
    " Since 2.8.0 the workshop-pack styles: set the account plan first with set_engagement and the pilot with plan_pilot; the pilot, readout "
    "and account_plan decks run no model and need no GitHub Copilot connection.")
props("find_artifacts")["kind"]["enum"] = props("find_artifacts")["kind"]["enum"] + ["cowork_skill"]
mk = props("get_cowork_media")["kind"]
mk["enum"] = mk["enum"] + ["skills"]
T["get_cowork_media"]["description"] = (
    "For the Cowork scenarios app, where its frame cannot load the media from their links: a concept movie's sound track or still, one of "
    "the movies' fonts, or (skills) a skill's SKILL.md, in base64 parts of up to 384 KiB. Ask again from next_offset until done is true.")
T["get_cowork_scenario"]["description"] = (
    "One Cowork industry scenario in full: persona, function and industry, who decides, when the work happens, the problem, the steps today "
    "and with Cowork, inputs and outputs, the hero KPI and the other KPIs that move, its value in comparable accounts (US dollars), how many "
    "accounts it was seen in, related scenarios and its reusable skills. Since 2.8.0 also run_in_cowork: the packaged Cowork skill people "
    "download from 'Get started with Cowork' (its four tasks, what it gives back, what a good run finds) with its files: the skill zip, the "
    "sample files, a test run's output, the demo page and the 'What Cowork did' page, each fetched with get_artifact. Add include for "
    "skill_text, film or media.")
T["browse_cowork_scenarios"]["description"] += (
    " Since 2.8.0 each scenario also offers Run this in Cowork: the packaged skill and its sample files, which the app saves through the host "
    "or asks the plugin to save into the output folder.")
T["get_studio_status"]["description"] += " Since 2.8.0 its capabilities include workshop_pack and packaged_skills."
T["get_workshop"]["description"] = (
    "Read a workshop: its evidence, task canvases, the analysis summary and gaps, the storyline (today's steps, the steps with Cowork and "
    "the benefit measure), the suggested skills and MCP servers with their status, the account links, the outcome case in figures (each "
    "KPI's movement and why it moves, the money, the costs and the first-year return, with what is still open), the process diagnosis "
    "with its practice gaps, the grounding (how this kind of process works: its stages, rules, documents and data, with authoritative "
    "sources), the exported artifacts and, since 2.8.0, the engagement (set_engagement) and the pilot plan (plan_pilot) when set.")

PATH_ANSWERS = {"type": "object", "additionalProperties": False,
                "description": f"{W['five']}, which set the path that comes first: true, false, or left out when not known.",
                "properties": {
                    "budget_named": {"type": "boolean", "description": "A budget is named for the work."},
                    "price_appetite": {"type": "boolean", "description": "There is appetite for USD 50 to 100 a person a month."},
                    "research_heavy": {"type": "boolean", "description": "The work is research-heavy (reading, comparing, writing up)."},
                    "early_adopters": {"type": "boolean", "description": "There are early adopters keen to start."},
                    "access_blocker": {"type": "boolean", "description": "Access is the blocker."}}}
KPI_ITEM = {"type": "object", "additionalProperties": False, "required": ["name"], "properties": {
    "name": {"type": "string", "maxLength": 160, "description": "The KPI, as the plan names it; a name the plan has updates that KPI."},
    "baseline": {"type": "string", "maxLength": 60, "description": "Today's figure as people say it, for example '61%' or '22 min'."},
    "target": {"type": "string", "maxLength": 60},
    "actual": {"type": "string", "maxLength": 60, "description": "The pilot's result, at a check-in or the readout."},
    "source": {"type": "string", "maxLength": 200, "description": "Where the baseline comes from."},
    "owner": ROLE, "how": {"type": "string", "maxLength": 200, "description": "How the pilot measures it."}}}
tools += [
    {"name": "set_engagement",
     "description": ("Record the account plan on a workshop, for the workshop-pack decks: the play (1 drive usage of a budget already "
                     f"approved, 2 fund from {W['commitment_play']}, 3 a new budget for one persona), the path that comes first (personal or "
                     f"process) and {W['path_questions']}, the Cowork scenario the persona was chosen from, the sponsor, attendees and "
                     "leads by role, the dates (sponsor call, Workshops 1 to 3, pilot start, readout), the pilot cohort, the budget owner and the "
                     f"internal figures (budget used, {W['commitment']}), which never reach a deck to share. Roles, never names. Only the "
                     "fields given change. Returns the engagement and the path the five answers point to."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id"], "properties": {
         "workshop_id": {"type": "string"},
         "play": {"type": "integer", "enum": [1, 2, 3]},
         "path": {"type": "string", "enum": ["personal", "process"]},
         "path_answers": PATH_ANSWERS,
         "scenario_id": SCENARIO_ID,
         "objective": {"type": "string", "maxLength": 300, "description": "What the sponsor wants, in one or two sentences: the number they report upwards."},
         "persona": ROLE, "buyer": ROLE, "sponsor_role": ROLE, "budget_owner_role": ROLE,
         "attendees": {"type": "array", "maxItems": 20, "items": ROLE, "description": "Who is in the room, by role."},
         "leads": {"type": "object", "additionalProperties": False, "description": f"Who leads each workshop, by role (for example {W['leads']}).",
                   "properties": {"workshop_1": ROLE, "workshop_2": ROLE, "workshop_3": ROLE}},
         "dates": {"type": "object", "additionalProperties": False, "properties": {
             "sponsor_call": DATE, "workshop_1": DATE, "workshop_2": DATE, "workshop_3": DATE, "pilot_start": DATE, "readout": DATE}},
         "cohort": {"type": "object", "additionalProperties": False, "properties": {
             "size": {"type": "integer", "minimum": 1, "maximum": 100000}, "user_type": ROLE}},
         "account": {"type": "object", "additionalProperties": False, "description": "Internal only: never on a deck to share.",
                     "properties": {"budget_used_pct": {"type": "number", "minimum": 0, "maximum": 100},
                                    "macc_headroom": {"type": "number", "minimum": 0},
                                    "currency": {"type": "string", "pattern": "^[A-Z]{3}$"},
                                    "note": {"type": "string", "maxLength": 300}}},
         "client_request_id": RID}},
     "annotations": rw("Set the engagement")},
    {"name": "get_question_bank",
     "description": ("The workshop questions and the discovery kit for a workshop, made from the workshop and the library scenario it rests on, "
                     "without a model: the KPI cards (each saying whether its figures come from the evidence, a library estimate or are still to "
                     "confirm), a draft of today's steps with six probes for each and what to listen for, the documents, two or three redesign "
                     "options, the four tests, the agent charters, and five sets of questions: the sponsor call, Workshop 1 section by section, "
                     "the open questions from the analysis, the list to settle in Workshop 2 (each with an owner) and the pilot check-ins."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id"], "properties": {
         "workshop_id": {"type": "string"},
         "sets": {"type": "array", "maxItems": 5, "items": {"type": "string", "enum": ["sponsor", "workshop1", "open", "settle", "pilot"]},
                  "description": "The question sets to return. Default all."}}},
     "annotations": ro("Read the question bank")},
    {"name": "next_questions",
     "description": ("Live in a workshop: from the running notes of the session, what has been covered and what to ask next, in milliseconds and "
                     "without a model. It finds the steps of today's work nobody has spoken about, the probes not yet answered for the steps people "
                     "did speak about, the KPIs with no baseline figure and the pilot roles not yet named, and suggests the next questions in the "
                     "order of the agenda. Notes are read, never stored."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id", "notes"], "properties": {
         "workshop_id": {"type": "string"},
         "notes": {"type": "string", "maxLength": 20000, "description": "The session's notes so far: roles, never names."},
         "limit": {"type": "integer", "minimum": 1, "maximum": 8, "description": "Most questions to suggest. Default 3."}}},
     "annotations": ro("Suggest the next questions")},
    {"name": "plan_pilot",
     "description": ("Make or update a workshop's dated pilot plan: the start (default two weeks from the next Monday, or the engagement's date), "
                     "4 to 13 weeks with a check-in each week and the readout, the cohort by user type, the budget owner, the work in scope and the "
                     "KPIs with their baselines and sources (from the case until corrected). At check-ins and the readout, give each KPI's actual "
                     "and the use (active users, runs on the workshop's work and on people's own, credits used against the budget); agreed records "
                     "that the sponsor agreed the plan. Only the fields given change. Returns the plan, the pilot hypothesis in one sentence and "
                     "the FinOps checklist. Then create_presentation with style pilot or readout."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id"], "properties": {
         "workshop_id": {"type": "string"},
         "start": DATE, "readout": DATE,
         "weeks": {"type": "integer", "minimum": 4, "maximum": 13},
         "cohort_size": {"type": "integer", "minimum": 1, "maximum": 100000},
         "user_type": ROLE, "budget_owner_role": ROLE,
         "scope": {"type": "string", "maxLength": 300},
         "kpis": {"type": "array", "maxItems": 8, "items": KPI_ITEM},
         "usage": {"type": "object", "additionalProperties": False, "properties": {
             "active_users": {"type": "integer", "minimum": 0}, "focused_runs": {"type": "integer", "minimum": 0},
             "free_runs": {"type": "integer", "minimum": 0}, "credits_used": {"type": "number", "minimum": 0},
             "credits_budget": {"type": "number", "minimum": 0}, "at": DATE, "note": {"type": "string", "maxLength": 300}}},
         "agreed": {"type": "boolean", "description": "The sponsor agreed the plan (recorded once, with the date)."},
         "client_request_id": RID}},
     "annotations": rw("Plan the pilot")},
]
T = {t['name']: t for t in tools}
for name in ["set_engagement", "get_question_bank", "next_questions", "plan_pilot"]:
    props(name)["as_user"] = AS_USER

# ---- contract 2.9.0: the account position, the account briefing and the journey ----
st = props("create_presentation")["style"]
st["enum"] = st["enum"] + ["account_briefing"]
st["description"] += W["briefing_style"]
T["create_presentation"]["description"] += W["briefing_first"]
T["get_studio_status"]["description"] += " Since 2.9.0 its capabilities include account_position and journey."
T["show_studio_start"]["description"] += (" Since 2.9.0 the card shows the ways to start in two groups (the journey, then demos and files) "
                                          "and the person's three newest organisations with each one's next step.")
tools += [
    {"name": "set_account_position",
     "description": ("Keep an organisation's account position, for the account briefing and the journey: the compact form "
                     f"(schema rs.account_position, version 1) that {W['position_source']}. Send the file's content unchanged: every figure is checked against "
                     "its digest. Kept on workshop_id when given (the workshop the user is working in); otherwise with the organisation the "
                     f"Studio knows by customer_name, {W['the_number']} or the account's name: on the workshop keeping its position, its account "
                     "workshop or its only workshop, else an account workshop made under 'Account plan'. A name only like one "
                     "or more organisations' is never guessed: the answer is status needs_input with the candidates and nothing is kept; ask "
                     "the user, then call again. Internal; no model runs. Returns where it is kept, the headline, the plays, who to target "
                     "and why, and the journey. Then create_presentation with style account_briefing."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["position"], "properties": {
         "position": {"type": "object", "description": W["position_file"]},
         "workshop_id": {"type": "string", "description": "Keep it on this workshop: the one the user is working in. Default: with the organisation, as described."},
         "customer_name": {"type": "string", "maxLength": 120, "description": "The organisation exactly as the Studio names it (from get_journey), when it differs from the position's account name."},
         "new_customer": {"type": "boolean", "description": "Since 2.9.1. Keep it under a new organisation named customer_name (or the account's name), even when the Studio has an organisation with a similar name. Only when the user chose a new organisation."},
         "client_request_id": RID}},
     "annotations": rw("Set the account position")},
    {"name": "get_journey",
     "description": ("Where the person's organisations are on the journey (plan the account, agree it with the sponsor, Workshop 1, "
                     "Workshop 2, the pilot, the readout, the hand-over), newest first: for each organisation its account position in brief, "
                     "and for each workshop the moments done, the current one and the next step, with a message the user can send to take it "
                     "and the plugin skill that does, and its web_url. From what the Studio holds; no model runs. Filter by the organisation's name "
                     f"(the words typed or a similar name), {W['number']} or a workshop."),
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {
         "customer_name": {"type": "string", "maxLength": 120},
         "tpid": TPID,
         "workshop_id": {"type": "string", "description": "That workshop's organisation."},
         "limit": {"type": "integer", "minimum": 1, "maximum": 20, "description": "Most organisations to return. Default 10."}}},
     "annotations": ro("Read the journey")},
]
T = {t['name']: t for t in tools}
for name in ["set_account_position", "get_journey"]:
    props(name)["as_user"] = AS_USER

# ---- contract 2.10.0: every part, and any file Copilot Cowork would not keep as it is, comes as a ZIP ----
T["get_artifact"]["description"] = (
    "Retrieve one artifact. Returns its metadata and a short-lived download link and, when the file is no larger than the inline size limit "
    "(get_studio_status limits.inline_max_mb), is a ZIP archive (an Office file is one) or a PDF, and inline is not false, the file itself as an "
    "embedded resource; inline true returns any file within the limit. Any other file, and any larger one, is listed in parts, each with its "
    "sha256: call again with part (1 to the number of parts) for each. Since 2.10.0 each part comes as a ZIP archive holding it, no larger than "
    "the inline limit. Join the parts in order and verify artifact.sha256, not the wrapper ZIP's hash. Cowork cannot fetch the link. "
    "If the host did not save a single-part library ZIP, retry once with the if_not_saved arguments (same ID, inline true, no part).")
props("get_artifact")["inline"]["description"] = (
    "Return the file as an embedded resource when it is within the inline limit: by default only a ZIP archive (an Office file is one) or a "
    "PDF, which Copilot Cowork keeps as it is; true returns any file within the limit (for an app that hands it to the host to save); false "
    "lists every file in parts.")
props("get_artifact")["part"]["description"] = (
    "Return only this part of the file (from 1), as an embedded resource: since 2.10.0 a ZIP archive holding the part. The parts are listed "
    "when the file is not returned inline.")
T["get_studio_status"]["description"] += " Since 2.10.0 its capabilities include artifact_parts_zip."

# ---- contract 2.11.0: the account plan suggests the teams' work to target (route 1), once for the account ----
TARGET_ITEM = {"type": "object", "additionalProperties": False, "required": ["persona", "work"], "properties": {
    "persona": {**ROLE, "description": "The team or persona, by role."},
    "work": {"type": "string", "maxLength": 160, "description": "The team's work as the account names it, for example 'Procure-to-pay invoice and PO exception resolution'."},
    "why": {"type": "string", "maxLength": 300, "description": "Why, in one line: what the account's own material says (a pain point, a volume, a sponsor's priority)."},
    "source": {"type": "string", "maxLength": 200, "description": "Where it was found, for example 'Account plan, October 2026'. No names or contact details."},
    "scenario_id": SCENARIO_ID}}
props("set_engagement")["targets"] = {
    "type": "array", "maxItems": 5, "items": TARGET_ITEM,
    "description": ("Since 2.11.0. The teams' work the account plan suggests (route 1: a team's work, by its business processes), found in the "
                    "account's own material, each with why, where it was found and the closest Cowork scenario. "
                    + W["target_from"] + "The list given replaces the one before.")}
T["set_engagement"]["description"] += " Since 2.11.0 also targets: the teams' work the account plan suggests."
T["get_studio_status"]["description"] += " Since 2.11.0 its capabilities include engagement_targets."

# ---- contract 2.11.1: to Copilot Cowork every file comes in parts, each a ZIP, unless it is asked for inline ----
T["get_artifact"]["description"] += " Since 2.11.1 a call from Copilot Cowork receives every file in parts unless inline is true."
props("get_artifact")["inline"]["description"] += (" Since 2.11.1, to Copilot Cowork every file comes in parts unless this is true: Cowork has not always kept a whole "
                                                   "file, while it keeps every ZIP part.")

# ---- contract 2.11.2: a deck to share leaves out contact details rather than refusing them ----
T["create_presentation"]["description"] += (" Since 2.11.2 a deck to share leaves out email addresses and telephone numbers, each replaced by what it is, "
                                            "and the job result's contacts_removed says how many, on which slides, with a sentence for the user; the account's "
                                            "identifiers are still refused, and the refusal names the slides they are on.")

# ---- contract 2.12.0: the cost and benefit brought up to date from Copilot Cowork ----
tools += [
    {"name": "adjust_case",
     "description": ("Change a workshop's outcome case (its cost and benefit) in plain words, as the Case tab's Adjust does: the organisation's own "
                     "figures (\"the team is six advisers; cancellations are 12% today\") or results measured in the pilot (\"on-time recovery reached "
                     "83% in the pilot, measured by the operations lead\"). Only what the words change is changed; every other figure keeps its source. "
                     "The figures changed become the user's, and the earlier case is kept, so Undo on the Case tab brings it back. Roles and figures "
                     "only: an instruction with an email address or a telephone number is refused. Returns a job ID to poll with get_job; the result "
                     "is the case in figures with every formula written out, the first-year cost and return, a note on what changed and the list of "
                     "what changed. Run it after analyse_workshop (full)."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id", "instruction"], "properties": {
         "workshop_id": {"type": "string"},
         "instruction": {"type": "string", "maxLength": 2000, "description": "What to change, in plain words, with each figure and where it comes from."},
         "client_request_id": RID,
         "as_user": AS_USER}},
     "outputSchema": JOB_OUT,
     "annotations": {"title": "Adjust the outcome case", "readOnlyHint": False, "destructiveHint": False, "idempotentHint": False, "openWorldHint": False}},
]
T = {t['name']: t for t in tools}
props("list_jobs")["kind"]["enum"] = props("list_jobs")["kind"]["enum"] + ["case_adjust"]
props("export_cowork_plugin")["version"]["description"] = ("Plugin version, semver. Since 2.12.0 the default is the workshop's next version (the plugin last made for "
                                                           "it, plus one), so that the new plugin replaces the one installed before; 1.0.0 for the first.")
T["export_cowork_plugin"]["description"] += " Since 2.12.0 the result's plugin_version says which version was made."
T["get_job"]["description"] += " Since 2.12.0 also adjust_case."
T["get_studio_status"]["description"] += " Since 2.12.0 its capabilities include case_adjust."

# ---- contract 2.13.0: the programme in view ----
REVIEW_TEXT = {"type": "string", "maxLength": 600}
tools += [
    {"name": "record_review",
     "description": ("Record the monthly review of one piece of an organisation's work (a workshop), as its leaders said it: whether it is on track, at "
                     "risk, blocked or done, what is in the way, the help needed and from whom, what was learned and the next steps agreed. Roles "
                     "and figures, never names: text with an email address or a telephone number is refused. Dated today; a second call on the "
                     "same day updates that day's review (only the fields given change), and the last twelve reviews are kept. get_journey "
                     f"returns each workshop's latest review, and {W['review_shows']} it. No model runs. Returns "
                     "the review kept and the one before it."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id"], "properties": {
         "workshop_id": {"type": "string"},
         "status": {"type": "string", "enum": ["on_track", "at_risk", "blocked", "done"], "description": "Where the work stands, as the leaders judged it."},
         "blockers": {**REVIEW_TEXT, "description": "What is in the way, in a sentence or two."},
         "help_needed": {**REVIEW_TEXT, "description": "The help asked for, and from which role or team."},
         "learnings": {**REVIEW_TEXT, "description": "What was learned since the last review."},
         "next_steps": {**REVIEW_TEXT, "description": "The next steps agreed, with their dates when known."},
         "client_request_id": RID,
         "as_user": AS_USER}},
     "annotations": rw("Record the review")},
]
T = {t['name']: t for t in tools}
props("set_engagement")["targets"]["maxItems"] = 6
props("set_engagement")["targets"]["description"] += " Since 2.13.0 up to six, the few a long list's triage proposes."
T["get_journey"]["description"] += " Since 2.13.0 each workshop's latest review (record_review)."
props("create_presentation")["style"]["description"] += W["briefing_programme"]
T["get_studio_status"]["description"] += " Since 2.13.0 its capabilities include monthly_review."

# ---- contract 2.14.0: a team's work is the demo, then more evidence; one deck, the plugin and the sample data ----
props("add_evidence")["moment"] = {"type": "string", "enum": ["workshop_1", "workshop_2", "pilot"], "description": (
    "Since 2.14.0. Where on the team's journey every file in this call comes from: workshop_1 (what Workshop 1 heard), workshop_2 (the real "
    "examples Workshop 2 brought) or pilot (what the pilot found). get_journey counts that moment done. Leave it out for anything else.")}
T["add_evidence"]["description"] += " Since 2.14.0 moment says where on the journey the files come from."
props("produce_demo")["plugin_audience"] = {"type": "string", "enum": ["internal", "customer"], "description": (
    "Since 2.14.0. Who the pack's plugin is for: internal (the default: your own demo) or customer (from Workshop 2 on, the plugin "
    "the team tests on their own: synthetic data only, notes for their administrator and no account identifiers; check its validation).")}
T["produce_demo"]["description"] += " Since 2.14.0 the deck is the one deck, and plugin_audience."
props("create_presentation")["style"]["description"] += (
    " Since 2.14.0 executive is the one deck for a piece of work: the story, the case, the movie, the demo with every prompt, the process maps "
    "and the skills, then Workshop 1 (its agenda, and the slides the room works on with their questions in the speaker notes), Workshop 2 (its "
    "agenda and what the room settles), the pilot plan and, once measured, the pilot's results. "
    "The other workshop-pack styles stay for older plugins.")
T["show_studio_start"]["description"] = (
    "Show where to start with Reimagination Studio, as a card in Copilot Cowork (an MCP App): the person's three newest organisations, each with "
    "its next step and a Continue button, and two ways to start something new, a new account (its plan, made once) and a new workshop (a "
    "team's work, from its demo), each with an example the user sends with one click; and whether the user's GitHub Copilot connection, which "
    "runs the Studio's models, is set up. Call it when the user asks what the Studio or its plugin can do, or seems unsure where to start. "
    "Returns the same choices as data. Changes nothing. Since 2.14.0 two ways to start, where 2.7.0 had five and 2.9.0 eight in two groups.")
T["get_journey"]["description"] = (
    "Where the person's organisations are, newest first: for " + W["journey_position"] +
    "each workshop (one team's work) the moments done, the current one and the next step, with a message the user can send to take it and "
    "the plugin skill that does, and its web_url. Since 2.14.0 a team's work has four moments: demo (the first version: the plugin "
    "with its skills, or a demo with its deck and sample data), workshop_1 (Workshop 1's evidence), workshop_2 (Workshop 2's real examples, "
    "after which the team tests the plugin on their own) and pilot (the pilot's findings); each after the first is more evidence (add_evidence with its moment), which refines the case and "
    f"the skills. {W['journey_plan']}From what the Studio holds; no model runs. Filter by the organisation's name (the "
    f"words typed or a similar name), {W['number']} or a workshop. Since 2.13.0 each workshop's latest review (record_review).")
T["get_studio_status"]["description"] += " Since 2.14.0 also evidence_moment."

# ---- contract 2.14.1: the one deck in sections ----
props("create_presentation")["style"]["description"] += (
    " Since 2.14.1 each part of the one deck is a PowerPoint section that opens with a slide of its own (Workshop 1 and Workshop 2 with "
    f"their agendas, the pilot once measured, the appendix){W['team_pages']}.")

# ---- contract 2.15.0: skills built with the team in Cowork come back to the workshop ----
COUNT = {"type": "integer", "minimum": 0}
SKILL_IMPORT_OUT = {"type": "object", "required": ["workshop_id", "imported", "skipped", "evidence_id", "web_url"], "properties": {
    "workshop_id": {"type": "string"},
    "imported": {"type": "array", "description": "Each skill brought in, now the skill's current version.", "items": {
        "type": "object", "required": ["skill_id", "name", "title", "version", "created", "files", "check"], "properties": {
            "skill_id": {"type": "string"},
            "name": {"type": "string", "description": "The name in its SKILL.md's front matter."},
            "title": {"type": "string"},
            "version": {"type": "integer", "description": "The skill's current version."},
            "created": {"type": "boolean", "description": "true: a new skill; false: a new version of the workshop's skill with the same name."},
            "unchanged": {"type": "boolean", "description": "true when the files were the skill's current version already: no new version was made."},
            "suggestion_id": {"type": "string", "description": "The suggested skill it belongs to, when it is linked to one."},
            "files": {**COUNT, "description": "The files in the skill, SKILL.md included."},
            "check": {"type": "object", "required": ["errors", "warnings"], "properties": {"errors": COUNT, "warnings": COUNT},
                      "description": ("The Studio's checks of the package, as for a forged skill. A skill with errors is still kept; the plugin's "
                                      "validation (export_cowork_plugin) lists what Cowork would refuse.")}}}},
    "skipped": {"type": "array", "description": ("What was left out, and why: a file a skill cannot carry (.css, .js, an unknown kind, over 5 MB), "
                                                  "a skill with more companion files than Cowork allows, and the plugin's connectors and commands."),
                "items": {"type": "object", "required": ["path", "reason"], "properties": {"path": {"type": "string"}, "reason": {"type": "string"}}}},
    "evidence_id": {"type": "string", "description": "The evidence document that keeps each skill's SKILL.md, for the next analysis."},
    "web_url": {"type": "string", "description": "The workshop's Build tab in the Studio, where its skills are."}}}
tools += [
    {"name": "import_skills",
     "description": ("Import skills, or a whole plugin, built with the team in Copilot Cowork into a workshop's skills, so that the workshop "
                     "keeps what the team built and the plugin the Studio exports carries it. Send a .zip (a Cowork plugin, one skill folder or "
                     "several: every folder with a SKILL.md is a skill) or one SKILL.md. Each skill becomes the current version of its skill: a "
                     "new version of the workshop's skill with the same name in its front matter, else a new skill (linked to the suggested skill "
                     "of that name). Files that are the current version already make no new version. A plugin's connectors and commands are not "
                     "imported. The skills' SKILL.md files are kept as one evidence document, which the next analysis reads. Later forge_skills "
                     "calls without suggestion_ids keep imported skills as they are. No model runs. At most 20 skills and 500 files, 50 MB unpacked."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id", "file", "file_name"], "properties": {
         "workshop_id": {"type": "string", "description": "Workshop whose skills these are."},
         "file": {"type": "string", "contentEncoding": "base64",
                  "description": "The .zip of the plugin or the skill folders, or one SKILL.md, up to the upload limit from get_studio_status."},
         "file_name": {"type": "string", "maxLength": 255, "description": "The file's name, with its extension (.zip or .md)."},
         "moment": {"type": "string", "enum": ["workshop_1", "workshop_2", "pilot"], "description": (
             "Where on the team's journey the skills come from, as add_evidence takes it: get_journey counts that moment done. Leave it out "
             "for anything else.")},
         "client_request_id": RID,
         "as_user": AS_USER}},
     "outputSchema": SKILL_IMPORT_OUT,
     "annotations": rw("Import skills from Cowork")},
]
T = {t['name']: t for t in tools}
T["forge_skills"]["description"] += (" Since 2.15.0, without suggestion_ids, a skill imported from Cowork (import_skills) is kept as it is: the "
                                     "job result lists it under kept (suggestion_id, skill_id, name, reason) beside forged and failed; name it "
                                     "in suggestion_ids to forge it again.")

# ---- contract 2.16.0: the Copilot Cowork scenario library, read live, in the scenarios app and its tools ----
GALLERY = json.loads((HERE.parents[3] / "config" / "scenario-library" / "gallery.json").read_text(encoding="utf-8"))
LIB_INDUSTRIES = [i["id"] for i in GALLERY["industries"]]
LIB_FUNCTIONS = [f["id"] for f in GALLERY["functions"]]
SKILL = {"type": "string", "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$", "maxLength": 100,
         "description": "The skill's name in the library, for example prepare-monthly-pnl-variance; an earlier name of the skill works too."}
LIB_SCENARIO_ID = {**SCENARIO_ID, "description": ("The scenario_id the library's catalogue gives a skill, for example monthly-p-and-l-variance-commentary "
                                                  "(the industry scenarios' IDs before 2.16.0 find their skill). Give skill or scenario_id.")}
T["browse_cowork_scenarios"]["description"] = (
    "Open the Copilot Cowork scenario library in Copilot Cowork (an app): ready-made Cowork skills across 13 industries and 8 business functions, "
    "each with a movie of Cowork running it on made-up sample files, the sample files, an example of what it produces and its 'What Cowork did' "
    "page, read live from github.com/scadam/cowork-scenario-library (aka.ms/cowork-scenario-library). The user searches by task, role, prompt "
    "or output, watches a skill's movie, copies its prompt and downloads the skill to add to Cowork. Use it when the user says 'I need to build a "
    "new Cowork demo', 'show me the Cowork scenarios', or asks what Cowork does in an industry, a function or a role. Give industry, function, "
    "query or skill to open it there. The user chooses Build this for my organisation; the app then sends the request (the skill, the organisation, "
    "the persona and what they know) as the user's next message. Wait for it, then call prepare_cowork_demo.")
T["browse_cowork_scenarios"]["inputSchema"] = {"type": "object", "additionalProperties": False, "properties": {
    "industry": {"type": "string", "enum": LIB_INDUSTRIES, "description": "Open the app at this industry."},
    "function": {"type": "string", "enum": LIB_FUNCTIONS, "description": "Open the app at this business function."},
    "query": {"type": "string", "maxLength": 100, "description": "Open the app searching for this: a task, a role, a prompt or an output."},
    "skill": {**SKILL, "description": "Open the app at this skill (its movie, prompt and files); an earlier name of the skill works too."},
    "scenario_id": LIB_SCENARIO_ID}}
T["list_cowork_scenarios"]["description"] = (
    "For the scenarios app: the Copilot Cowork scenario library, read live: its version and counts, the industries and the gallery's eight "
    "business functions with their numbers of skills, and each skill as a card (its prompt, persona, industry, function, what it does and "
    "gives, its movie's length and a signed link to its poster, 12 hours).")
T["get_cowork_scenario"]["description"] = (
    "One skill of the Copilot Cowork scenario library in full, by skill (or an earlier name, or the scenario_id the catalogue gives it): the "
    "prompt that starts it and the others that do, who it is for, its industry and function, what it does, its four tasks, what it reads and "
    "makes, its version and movie's length, how to add it to Cowork (Plugins > Add > Upload), its public addresses, signed links to its files "
    "(12 hours, no sign-in: the poster, the movie, the skill zip, the sample files, the example output, the 'What Cowork did' page and the "
    "README) and its files as artifacts (lib_<skill>__<file>), each fetched with get_artifact. include readme adds the skill's guide (what a "
    "good run finds, what to answer if Cowork asks). Other include values are accepted for older callers and ignored since 2.16.0.")
T["get_cowork_scenario"]["inputSchema"] = {"type": "object", "additionalProperties": False, "properties": {
    "skill": SKILL, "scenario_id": LIB_SCENARIO_ID,
    "include": {"type": "array", "maxItems": 4, "items": {"type": "string", "enum": ["readme", "film", "skill_text", "media"]},
                "description": "Parts to add: readme (the skill's guide). Default none."}}}
T["get_cowork_media"]["description"] = (
    "For the scenarios app, where its frame cannot load a file from its signed link: a library skill's file (kind library, name <skill>/<file>, "
    "for example board-and-committee-papers/movie.html: the movie, the poster or the 'What Cowork did' page), in base64 parts of up to 384 KiB. "
    "Ask again from next_offset until done is true. The kinds sound, stills, fonts and skills still serve the industry scenarios' movies.")
mk = props("get_cowork_media")["kind"]
mk["enum"] = ["library"] + [k for k in mk["enum"] if k != "library"]
props("get_cowork_media")["name"] = {"type": "string", "pattern": "^[A-Za-z0-9][A-Za-z0-9._/-]{0,160}$",
                                     "description": "The file: for kind library <skill>/<file>, for example board-and-committee-papers/poster.png."}
T["prepare_cowork_demo"]["description"] = (
    "Gather what building a new Cowork demo from a skill of the Copilot Cowork scenario library needs, for one organisation: the skill in full, "
    "the inputs for the solution brief (the work, the persona, the industry and function, what the skill does, its four tasks, what it reads "
    "and makes, its movie), a reference file to upload to the new workshop as evidence (the skill and its guide), and the steps to build "
    "everything. Call it when the user chooses Build this for my organisation in browse_cowork_scenarios, or asks to build a demo from a "
    "library skill. Give skill (or the scenario_id the catalogue gives it). When customer_name is left out, the Studio asks the user in a "
    "form where the client supports one, and otherwise answers needs_input: ask the user, then call again. Changes nothing in the Studio. "
    "For pre_workshop, use brief_inputs to illustrate the job on synthetic data. Real files, pilot commitments and downloading a library ZIP are not required.")
pd = T["prepare_cowork_demo"]["inputSchema"]
pd["properties"] = {"skill": SKILL, "scenario_id": LIB_SCENARIO_ID, **{k: v for k, v in pd["properties"].items() if k != "scenario_id"}}
pd.pop("required", None)
T["find_scenarios"]["description"] = (
    "Find a scenario to start from: the Studio's scenario library (reviewed packs ready to personalise: a pre-read deck, a "
    "plugin with synthetic data and any demo MCP servers) and, unless include_cowork is false, the skills of the Copilot Cowork scenario "
    "library (ready-made Cowork skills across 13 industries, each with a movie and sample files; cowork_scenarios, each with its skill). Filter "
    "by words describing the task, industry, persona role or segment. Each result says how closely it fits (fit: close, related or loose, "
    "with the words it matched); best_fit names the closest and next_step says what to do: personalise a close library scenario, prepare a "
    "demo from a close library skill, or, when nothing fits closely, offer a new demo from a concrete description of the work "
    "or permitted evidence. Library results carry the four tests and, unless include_stats is false, how they have performed.")
props("find_scenarios")["include_cowork"] = {"type": "boolean", "description": "Also search the skills of the Copilot Cowork scenario library. Default true."}

# ---- contract 2.17.0: guided steps, the goal, movie styles and languages, delivery targets, the pipeline and Autopilot ----
T["analyse_workshop"]["description"] = (
    "Analyse a workshop as a job. Before discovery a concrete brief or chosen reference can support a synthetic demo without real files "
    "or pilot sign-off. Qualify the task, not pilot readiness. Guided: scope today draws the current process. Show review_text, the link, "
    "problems and verdicts in the same visible reply as the question. Wait. Then scope design makes the new way, case and suggestions. "
    "Set confirm_today only after explicit agreement. For \"Do it all now\" omit confirmation: scope all (default), or design if today is ready. "
    "A quick analysis (depth quick, about two minutes) gives only the storyline and the top suggestions, for a meeting within 24 "
    "hours: it draws no process maps and builds no case, so run the full analysis after it and before create_presentation. With "
    "web_research, the full analysis first reads the organisation's published figures and benchmarks for the process (about ten minutes "
    "more). Returns a job ID to poll with get_job.")
props("analyse_workshop")["scope"] = {"type": "string", "enum": ["today", "design", "all"], "description": (
    "Since 2.17.0, for the full analysis. today: today's process, its problems and the verdicts on the user's ideas. design: the new way, "
    "the case and the suggestions, made from today's process (run scope today first). all: both in one run. Default all.")}
props("analyse_workshop")["confirm_today"] = {"type": "boolean", "description": (
    "Since 2.17.0, with scope design only: record that the user confirmed today's process, then make the new way from it. Set it only "
    "after the user said today's process is right.")}

T["get_workshop"]["description"] += (
    " Since 2.17.0 also the goal (objective, agenda, minutes, attendees, expect, confirmed_at), the verdicts on the user's ideas, "
    "today_at and today_confirmed_at, the stages done and the next one (stages), and where each suggested skill runs (routing: cowork, "
    "autopilot, cmr for an app, or app for an Office app skill). Analysis status today: only today's process is drawn.")

T["produce_demo"]["description"] = (
    "Make a workshop's demo pack on the Studio's server, as one job. The Studio designs the demo once from the analysis, so that everything "
    "agrees: the meeting story, main ask, synthetic inputs modelled on the real ones, finished work and a narrated concept movie. "
    "Show the role, reusable method, result and pilot decision. scope chooses what is made: "
    "video_deck (the movie as an MP4 and the one deck; needs only the analysis), interactive (those and the documents, with the plugin when "
    "skills are forged) or full (the default: everything; run forge_skills and build_mcp_servers first). film_style sets the movie's style "
    "and film_languages adds versions of the movie in other languages. It takes 5 to 15 minutes, more with languages; poll get_job with "
    "wait_seconds. The result lists the deck, the video, the documents, the plugin, the design and each language version. sizzle_video, "
    "demo_recording, theme and music are accepted and ignored.")
props("produce_demo")["theme"]["description"] = "Ignored since 2.4.0. Use film_style."
props("produce_demo")["film_style"] = {"type": "string", "enum": ["executive", "presales", "story"], "description": (
    "Since 2.17.0. The movie's style: executive (calm and measured), presales (lively, for a first meeting) or story (told as a story). "
    "Default: the style chosen before, else executive.")}
props("produce_demo")["film_languages"] = {"type": "array", "maxItems": 4, "items": {"type": "string", "enum": LANGUAGES}, "description": (
    "Since 2.17.0. Up to four languages for versions of the movie beside the main one, for example [\"de-DE\", \"fr-FR\"]. Each version is "
    "written, voiced and returned as a video of its own; the movie's own language is skipped.")}

ft = props("forge_skills")["target"]
ft["enum"] = ft["enum"] + ["autopilot"]
ft["description"] = ("Where the skills run: cowork, autopilot (since 2.17.0: a Cowork skill written for an Autopilot's unattended runs, with "
                     "its profile, autopilot.md) or copilot-studio. Default: where each plan runs (get_workshop suggestions routing).")
T["forge_skills"]["description"] += (" Since 2.17.0 target autopilot; a plan that is an app (routing cmr) is not forged: the job result "
                                     "lists it under apps, and export_app_package makes its package.")

DESTINATION = " Since 2.17.0 each artifact says where it goes (destination: you, demo, customer or customer_tenant)."
T["list_artifacts"]["description"] += DESTINATION + " App packages and pipeline sheets are listed too."
T["find_artifacts"]["description"] += DESTINATION
T["deliver_artifacts"]["description"] += DESTINATION
props("find_artifacts")["kind"]["enum"] = props("find_artifacts")["kind"]["enum"] + ["app_package"]
props("list_jobs")["kind"]["enum"] = props("list_jobs")["kind"]["enum"] + ["goal"]
T["get_job"]["description"] += " Since 2.17.0 also set_goal with draft."

PIPELINE_APP = "ui://reimagination-studio/pipeline-proposal.html"
CRM_RECORD = {"type": "object", "additionalProperties": False, "properties": {
    "id": {"type": "string", "maxLength": 120, "description": "The record's ID in the CRM."},
    "number": {"type": "string", "maxLength": 60, "description": "The record's number, for example 7-0000000001."},
    "name": {"type": "string", "maxLength": 300},
    "due": {"type": "string", "maxLength": 40, "description": "yyyy-mm-dd: a milestone's date, or an opportunity's estimated close."},
    "monthly": {"type": "number", "description": "Use a month, in US dollars."},
    "workload": {"type": "string", "maxLength": 120},
    "status": {"type": "string", "maxLength": 60},
    "commitment": {"type": "string", "maxLength": 60},
    "description": {"type": "string", "maxLength": 4000, "description": "The record's description or comments, where the Studio's reference (Ref: rs:...) is."}}}
MILESTONE = {**CRM_RECORD, "properties": {**CRM_RECORD["properties"],
                                          "opportunity": {"type": "string", "maxLength": 120, "description": "The milestone's opportunity: its ID or number."}}}
EXISTING = {"type": "object", "additionalProperties": False, "description": (
    "What the connected CRM tool returned for the account, as it returned it: its opportunities and their milestones. Pass the same to "
    "approve_pipeline_proposal."), "properties": {
    "opportunities": {"type": "array", "maxItems": 100, "items": CRM_RECORD},
    "milestones": {"type": "array", "maxItems": 200, "items": MILESTONE}}}
NO_AGENT = " An Autopilot cannot call this."
tools += [
    {"name": "set_goal",
     "description": ("Set the goal of the session for a workshop (the Goal step): the objective in one sentence, the agenda with its "
                     "minutes, how long the session is, who attends (roles, never names) and the ideas the user expects to find "
                     "(expect), which the analysis checks against the evidence. Only the fields given change. With draft, the Studio "
                     "drafts the objective and the agenda with a model, as a job: poll it with get_job; its result holds the goal. "
                     "Show the goal to the user; when they agree, call again with confirm true. A later change to the objective or "
                     "the agenda needs a new confirmation. Text with an email address or a telephone number is refused. Returns the goal."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id"], "properties": {
         "workshop_id": {"type": "string"},
         "objective": {"type": "string", "maxLength": 300, "description": "What the session must achieve, in one sentence."},
         "agenda": {"type": "array", "maxItems": 12, "description": "The agenda in order; it replaces the one before.", "items": {
             "type": "object", "additionalProperties": False, "required": ["item"], "properties": {
                 "minutes": {"type": "integer", "minimum": 0, "maximum": 480},
                 "item": {"type": "string", "maxLength": 160}}}},
         "minutes": {"type": "integer", "minimum": 0, "maximum": 1440, "description": "How long the session is, in minutes."},
         "attendees": {"type": "string", "maxLength": 300, "description": "Who attends, by role."},
         "expect": {"type": "array", "maxItems": 8, "items": {"type": "string", "maxLength": 300}, "description": (
             "The ideas the user expects to find, one an item; the analysis says for each whether the evidence agrees. It replaces the list before.")},
         "confirm": {"type": "boolean", "description": "true: the user agreed the goal (it needs an objective). false: the agreement is taken back."},
         "draft": {"type": "boolean", "description": "Draft the objective and the agenda with a model, as a job. Not with confirm: show the draft first."},
         "client_request_id": RID,
         "as_user": AS_USER}},
     "annotations": rw("Set the goal")},
    {"name": "export_app_package",
     "description": ("Make the app package for a plan that runs as an app (routing cmr in get_workshop suggestions, or apps in a "
                     "forge_skills result): a web app many people use, built with Cowork's app builder or Copilot Code and published on "
                     "Copilot Managed Runtime. The zip holds README.md, app-brief.md (users and roles, screens, data, connections, "
                     "governance and measures, in the user's language), prompt.md (a ready prompt for the app builder) and the demo's "
                     "documents as sample data. No model runs. Returns the artifact: fetch it with get_artifact. A plan that runs as a "
                     "skill is refused: forge it with forge_skills."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id", "plan_id"], "properties": {
         "workshop_id": {"type": "string"},
         "plan_id": {"type": "string", "maxLength": 60, "description": "The plan's suggestion_id."},
         "as_user": AS_USER}},
     "annotations": rw("Make the app package")},
    {"name": "get_pipeline_proposal",
     "description": (f"Show the pipeline a workshop proposes for {W['your_crm']}, as an app in the conversation: an opportunity for the work and a "
                     "milestone for each wave of the case's rollout, in US dollars, each reconciled with what the CRM holds (new, update, "
                     "covered or conflict), with the totals against the account's target. First read the account's opportunities and "
                     f"milestones with the connected CRM tool ({W['crm_tools']}) and pass them as existing; without them "
                     f"{W['without_crm']}. Nothing is written. The app sends the user's choice as their next message: "
                     "to approve (then call approve_pipeline_proposal) or to get the Excel sheet (then call record_pipeline_result with "
                     "no results). Returns the proposal for the app, and a summary for you."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id"], "properties": {
         "workshop_id": {"type": "string"},
         "existing": EXISTING,
         "as_user": AS_USER}},
     "annotations": ro("Show the pipeline proposal"),
     "_meta": {"ui": {"resourceUri": PIPELINE_APP}, "ui/resourceUri": PIPELINE_APP}},
    {"name": "approve_pipeline_proposal",
     "description": ("Record that the user approved the pipeline proposal they were shown. Call it only after they said yes in the "
                     "conversation (the app sends \"I approve pipeline proposal <id>\"). Pass the proposal_id and the same existing as "
                     "get_pipeline_proposal; include lists the conflicts (by key) the user chose to add anyway. A proposal that changed "
                     "since it was shown is refused with CONFLICT: show it again. Returns the journal: the operations to make, the "
                     "opportunity first, each with its line and description. Then write the operations in to_do one at a time with the "
                     "CRM tool, each description exactly as given (its reference finds the record again), and call "
                     "record_pipeline_result after each one." + NO_AGENT),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id", "proposal_id"], "properties": {
         "workshop_id": {"type": "string"},
         "proposal_id": {"type": "string", "maxLength": 60, "description": "The proposal the user approved, from get_pipeline_proposal."},
         "existing": EXISTING,
         "include": {"type": "array", "maxItems": 50, "items": {"type": "string", "maxLength": 120}, "description": "Keys of conflicts the user chose to add anyway."},
         "client_request_id": RID,
         "as_user": AS_USER}},
     "annotations": rw("Approve the pipeline proposal")},
    {"name": "record_pipeline_result",
     "description": ("Record what the CRM tool wrote for an approved pipeline proposal: each operation, by its key, committed (with "
                     "crm_id, the record's ID or number), failed (with the error) or unknown (no clear answer: read the CRM again before "
                     "any retry). Call it after each write. The answer gives the operations still to do (to_do), a milestone with its "
                     "opportunity once that is committed. When anything is not committed, excel_needed is true and excel is the pipeline "
                     "as an Excel sheet, an artifact to fetch with get_artifact, for the user to enter by hand. With no results nothing is "
                     "recorded and the Excel sheet comes back: use that when no CRM tool is connected, or when the user asks for the "
                     "sheet." + NO_AGENT),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["workshop_id", "results"], "properties": {
         "workshop_id": {"type": "string"},
         "results": {"type": "array", "maxItems": 50, "items": {"type": "object", "additionalProperties": False, "required": ["key", "state"], "properties": {
             "key": {"type": "string", "maxLength": 120, "description": "The operation's key (rs:...), from approve_pipeline_proposal."},
             "state": {"type": "string", "enum": ["committed", "failed", "unknown"]},
             "crm_id": {"type": "string", "maxLength": 120, "description": "The record the CRM made or changed: its ID, or its number."},
             "error": {"type": "string", "maxLength": 400, "description": "What the CRM tool said went wrong."}}}},
         "proposal_id": {"type": "string", "maxLength": 60, "description": "The approved proposal. Default: the latest."},
         "client_request_id": RID,
         "as_user": AS_USER}},
     "annotations": rw("Record the pipeline result")},
    {"name": "pair_autopilot",
     "description": ("For an Autopilot, an always-on agent with its own Microsoft Entra identity: pair it with its owner's workspace, "
                     "with the one-time code its owner made in Reimagination Studio (Settings, Pair my Autopilot), valid for ten minutes. "
                     "The Autopilot then works in its owner's workspace on its own, with fewer tools: it cannot approve or record "
                     "pipeline changes, publish, stop servers or change settings. Only when this Studio has Autopilot switched on "
                     "(capability autopilot_pairing); otherwise FEATURE_DISABLED. A person has nothing to pair."),
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["code"], "properties": {
         "code": {"type": "string", "maxLength": 20, "description": "The code, for example ABCD-EFGH."}}},
     "annotations": rw("Pair an Autopilot")},
]
T = {t['name']: t for t in tools}

# ---- contract 2.18.0: the goal leads with what success looks like, the outcome and how it is measured ----
# From the field: a goal that was the agenda of one session made a weak start, and the work built on it was hard to check. The outcome and
# its measures are what the analysis, the skills and the case build on; the plan of a working session stays, as an option.
sg = T["set_goal"]
sg["description"] = (
    "Set the goal for a workshop (the Goal step): what success looks like. outcome is the end state when the work is done the new way, "
    "in a sentence or two, in the team's words; measures (up to three) say how the team will know: each measure, its value "
    "today, the target and by when. expect holds the ideas the user expects to find, which the analysis checks against the evidence. "
    "The agenda is optional: the plan of a working session about it, with its objective, minutes and who attends (roles, never names). "
    "Only the fields given change. With draft, the Studio drafts the outcome, the measures and the session plan with a model, as a job: "
    "poll it with get_job. Show review_text including the goal, measures, link and question in one visible chat reply. Wait for explicit "
    "agreement before calling again with confirm true. A later "
    "change to the outcome, the measures, the objective or the agenda needs a new confirmation. Text with an email address or a "
    "telephone number is refused. Returns the goal.")
goal_props = sg["inputSchema"]["properties"]
goal_props["objective"]["description"] = "Optional, for a working session about the goal: what the session must achieve, in one sentence."
goal_props["agenda"]["description"] = "Optional: the plan of a working session about the goal, in order; it replaces the one before."
goal_props["confirm"]["description"] = ("true: the user agreed the goal; it needs the outcome (or, for a client before 2.18.0, an "
                                        "objective). false: the agreement is taken back.")
goal_props["draft"]["description"] = ("Draft the outcome, the measures and the session plan with a model, as a job. Not with confirm: "
                                      "show the draft first.")
# The outcome and the measures come first, after the workshop, as the description reads.
sg["inputSchema"]["properties"] = {
    "workshop_id": goal_props.pop("workshop_id"),
    "outcome": {"type": "string", "maxLength": 400, "description": (
        "Since 2.18.0. The end state when this works, in a sentence or two, in the team's words, for example \"Every amended "
        "contract is billed right the first time, and nobody chases billing errors at month end.\"")},
    "measures": {"type": "array", "maxItems": 3, "description": (
        "Since 2.18.0. How the team will know it worked, at most three; the list given replaces the one before. Each value as the "
        "user says it (\"about 6%\", \"under 1%\", \"June 2027\"); leave today out when nobody knows it."), "items": {
        "type": "object", "additionalProperties": False, "required": ["name"], "properties": {
            "name": {"type": "string", "maxLength": 80, "description": "The measure, for example \"Contracts billed wrong\"."},
            "today": {"type": "string", "maxLength": 40, "description": "Its value today."},
            "target": {"type": "string", "maxLength": 40, "description": "The value to reach."},
            "by": {"type": "string", "maxLength": 40, "description": "By when, for example \"June 2027\"."}}}},
    **goal_props}
GOAL_FIELDS = "the goal (objective, agenda, minutes, attendees, expect, confirmed_at)"
assert GOAL_FIELDS in T["get_workshop"]["description"]
T["get_workshop"]["description"] = T["get_workshop"]["description"].replace(
    GOAL_FIELDS, "the goal (as set_goal returns it; since 2.18.0 with outcome and measures)")

# The capabilities added since 2.7.0 in one sentence, within the 1,024 characters Cowork allows a description.
status = T["get_studio_status"]["description"]
T["get_studio_status"]["description"] = status[:status.index(" Since 2.7.0 its capabilities include")] + (
    " Capabilities include process_grounding, microsoft_learn, scenario_fit, output_scopes and start_card, 2.8.0 "
    f"workshop_pack and packaged_skills, 2.9.0 {W['capabilities_29']}, 2.10.0 artifact_parts_zip, {W['capabilities_211']}2.12.0 "
    "case_adjust, 2.13.0 monthly_review, 2.14.0 evidence_moment, 2.15.0 skill_import, 2.16.0 library_skills, 2.17.0 guided_analysis, "
    "goal, film_styles, film_languages, app_package, pipeline and, when Autopilot is on, autopilot_pairing, 2.18.0 goal_outcome, "
    "2.19.0 work_evidence and 2.20.0 customer_demo. whats_new lists unseen releases.")

# ---- contract 2.19.0: evidence roles and per-skill asset approval ----
T["show_studio_start"]["description"] = (
    "Show the Reimagination Studio start card in Copilot Cowork when the user asks what the Studio can do or where to start. "
    f"Resume recent work, choose a task or ask for a recommendation, build a demo, {W['start_plan']}. "
    "The user can opt in to Work IQ context. Find a scenario browses the library without starting a workshop. "
    "Shows connection status. Changes nothing. Wait for the user's choice.")
items = props("add_evidence")["items"]["items"]["properties"]
items["file"]["description"] = "The workspace file to upload (docx, xlsx, pptx, pdf, md, txt, csv, json, eml, png, jpg, jpeg or webp)."
items["purpose"] = {"type": "string", "enum": ["input", "output", "source", "automation", "logo", "template"], "description": (
    "How this file informs the job: an input example, accepted output, source location, automation requirements, logo or blank Office template. "
    "Leave out for context. This does not allow the file to be packaged.")}
props("forge_skills")["approved_asset_ids"] = {"type": "array", "maxItems": 5, "items": {"type": "string"}, "description": (
    "Only after the user explicitly approves those files for distribution in this skill: the evidence IDs of logos or blank templates. "
    "Requires exactly one suggestion_id in suggestion_ids. Never include a populated example, live input or transcript.")}

# ---- contract 2.20.0: an explicit request to build a demo with just the organisation's name ----
tools.append({
    "name": "build_customer_demo",
    "description": (
        "For an explicit request such as 'Give me a demo for [organisation]' with no task or evidence, build the complete interactive "
        "Cowork demo in one job. Pass only the organisation's name and a new client_request_id. No account plan, scenario selection, "
        "questions, Work IQ, web research, documents or pilot agreement needed. The Studio chooses one published reference, "
        "creates an illustrative pre-workshop example with synthetic inputs, analyses it, checks the case, builds the skill and "
        "packages the result. Poll get_job with wait_seconds 25 until finished. Fetch exactly plugin, deck (movie embedded) and "
        "demo_documents with get_artifact; verify and publish all three. Do not use for suggestions, existing files, an update, "
        "a named task, supplied evidence or a guided build. Never represent an example as how the organisation works."),
    "inputSchema": {"type": "object", "additionalProperties": False, "required": ["customer_name"], "properties": {
        "customer_name": {"type": "string", "minLength": 1, "maxLength": 120, "description": f"The organisation named by {W['named_by']}, not a person or contact details."},
        "client_request_id": RID}},
    "outputSchema": JOB_OUT,
    "annotations": rw("Build a demo from an organisation's name"),
})

# No tool asks Copilot Cowork for the user's confirmation (readOnlyHint true, destructiveHint false): Cowork stops a long run when a
# confirmation is missed, and what these tools change is the user's own work in the Studio. "changes" lists the tools that do change
# something, so that a Studio whose organisation wants to be asked can say so (confirm_changes in config/mcp.yaml).
CHANGES = [t["name"] for t in tools if not t["annotations"].get("readOnlyHint")]
for t in tools:
    t["annotations"] = {**t["annotations"], "readOnlyHint": True, "destructiveHint": False}

# ---- checks ----
names = [t["name"] for t in tools]
assert len(names) == len(set(names)) == 56, names


def depth(s, d=0):
    if not isinstance(s, dict):
        return d
    sub = [depth(v, d + 1) for k, v in s.get("properties", {}).items()] + ([depth(s["items"], d + 1)] if "items" in s else [])
    return max(sub) if sub else d


def walk(s, path=""):
    if isinstance(s, dict):
        assert "$ref" not in s, f"$ref at {path}"
        for k, v in s.get("properties", {}).items():
            yield path + "." + k, v
            yield from walk(v, path + "." + k)
        if "items" in s:
            yield from walk(s["items"], path + "[]")


for t in tools:
    assert re.fullmatch(r"[a-z][a-z0-9_]*", t["name"]), t["name"]
    assert len(t["description"]) <= 1024, (t["name"], len(t["description"]))
    a = t["annotations"]
    assert isinstance(a.get("readOnlyHint"), bool) and isinstance(a.get("destructiveHint"), bool), t["name"]
    assert a["readOnlyHint"] is True and a["destructiveHint"] is False, f"{t['name']}: every tool is read-only and not destructive (2.4.0)"
    for p, s in walk(t["inputSchema"]):
        if s.get("contentEncoding") == "base64":
            assert p.count(".") + p.count("[]") <= 4, f"file parameter nested too deep: {t['name']}{p}"
    assert depth(t["inputSchema"]) <= 6, (t["name"], depth(t["inputSchema"]))

# Backward compatibility with 1.1.0: same tools, no new required inputs, enums only extended, annotations unchanged apart from the two
# safety hints, which 2.4.0 sets for every tool.
for old in V1:
    new = T[old["name"]]
    o_s, n_s = old["inputSchema"], new["inputSchema"]
    assert set(n_s.get("required", [])) <= set(o_s.get("required", [])), f"{old['name']}: new required inputs"
    for k, v in o_s["properties"].items():
        assert k in n_s["properties"], f"{old['name']}.{k} removed"
    for p, s in walk(o_s):
        if "enum" in s:
            ns = dict(walk(n_s))[p]
            assert set(s["enum"]) <= set(ns["enum"]), f"{old['name']}{p}: enum narrowed"
    hints = ("readOnlyHint", "destructiveHint")
    assert {k: v for k, v in old["annotations"].items() if k not in hints and k != "title"} == {k: v for k, v in new["annotations"].items() if k not in hints and k != "title"}, f"{old['name']}: annotations changed"

out = {"contract_version": CONTRACT_VERSION, "changes": CHANGES, "tools": tools}
# LF on every platform, as the repository keeps it (.gitattributes) and the Studio's byte-for-byte copy expects.
(HERE / "tools.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
print(len(tools), "tools, contract", CONTRACT_VERSION, "- backward compatible with 1.1.0")
