# Microsoft 365 capabilities: built in, or a custom MCP server?

Read this before proposing any tool. Most steps in knowledge work are already covered by
Copilot Cowork and Work IQ. A custom MCP server is the exception, not the default.

## Cowork built-in tools (use these exact names in skills)

| Need | Cowork tools and built-in skills |
|---|---|
| Find content anywhere in Microsoft 365 | `SearchM365` (enterprise search across files, mail, chats, meetings) |
| Find, browse and read files in OneDrive or SharePoint | `SearchDrive`, `GetDriveChildren`, `GetDriveItem`, `ReadFileContent` |
| Save a file to OneDrive or SharePoint | `UploadFileContent`; outputs are also delivered as Cowork output files |
| Read email | `ListMessages`, `GetMessage` |
| Draft and send email | `CreateDraftMessage`, `SendDraftMessage`, `SendEmailWithAttachments`, `ReplyToMessage`, `ReplyAllToMessage`, `ForwardMessage` |
| Teams | `ListChatMessages`, `ListChannelMessages`, `PostMessage`, `PostChannelMessage` |
| People and org | `SearchPeople`, `GetUserDetails` |
| SharePoint lists | `ListListItems`, `CreateListItems` |
| Create or edit Word, Excel, PowerPoint, PDF | Built-in Word, Excel, PowerPoint and PDF skills (edit in place, start from a template file) |
| Calendar, scheduling, meetings | Built-in Scheduling, Calendar Management, Meetings and Daily Briefing skills |
| Research | Built-in Enterprise Search and Deep Research skills (public web research where the tenant allows it) |
| Stakeholder messages | Built-in Communications skill (drafting is separate from sending) |
| Interactive answers and apps | Built-in Adaptive Cards skill; Cowork's app builder makes lightweight apps, published to Copilot Managed Runtime for many people (see below) |
| Show a card in the chat | `render_ui` with a raw Adaptive Card 1.6 (the welcome card at the start of a run, the result card at the end) |
| Ask the person to choose | `AskUserQuestion`: one question with a header and two to four options, each a label and a description |
| Hand files to the person | `CopyArtifact` copies a file from `working/` to the person's output folder (create-only) |
| Show progress | Cowork's tasks: create named tasks and move each to in progress and completed |
| Deterministic work | Bundled `scripts/` (Python 3 with openpyxl, python-docx, python-pptx and xlsxwriter, or Node `.mjs`) run in an isolated sandbox: calculations, reconciliations, validation, building Office files and HTML |
| Recurring or triggered work | Scheduled prompts (up to 25) and tasks triggered by an email or Teams message; an Autopilot for work that runs on its own (see below) |
| Third-party SaaS | Ready-made partner plugins (see below) where the tenant enables them |
| Dynamics 365, Fabric and Power BI | Ready-made Microsoft plugins (see below); Work IQ Business Applications (preview) for Dataverse |

Sensitive actions (send, post, delete, share) ask the user to confirm in Cowork. A business approval is still a
separate step the skill must ask for explicitly.

## Where the work runs: Cowork, an Autopilot, an app or an Office app

The rules for qualifying the work first are in `outcome-measures.md` §1. An ordinary Chat prompt, a question for
the owner, a human decision or a governed channel service in Copilot Studio may be a better answer than a skill.

- **Cowork skill.** A person delegates a recurring job. Cowork compares evidence or follows several steps, applies
  the rules and flags exceptions for that person to check and decide. It acts as the signed-in person and asks
  before it sends or changes anything.
- **Autopilot.** An always-on agent that does recurring or ongoing work on its own: on a schedule, or when an email, a
  Teams message, a file or a record arrives. It has its own Microsoft Entra agent identity, granted only what the work
  needs; some operations run on its owner's delegated access. It uses the same plugin skills, written so that a run
  asks no questions, stops for approval before anything is sent or changed, and ends with a short summary.
- **App on Copilot Managed Runtime (CMR).** A web app many people use: a TypeScript single-page app built with Cowork's
  app builder or Copilot Code. Microsoft hosts and governs it. People sign in with Microsoft Entra ID, it reaches data
  only through the connectors the tenant's policies allow, and people open it from managedapps.cloud.microsoft. Its
  source is kept in Git, and each version is published on purpose. Its runtime calls and Work IQ calls are billed in
  Copilot Credits (the app cost in `outcome-measures.md`).
- **Office app skill.** A reusable procedure for Copilot in Word, Excel or PowerPoint. It works on the document
  that is open and has no connectors. A one-off edit does not need a skill.

## Ready-made Cowork plugins (turn on, nothing to build)

Plugins come from the Microsoft 365 App Store; an admin makes them available and the user adds them. Show one in
the to-be diagram as kind `connector` with `tool` = the plugin name, and name it in the skill's Sources.

| Microsoft plugin | Gives Cowork |
|---|---|
| Fabric IQ | Query Fabric and Power BI datasets and semantic models, generate reports, business intelligence insights |
| Dynamics 365 Sales | Leads, opportunities, accounts and pipeline (on by default; needs a Power Platform environment) |
| Dynamics 365 Customer Service | Cases, knowledge articles and support workflows (on by default; needs an environment) |
| Dynamics 365 ERP | Finance, supply chain and operations data and workflows (Finance, Supply Chain Management) |

Partner plugins (sign in to the service on first use) include HubSpot, Asana, Box, monday.com, Notion, Trello,
Linear, Gmail, Google Calendar, Azure DevOps, Zapier, Make, Xero, Zoho Books, Gusto, iManage, Relativity, Everlaw,
Templafy, Miro, Canva, PandaDoc, FactSet, Moody's, Morningstar, LSEG, S&P Global, enosix (SAP ERP orders, invoices,
deliveries and quotes), Klardaten (DATEV) and CData Connect AI (read and write across 350+ enterprise sources). The
catalogue grows; check "Add plugins" in Cowork for the tenant's list.

## Work IQ (Copilot Studio, Agent 365, coding agents)

Work IQ is the Microsoft 365 data and action layer behind Cowork. Its remote MCP server
(`https://workiq.svc.cloud.microsoft/mcp`) exposes a small generic toolset over Microsoft Graph-style paths:
`ask` (agentic question over M365), `fetch`, `fetch_blob` (files up to 4 MB), `create_entity`, `update_entity`,
`delete_entity`, `do_action` (send mail, reply, forward, accept or decline, copy, move, react, set presence,
find meeting times, get schedule), `call_function` (delta "what changed since", search), `get_schema`,
`search_paths`, `list_agents`, and `retrieve` (grounding evidence, preview).

Paths cover mail (`/me/messages`, `/me/sendMail`), calendar (`/me/events`, `/me/calendarView`), Teams chats and
channels, presence, OneDrive and SharePoint (`/me/drive`, `/drives/{id}/items/{id}`, `/sites/{id}`, lists),
Planner, people and org (`/users/{id}`, `/me/manager`, `directReports`), Microsoft Search (`/search/query`) and,
in preview, Dynamics 365 and Dataverse (`/businessapps/...`). Writes are off until a tenant admin enables them.
In Copilot Studio use the **Work IQ** tool; the older per-workload servers (`mcp_MailTools`, `mcp_CalendarTools`,
`mcp_TeamsServer`, `mcp_OneDriveRemoteServer`, `mcp_SharePointRemoteServer`, `mcp_WordServer`, `mcp_MeServer`)
exist only for backward compatibility.

## Decision rules

1. **Never propose an MCP tool** for email, calendar or scheduling, meetings and transcripts, Teams, files in
   OneDrive or SharePoint (search, read, write), SharePoint lists, people and org lookups, Planner, Office or PDF
   document creation, research, scheduled or triggered runs, or calculations over files the user supplies
   (bundle a script instead). Retrieving "the rules", "the template", "last quarter's paper" or "the policy" is a
   file search, not a system call.
2. **Prefer a ready-made plugin**: Fabric IQ for Power BI and Fabric data, the Dynamics 365 plugins for Sales,
   Customer Service and ERP, Work IQ Business Applications for other Dataverse apps, and a partner plugin where one
   covers the product. Turning a plugin on is not a build. For a demo without the organisation's environment a demo MCP
   server with sample data may stand in for the plugin; say that it is a stand-in.
3. **A custom MCP server is justified** only for live reads or writes against a system of record that Cowork cannot
   reach through Microsoft 365 or a plugin: for example Salesforce, ServiceNow, Workday, Jira, Coupa, a policy
   administration system, a core banking or claims platform, a custom line-of-business database, a pricing or rules
   engine, or an internal API that performs an authoritative calculation.
4. **The no-build alternative for a proof of concept** is a static export of that system (Excel or CSV) placed in
   SharePoint or OneDrive and read with `SearchM365` + `ReadFileContent`, recording its extraction date and
   labelling simulated data. Offer it beside every MCP proposal.
5. Steps that are judgement (decide, approve, sign off, choose) belong to a named person, not a tool.

## Designing a justified MCP tool

- Streamable HTTP, JSON-RPC 2.0, `tools/list` and `tools/call`, each call under 30 seconds.
- One tool per action for small APIs; a `search_*` plus `get_*` pair for large ones. Descriptive snake_case names
  (`search_accounts`, `get_case`, `create_follow_up_task`), a description on every parameter, structured JSON results.
- Mark read-only tools `readOnlyHint`; writes are separate tools, never automatic, and the skill asks a named
  person before calling them. Unannotated tools are treated as destructive.
- In a Cowork plugin the server is an `agentConnectors` entry (`remoteMcpServer.mcpServerUrl`, authorization
  `None` for a demo server, `OAuthPluginVault` in production).
