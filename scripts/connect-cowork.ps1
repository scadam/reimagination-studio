#Requires -Version 7.2

<#
.SYNOPSIS
  Connects your Studio to Copilot Cowork, so that people can use it from there.

.DESCRIPTION
  Cowork signs in to the Studio through an OAuth client registration in the Teams Developer Portal, which only a person can make. This script
  creates the client secret it needs, shows what to fill in, takes the registration's ID and gives it to the Studio. The Studio then
  offers its plugin for Cowork, made for your address, to download.

  Run it again when the secret expires: put the new one in the same registration, and give its ID again.
  See docs/connector.md.

.PARAMETER RegistrationId
  The registration's ID, when you have it already. Nothing else is created or shown.
.PARAMETER SecretMonths
  How long the client secret lasts. Some organisations allow less than the 12 months given by default.
#>
[CmdletBinding(PositionalBinding = $false)]
param([string]$RegistrationId, [ValidateRange(1, 24)][int]$SecretMonths = 12)
. "$PSScriptRoot/common.ps1"

$d = Read-Deployment
if (-not $d.app -or -not $d.clientId) { throw 'Install the Studio first: pwsh scripts/setup.ps1. (On another machine, run it again there with the same resource group and name.)' }
Assert-SignedIn $d.subscription | Out-Null

if (-not $RegistrationId) {
  $until = [datetime]::UtcNow.AddMonths($SecretMonths).ToString('yyyy-MM-dd')
  $secret = Invoke-Az ad app credential reset --id $d.clientId --append --display-name 'Teams Developer Portal' --end-date $until --query password -o tsv
  $login = "https://login.microsoftonline.com/$($d.tenant)/oauth2/v2.0"
  Write-Host @"

Open https://dev.teams.microsoft.com/tools, signed in to the Microsoft 365 tenant whose people will use Cowork. Choose OAuth client registration,
then New OAuth client registration, and fill in:

  Registration name       Reimagination Studio
  Base URL                $($d.url)/api/mcp
  Restrict usage by org   My organization only
  Restrict usage by app   Any Teams app
  Client ID               $($d.clientId)
  Client secret           $secret
  Authorization endpoint  $login/authorize
  Token endpoint          $login/token
  Refresh endpoint        $login/token
  Scope                   api://$($d.clientId)/Studio.ReadWrite offline_access
  Enable PKCE             On

The secret is shown only now, and expires on $until. Save, then copy the OAuth client registration ID.

"@
  $RegistrationId = (Read-Host 'OAuth client registration ID').Trim()
}
if ($RegistrationId -notmatch '^[A-Za-z0-9+/=_#-]{8,}$') { throw 'That does not look like a registration ID. Run this again with -RegistrationId <the ID>.' }

Write-Host 'Giving it to the Studio (about 2 minutes)...'
Invoke-Az containerapp update -g $d.resourceGroup -n $d.app --set-env-vars "STUDIO_PLUGIN_REFERENCE_ID=$RegistrationId" | Out-Null
$image = Invoke-Az containerapp show -g $d.resourceGroup -n $d.app --query 'properties.template.containers[0].image' -o tsv
Wait-Healthy -Group $d.resourceGroup -App $d.app -Image $image -Url $d.url

Write-Host @"

The Studio now offers its plugin for Cowork, made for $($d.url): sign in, and download it from the home page.

  To try it yourself   In Cowork, choose Plugins, Add, Upload, and share it with Only you.
  To give it to all    An administrator uploads it in the Microsoft 365 admin center: https://learn.microsoft.com/copilot/cowork/cowork-manage-plugins
"@ -ForegroundColor Green
