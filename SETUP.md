# Set it up, step by step

This takes you from the code to your own Reimagination Studio, running in your Azure subscription, with your organisation's sign-in.

**It takes about half an hour.** You are busy for 10 minutes of it. The rest is waiting for Azure.

1. [Check what you need](#1-check-what-you-need)
2. [Get the code](#2-get-the-code)
3. [Run setup](#3-run-setup)
4. [Connect GitHub Copilot](#4-connect-github-copilot)
5. [Sign in and look around](#5-sign-in-and-look-around)
6. [Use it from Copilot Cowork](#6-use-it-from-copilot-cowork)

After that: [who may sign in](#who-may-sign-in), [update it](#update-it), [change a setting](#change-a-setting), [what it costs](#what-it-costs), [remove it](#remove-it), and [if something doesn't work](#if-something-doesnt-work).

## 1. Check what you need

- [ ] **An Azure subscription** where you are an **Owner**. Contributor together with Role Based Access Control Administrator also works.
- [ ] **Permission to register an application** in Microsoft Entra ID. Most people have it. If yours is taken away, someone with the Application Developer role can do that part: see [the app registration by hand](#the-app-registration-by-hand).
- [ ] **A GitHub account** to create an OAuth app with. It's free.
- [ ] **A GitHub Copilot plan** for each person who will run models: any plan that offers the Copilot models. Without one, people can look but not make anything.
- [ ] **PowerShell 7 and the Azure CLI.** [Azure Cloud Shell](https://shell.azure.com) has both: choose **PowerShell** there. On your own machine: [PowerShell 7](https://learn.microsoft.com/powershell/scripting/install/installing-powershell), [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli).

To use it from Copilot Cowork as well, people need a Microsoft 365 Copilot license.

**Which region?** Any region with Azure Container Apps and Azure AI Speech works. To turn recordings into text, choose one with [fast transcription](https://learn.microsoft.com/azure/ai-services/speech-service/regions?tabs=stt): `eastus`, `eastus2`, `westus2`, `westus3`, `northeurope`, `westeurope`, `uksouth`, `swedencentral`, `francecentral`, `germanywestcentral`, `australiaeast`, `japaneast`, `southeastasia` and others have it. `centralus`, `canadaeast`, `uaenorth` and `switzerlandnorth` don't.

## 2. Get the code

```powershell
git clone https://github.com/scadam/reimagination-studio.git
cd reimagination-studio
```

Without git, [download it](https://github.com/scadam/reimagination-studio/archive/refs/heads/main.zip) and unpack the ZIP file.

## 3. Run setup

In PowerShell 7, in that folder:

```powershell
az login          # not needed in Cloud Shell
./scripts/setup.ps1
```

If Windows says that running scripts is disabled, or that the file isn't signed, run `Get-ChildItem scripts | Unblock-File` first.

It asks for a resource group, a region and who the administrators are. Then it says what it will create and what that costs, and waits for your yes.

What it does:

| | What | Time |
| --- | --- | --- |
| 1 | Creates the Azure resources: the app's environment, storage in a private network, a container registry, Speech and logs | 4 min |
| 2 | Registers an application in Microsoft Entra ID for people to sign in with, and agrees to its sign-in permissions for your organisation if your role allows it | 1 min |
| 3 | Asks for the GitHub OAuth app: see the next step | you |
| 4 | Builds the app from the code in this folder, in your registry | 10 min |
| 5 | Starts it and waits until it answers | 4 min |

If it stops, run it again: it carries on. It remembers where it installed in `local/deployment.json`, which holds no secrets and which git ignores.

You can also give everything at once, for example in a pipeline:

```powershell
./scripts/setup.ps1 -ResourceGroup rg-studio -Location westeurope `
  -Admins ana@contoso.com, ben@contoso.com -AllowedEmailDomains contoso.com -Yes
```

`Get-Help scripts/setup.ps1 -Detailed` lists every option. `-Size small` halves the app's price; making a movie then takes longer.

## 4. Connect GitHub Copilot

The Studio has no models of its own. Each person connects their own GitHub Copilot, and for that the Studio needs a GitHub OAuth app. Setup shows you the address to use and waits while you create it:

1. Open [New OAuth app](https://github.com/settings/applications/new) on GitHub. To have your organisation own it: the organisation's **Settings**, **Developer settings**, **OAuth Apps**.
2. Fill in:

   | Field | Value |
   | --- | --- |
   | Application name | Reimagination Studio |
   | Homepage URL | your Studio's address, which setup shows |
   | Authorization callback URL | the same address, followed by `/api/auth/github/callback` |

3. Choose **Register application**, then **Generate a new client secret**.
4. Give setup the client ID and the secret.

The OAuth app asks people only for `read:user`: their name, and no access to repositories.

You can press Enter to skip this and run setup again later. Until then, people can look at the sample but nobody can run a model.

## 5. Sign in and look around

Setup ends with your Studio's address. Open it and sign in with your work account.

1. Open **Settings** (top right), and choose **Connect** next to GitHub Copilot.
2. Open **Adventure Works**, the sample. Three pieces of work are finished, from the goal to the plugin.
3. Follow the [user guide](docs/guide.md) to start one of your own.

## 6. Use it from Copilot Cowork

With the Studio's plugin, people do all of this without leaving Cowork: they attach their files and say *"Turn this transcript into a plugin"*. Run:

```powershell
./scripts/connect-cowork.ps1
```

It shows what to fill in on one page of the Teams Developer Portal, takes the ID that page gives you, and tells the Studio. From then on the Studio's home page offers the plugin, made for your address. [Use it from Copilot Cowork](docs/connector.md) has the details.

---

## Who may sign in

Everyone in your tenant, except guests. The people named as administrators can also see how the Studio is used, and open everyone's work.

| To | Do this |
| --- | --- |
| Admit only some email domains | `./scripts/setup.ps1 -AllowedEmailDomains contoso.com, fabrikam.com`. With `'*'`, everyone again |
| Admit only some people or groups | In the [Entra admin center](https://entra.microsoft.com), open **Enterprise applications**, **Reimagination Studio**, **Properties**, and set **Assignment required** to **Yes**. Then add them under **Users and groups** |
| Change the administrators | `./scripts/setup.ps1 -Admins ana@contoso.com, ben@contoso.com` |
| Admit guests, or several tenants | See [settings](docs/configuration.md#who-may-sign-in) |

## Update it

```powershell
git pull
./scripts/deploy.ps1
```

It builds the new version, waits until nobody has a run in progress, and starts it. The address, sign-in, data and settings stay. If something is wrong, it shows the command that puts the version before back.

## Change a setting

```powershell
./scripts/setup.ps1 -Settings @{ STUDIO_VOICE = 'off'; STUDIO_FEEDBACK_URL = 'https://contoso.com/feedback' }
```

Everything you don't name stays as it is, including settings you made in the Azure portal. [All settings](docs/configuration.md).

**A domain of your own:** [bind it to the Container App](https://learn.microsoft.com/azure/container-apps/custom-domains-managed-certificates), then run `./scripts/setup.ps1 -PublicUrl https://studio.contoso.com`. Change the address in the GitHub OAuth app and in the Teams Developer Portal too.

## What it costs

These are list prices in US dollars for a month, without discounts, from December 2026.

| | East US | UK South |
| --- | --- | --- |
| The app, always on: 4 vCPUs and 8 GiB. The first figure is for a month when nobody uses it, the second for one when it's busy day and night | $95 to $315 | $126 to $441 |
| The same with `-Size small` | $47 to $158 | $63 to $221 |
| Network, registry, storage and logs, about | $40 | $40 |

A Studio that a few people use is near the lower figure. Speech is charged by use: a movie's narration costs a few cents, and an hour of recording under a dollar. GitHub Copilot is charged to each person's own plan.

## Remove it

```powershell
az group delete --name rg-reimagination-studio
```

This deletes the app and **everything people made in it**. It can take half an hour. Three things are left:

- The Entra app registration: `az ad app delete --id <clientId>`, with the ID from `local/deployment.json`.
- The GitHub OAuth app, on GitHub, and the registration in the Teams Developer Portal if you made one.
- The Speech resource, which Azure keeps for 48 hours. You only need to remove it to install again with the same names: `az cognitiveservices account list-deleted` shows it, and `az cognitiveservices account purge` removes it.

## If something doesn't work

| What you see | What to do |
| --- | --- |
| Setup says you may not assign roles | You need Owner on the subscription or the resource group, or Contributor with Role Based Access Control Administrator |
| Setup says the subscription may not build images | Free and trial subscriptions often may not. Install [Docker](https://docs.docker.com/get-docker/), start it, and run setup with `-UseDocker` |
| The build says `toomanyrequests` | Docker Hub limits how often anyone may ask. Wait an hour and run setup again |
| "Need admin approval" when people sign in | Your organisation wants an administrator to agree to the app. Setup shows the address they open once |
| "You do not have access to this Studio" | The account is a guest, or its email domain is not one you allowed. See [who may sign in](#who-may-sign-in) |
| An administrator has no chart icon at the top | Their email isn't in a domain that your tenant has verified. Run setup again with their sign-in name: `-Admins ana@contoso.com`. Name every administrator, because the list is replaced |
| "GitHub is not configured on this deployment" | Run setup again and give it the GitHub OAuth app |
| GitHub says the `redirect_uri` is wrong | The callback URL in the OAuth app must be exactly your Studio's address followed by `/api/auth/github/callback` |
| "GitHub Copilot is not available to the connected GitHub account" | That account has no Copilot plan, or its organisation has switched the models off |
| Runs stop after an update | `deploy.ps1` waits for them for 30 minutes and gives them 10 more. Longer ones have to be started again |
| Anything else | Read the app's log: `az containerapp logs show -g <resource group> -n <app> --tail 100` |

## The app registration by hand

If someone else must create it, ask them for a new registration for your organisation only, with you as an **owner**. Then run setup with `-ClientId <its ID>`. As an owner you may change it, so setup fills in the rest.

If you can't become its owner, they need to do this by hand. Setup shows the Studio's address after its first step.

1. **New registration**, single tenant, any name.
2. **Authentication**: a **Web** platform with two redirect addresses, `<your Studio's address>/.auth/login/aad/callback` and `https://teams.microsoft.com/api/platform/v1.0/oAuthRedirect`. Tick **ID tokens**.
3. **Expose an API**: the application ID URI `api://<client ID>`, and a scope `Studio.ReadWrite` that admins and users can consent to.
4. **Token configuration**: the optional claims `email` and `acct`, for both the ID token and the access token. Add `xms_edov` to both in the manifest.
5. **Manifest**: `requestedAccessTokenVersion` is `2`.
6. **API permissions**: Microsoft Graph, delegated: `openid`, `profile`, `email` and `offline_access`. The Studio calls nothing in Microsoft Graph.
