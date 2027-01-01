# Security and privacy

What the Studio keeps, where data goes, who can see it, what protects it, and what doesn't. For how it's built, see [architecture](architecture.md). To report a problem, see [SECURITY.md](../SECURITY.md).

**In short**

- It runs in your Azure subscription, with your organisation's sign-in. Nobody outside your tenant gets in unless you allow it.
- What people upload is sent to GitHub Copilot, on their own account, when they ask for something that needs a model.
- Each person has a workspace of their own. The Studio's administrators can open all of them.
- It's an open-source sample. It has had no penetration test, and it comes without support. Read [known limits](#known-limits) before you put anything confidential in it.

## What it keeps

Everything is in one storage account in your subscription, under a folder for each person whose name is a hash, not a name or an email address.

| What | How long | Who can see it |
| --- | --- | --- |
| Evidence that people upload, and the text and pictures read from it | Until they delete it | The person, administrators |
| Recordings | Only while they are turned into text | Nobody: only the text is kept |
| What the Studio makes: analysis, case, skills, demos, decks, movies | Until they delete it | The person, administrators. Someone with a download link, for 15 minutes |
| Demo systems, with made-up data | 30 days unless extended | Anyone who has the address |
| The connection to GitHub: account name, and an encrypted token | Until they disconnect | Only the app can read the token |
| Who has used the Studio (name, email, when last seen), and what they did | Until you delete it | Administrators |
| The app's log | 30 days | Whoever can read your Log Analytics workspace |

Deleted files can be recovered for 7 days. Nothing is deleted by age.

## Where data goes

| To | What | When |
| --- | --- | --- |
| **GitHub Copilot** | The evidence, notes and names in the workshop, with the instructions for the task | Whenever someone asks for something a model makes. It runs on that person's own GitHub account, under the terms of their Copilot plan |
| **Web search and public web pages** | Names of the organisation, the process and the industry. Later searches can also carry figures from the case | Only with **Include web research** or **Find the cash** |
| **Microsoft Learn** | Search words about Microsoft products | With web research |
| **Azure AI Speech**, in your subscription | The narration of a movie, or the sound of a recording | When a movie is made or a recording is added |
| **GitHub**, `scadam/cowork-scenario-library` | Nothing. The Studio reads the public scenario library | When someone opens it |
| **An MCP server that someone connects** | Requests to list its tools and to read. Never a change | When someone connects it, or tries a tool |
| **Copilot Cowork** | What the person asks for | When someone uses the connector |

There is no telemetry to the author of this sample, to Microsoft or to anyone else. Next.js's own telemetry is switched off.

**Before people upload,** decide what they may. A GitHub Copilot plan of your organisation has other terms than one that a person bought. The Studio can't tell them apart, but you can suggest the right account: see [settings](configuration.md#github-copilot).

## Who gets in

- **Sign-in** is with Microsoft Entra ID, in front of the app. The app then checks every request itself: the tenant, whether the account is a guest, and the email domain if you set one. With no tenant set, nobody gets in.
- **Administrators** see how the Studio is used and can open everyone's work. When they do so through Cowork, or change something in the browser, it's recorded. Only reading in the browser is not.
- **Copilot Cowork** signs in as the person, with a token for this app only. The app checks its signature, its audience and the client that asked, and then applies the same rules as in the browser.
- **Four things need no sign-in:** the health check, the page that says you have no access, demo systems (a secret address of 256 bits), and links to files (signed, for 15 minutes to 12 hours).

## What protects it

| Part | How it is protected |
| --- | --- |
| **Storage** | No keys and no public access. Only the app's managed identity can use it, through a private endpoint |
| **Secrets** | The GitHub client secret and three keys that setup makes are secrets of the Container App. People's GitHub tokens are encrypted with AES-256-GCM. Disconnecting deletes the token and has GitHub revoke it |
| **Models** | A run gets only the tools it needs, and they write only to its own workshop. There is no shell, no disk and no network except the research tools. Text in the evidence that tries to give instructions can't do more than that |
| **Code that models write** | Never run on the server, with one exception: the views of demo systems are tried in a browser without any network. In people's browsers they run in a sandbox |
| **Uploads** | Limits on size, on the number of parts, and on what an archive really unpacks to |
| **Addresses** | The Studio calls only public `https` addresses, checked at the moment it connects |
| **Pages** | A content security policy, no framing by other sites, and no requests from other sites |
| **People stay in charge** | They confirm the goal and today's process, review the skills, and approve anything that would go into another system. The Studio never writes to other people for you |

## Known limits

Decide whether these are acceptable for what you want to do.

1. **No penetration test, privacy review or impact assessment** has been done. If your organisation needs one, do it before real use.
2. **One copy.** There is one instance of the app in one region, and storage keeps its copies in one datacentre. There is no backup. If you need more, change `Standard_LRS` in [infra/main.bicep](../infra/main.bicep), and add a backup.
3. **The address is public.** There is no web application firewall in front of it. Sign-in protects the data, not the address.
4. **The log can contain what people work on:** names, figures or short quotes from the evidence. Limit who can read it.
5. **Text in the evidence can influence a model.** With web research on, a cleverly written document could make it put details into a search. Don't use web research with material that you didn't check.
6. **Nothing is deleted by age,** and there is no tool that finds everything about one person. Usage records have to be deleted in storage.
7. **Anyone can upload any file** in the browser. The Studio doesn't read sensitivity labels there. It can't open encrypted files. The skills it makes write new Office files without a label.
8. **Deleting a workshop doesn't stop a run** that is going. A demo system it was making can still appear, with made-up data, and answers for 30 days.
9. **The browser that draws movies** runs without its own sandbox, in the app's container. It opens only pages the Studio wrote.
10. **No alerts.** Set up your own in Azure Monitor if people depend on the Studio.

## Responsible use

The Studio's figures and findings are made by AI models from what they were given. They can be wrong. Each says where it comes from so that a person can check it. Check it before you show it, and don't use it to judge people or their performance.

## Keep it up to date

`git pull` and `./scripts/deploy.ps1` bring in fixes, including those of the packages it uses. Watch this repository's releases, or fork it and turn on Dependabot.
