# Use it from Copilot Cowork

Your Studio works inside Copilot Cowork, from start to finish. People attach what they have and say *"Turn this transcript into a plugin"*. Cowork uses the Studio as them: the same work, the same rights, their own GitHub Copilot. The new plugin lands in their output folder.

It takes two parts, and both come with this repository:

- **The connector** is an MCP server that your Studio runs at `/api/mcp`. It has 56 tools.
- **The plugin** teaches Cowork how to use them. Your Studio makes it for its own address, so a plugin from one Studio doesn't work with another.

What people can say: see the [user guide](guide.md#do-it-from-copilot-cowork).

## What you need

- A Studio that is [set up](../SETUP.md).
- A Microsoft 365 tenant where people have a **Microsoft 365 Copilot** license and can use Cowork. It has to be the tenant that they sign in to the Studio with.
- Someone who can open the [Teams Developer Portal](https://dev.teams.microsoft.com) there. No administrator role is needed for that. To give the plugin to everyone, you need an administrator.

## Connect it

**1. Run the script** on the machine where you ran setup:

```powershell
./scripts/connect-cowork.ps1
```

It creates a client secret and shows everything you need for the next step.

**2. Register the sign-in.** Open [Tools](https://dev.teams.microsoft.com/tools) in the Teams Developer Portal, choose **OAuth client registration**, then **New OAuth client registration**. Fill in what the script shows:

| Field | Value |
| --- | --- |
| Registration name | Reimagination Studio |
| Base URL | `https://<your Studio>/api/mcp`, exactly |
| Restrict usage by org | My organization only |
| Restrict usage by app | **Any Teams app**. With an app chosen here, every call fails with 404 |
| Client ID, client secret | From the script |
| Authorization endpoint | `https://login.microsoftonline.com/<tenant>/oauth2/v2.0/authorize` |
| Token endpoint, refresh endpoint | `https://login.microsoftonline.com/<tenant>/oauth2/v2.0/token` |
| Scope | `api://<client ID>/Studio.ReadWrite offline_access` |
| Enable PKCE | On |

**3. Copy the OAuth client registration ID** and paste it into the script. It gives the ID to your Studio, which starts again. The ID isn't a secret.

**4. Try it yourself.** Sign in to the Studio and choose **Download plugin** on the home page. In Cowork, open **Plugins**, choose **Add**, **Upload**, select the ZIP file, and share it with **Only you**. Then start a new conversation and say *"Reimagination Studio"*. Cowork asks you to sign in once.

**5. Give it to everyone.** An administrator uploads the same ZIP file in the Microsoft 365 admin center: see [Manage plugins for Copilot Cowork](https://learn.microsoft.com/copilot/cowork/cowork-manage-plugins).

## Keep it working

- **The client secret expires,** after a year unless you chose otherwise with `-SecretMonths`. Run the script again before that, put the new secret into the same registration, and give the script the same ID.
- **A new version of the Studio can bring a new version of the plugin.** People download it again and remove the old one. The tools themselves come from the Studio each time, so most changes need nothing.
- **A new address** needs a new registration, because its Base URL has to match.

## Check it

Without a token, the connector says how to sign in:

```powershell
curl.exe -i -X POST https://<your Studio>/api/mcp
curl.exe https://<your Studio>/.well-known/oauth-protected-resource/api/mcp
```

The first answers `401` with a `WWW-Authenticate` header, the second `200`. Administrators can try every tool and app on the Studio's own page: the chart icon at the top, then **MCP endpoint**.

| What you see | What to do |
| --- | --- |
| `503 not_configured` | The Studio doesn't know its client ID. Run `./scripts/setup.ps1` again |
| "Need admin approval" when signing in | An administrator agrees to the app once. Setup shows the address |
| Signing in works, and every call says 404 | The registration is restricted to one app. Set it to **Any Teams app** |
| `403` with no text | The token was made for another client. The registration must use the Studio's own client ID |
| `403` that names a claim | The app registration doesn't put it in the access token. Run `./scripts/setup.ps1` again: it adds `email`, `xms_edov` and `acct` |
| It worked, and now asks to sign in again and again | The client secret has expired |
| Cowork can't find the skills | The plugin is switched off, or an older copy with the same skills is on |

## What Cowork can do through it

The tools work in the workspace of the person who asks. Nothing takes another person's ID, except from administrators.

| To | Tools |
| --- | --- |
| Start | `show_studio_start`, `set_up_studio`, `get_studio_status`, `get_journey` |
| Set up work | `find_customer_processes`, `create_customer_process`, `create_workshop`, `move_workshop`, `set_goal`, `set_engagement` |
| Map today, and design the new way | `add_evidence`, `analyse_workshop`, `get_workshop`, `get_question_bank`, `next_questions` |
| Work out the value | `review_case`, `adjust_case`, `plan_pilot`, `record_outcome`, `record_review` |
| Build the skills and the tools | `forge_skills`, `build_mcp_servers`, `import_skills` |
| Take away | `export_cowork_plugin`, `export_app_package`, `list_artifacts`, `get_artifact` |
| Find work worth changing | `browse_cowork_scenarios`, `find_scenarios`, `personalise_scenario` |
| Show it to others | `create_presentation`, `produce_demo`, `get_demo_design`, `prepare_cowork_demo`, `build_customer_demo` |
| Propose to a CRM | `get_pipeline_proposal`, `approve_pipeline_proposal`, `record_pipeline_result`. The person's own CRM connector writes it, after they approve |
| See how it's used | `get_usage_report`, `get_patterns`, `inspect_workshops`. Administrators only |

Some names say `customer`. That is the organisation the work belongs to. The names stay as they were, so that plugins people have already installed keep working.

Long work runs as a job: the tool answers at once, and Cowork asks how far it is.

**Cowork doesn't stop to ask before each step.** The tools say that they only read, because what they change is the person's own work in the Studio, and one process from start to finish takes dozens of steps. If you want Cowork to ask, set `confirm_changes: true` in [config/mcp.yaml](../config/mcp.yaml) and run `./scripts/deploy.ps1`.

**Who gets in** is decided as in the browser: see [who gets in](security.md#who-gets-in). The other limits (how many calls, how large a file, how long links work) are in [config/mcp.yaml](../config/mcp.yaml).

## Use it from another client

Any MCP client that can sign in with OAuth can use the connector, if it uses the Studio's client ID and one of its redirect addresses. Add the client's address to the app registration, under **Authentication**.

## Change it

The tools, their descriptions and their schemas are in [reference/mcp-endpoint](reference/mcp-endpoint/README.md), and what they do is in [apps/studio/src/lib/studio-mcp](../apps/studio/src/lib/studio-mcp). The plugin's skills are in [plugins](../plugins/README.md).
