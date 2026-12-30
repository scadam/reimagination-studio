#Requires -Version 7.2

<#
.SYNOPSIS
  Installs Reimagination Studio in your own Azure subscription, or changes an installation.

.DESCRIPTION
  Creates the Azure resources in infra/main.bicep, an Entra app registration for people to sign in with, and the app's image, built from this
  folder in your own registry. It asks for what it needs, says what it will create and what that costs, and waits for your yes. It takes
  about 20 minutes, most of it waiting.

  Run it again to finish an installation that stopped, or to change a setting. Whatever you don't name stays as it is: the data, the keys,
  the GitHub app and any setting you have added to the app yourself. To install a newer version, use scripts/deploy.ps1.

  You need:
    - the Azure CLI, signed in (az login), and PowerShell 7. Azure Cloud Shell has both.
    - Owner on the subscription or the resource group (or Contributor with Role Based Access Control Administrator)
    - permission to register an application in Microsoft Entra ID
  See SETUP.md.

.PARAMETER ResourceGroup
  The resource group to install in. It is created if it does not exist.
.PARAMETER Location
  The Azure region, such as eastus, westeurope or uksouth. Turning recordings into text needs a region with fast transcription (SETUP.md).
.PARAMETER Subscription
  The subscription, by name or ID. The Azure CLI's current one by default.
.PARAMETER Name
  A short name (3 to 11 lower-case letters, digits and hyphens) that becomes part of every resource's name.
.PARAMETER Admins
  The Studio's administrators, by sign-in name or email. An email counts only if your tenant has verified its domain. You by default.
.PARAMETER AllowedEmailDomains
  Admit only people with these email domains. By default everyone in your tenant can sign in, except guests. Use '*' to go back to that.
.PARAMETER AllowedTenantIds
  Every tenant whose people may sign in, by ID, yours included. Only your own by default. An administrator of each other tenant has to agree
  to the app once: https://login.microsoftonline.com/<tenant ID>/adminconsent?client_id=<client ID>
.PARAMETER Organisation
  Your organisation's name, shown in the plugin for Copilot Cowork.
.PARAMETER Size
  standard: 4 vCPUs and 8 GiB. small: 2 vCPUs and 4 GiB, half the price; demo packs then take longer to make.
.PARAMETER ClientId
  Use this Entra app registration rather than creating one.
.PARAMETER GitHubClientId
  The client ID of your GitHub OAuth app. You are asked for its secret, or give it as -GitHubClientSecret.
.PARAMETER PublicUrl
  The address people use, when you have bound a domain of your own to the app: https://studio.contoso.com
.PARAMETER Settings
  Other settings by name (docs/configuration.md): @{ STUDIO_MAX_JOBS = '4' }, or as text from another shell: 'STUDIO_MAX_JOBS=4; STUDIO_VOICE=off'.
  An empty value removes a setting.
.PARAMETER Rebuild
  Build the image again. Otherwise an installation that has one keeps it.
.PARAMETER UseDocker
  Build the image with Docker on this machine, for subscriptions that may not build in a registry.
.PARAMETER Yes
  Ask nothing: take the values given, and the defaults for the rest.

.EXAMPLE
  ./scripts/setup.ps1
.EXAMPLE
  ./scripts/setup.ps1 -ResourceGroup rg-studio -Location westeurope -AllowedEmailDomains contoso.com -Admins ana@contoso.com, ben@contoso.com
.EXAMPLE
  ./scripts/setup.ps1 -Settings @{ STUDIO_VOICE = 'off' } -Yes
#>
[CmdletBinding(PositionalBinding = $false)]
param(
  [string]$ResourceGroup, [string]$Location, [string]$Subscription, [string]$Name,
  [string[]]$Admins, [string[]]$AllowedEmailDomains, [string[]]$AllowedTenantIds, [string]$Organisation, [ValidateSet('', 'standard', 'small')][string]$Size,
  [string]$ClientId, [string]$GitHubClientId, [securestring]$GitHubClientSecret, [string]$PublicUrl, [object]$Settings = @{},
  [switch]$Rebuild, [switch]$UseDocker, [switch]$Yes
)
. "$PSScriptRoot/common.ps1"

function Step([string]$Text) { Write-Host "`n$Text" -ForegroundColor Cyan }
function Ask([string]$Question, [string]$Default) {
  if ($Yes) { return $Default }
  $hint = if ($Default) { " [$Default]" } else { '' }
  $answer = Read-Host "$Question$hint"
  if ($answer.Trim()) { $answer.Trim() } else { $Default }
}
function New-Key { [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)) }
# 'a@b.com,c@d.com' and 'a@b.com', 'c@d.com' are the same list.
function Split-List($Values) { @($Values | ForEach-Object { "$_" -split '[,;]' } | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }

# ---- What to install, and where ----

$saved = Read-Deployment
if (-not $Subscription) { $Subscription = $saved.subscription }
$account = Assert-SignedIn $Subscription
if (-not $ResourceGroup) { $ResourceGroup = Ask 'Resource group' $(if ($saved.resourceGroup) { $saved.resourceGroup } else { 'rg-reimagination-studio' }) }
# What was saved is about one resource group: another one is another installation.
if ($saved.resourceGroup -and $saved.resourceGroup -ne $ResourceGroup) { $saved = @{} }
if (-not $Name) { $Name = if ($saved.name) { $saved.name } else { 'studio' } }
if ($Name -cnotmatch '^[a-z][a-z0-9-]{1,9}[a-z0-9]$') { throw 'The name must be 3 to 11 lower-case letters, digits and hyphens, and start with a letter.' }

$groupExists = (Invoke-Az group exists --name $ResourceGroup) -eq 'true'
if (-not $Location) {
  $known = if ($saved.location) { $saved.location } elseif ($groupExists) { Invoke-Az group show --name $ResourceGroup --query location -o tsv } else { '' }
  $Location = Ask 'Azure region, for example eastus, westeurope or uksouth' $known
}
if (-not $Location) { throw 'Name an Azure region: -Location westeurope' }

# An installation that is already there: its settings are kept.
$app = $null
if ($groupExists) {
  $app = @(Get-AzJson containerapp list -g $ResourceGroup --query "[?tags.workload == 'reimagination-studio']") | Where-Object { $_.name -like "ca-$Name-*" } | Select-Object -First 1
}
$was = @{}
$secrets = @{}
if ($app) {
  foreach ($e in $app.properties.template.containers[0].env) { if ($e.value) { $was[$e.name] = "$($e.value)" } }
  foreach ($s in Get-AzJson containerapp secret list -g $ResourceGroup -n $app.name --show-values) { $secrets[$s.name] = $s.value }
  # A new key would disconnect everyone from GitHub, so one that cannot be read is never replaced.
  if (-not $secrets['evidence-credential-key']) { throw "The secret evidence-credential-key of $($app.name) cannot be read, so nothing was changed. Is it kept in a key vault?" }
}

$Admins = Split-List $Admins
if (-not $Admins) { $Admins = Split-List $was['STUDIO_ADMINS'] }
if (-not $Admins) {
  try { $me = Get-AzJson ad signed-in-user show } catch { throw 'Say who runs the Studio: -Admins ana@contoso.com' }
  $Admins = @(Ask 'Administrators, by email or sign-in name' ((@($me.mail, $me.userPrincipalName) | Where-Object { $_ } | Sort-Object -Unique) -join ', '))
  $Admins = Split-List $Admins
}
$domains = if ($PSBoundParameters.ContainsKey('AllowedEmailDomains')) { Split-List $AllowedEmailDomains | Where-Object { $_ -ne '*' } } else { Split-List $was['STUDIO_ALLOWED_EMAIL_DOMAINS'] }
if (-not $Organisation) { $Organisation = $was['STUDIO_ORGANISATION'] }
if (-not $ClientId) { $ClientId = if ($was['STUDIO_MCP_CLIENT_ID']) { $was['STUDIO_MCP_CLIENT_ID'] } else { $saved.clientId } }
if (-not $GitHubClientId) { $GitHubClientId = $was['STUDIO_GITHUB_CLIENT_ID'] }
$cpu, $memory = if ($Size -eq 'small') { '2.0', '4Gi' } elseif ($Size -or -not $app) { '4.0', '8Gi' } else {
  $r = $app.properties.template.containers[0].resources
  ([double]$r.cpu).ToString('0.0', [cultureinfo]::InvariantCulture), $r.memory
}

# Settings that infra/main.bicep sets from parameters of its own; every other one the app has is passed on as it is.
$managed = 'NODE_ENV', 'STUDIO_DEPLOYMENT', 'STUDIO_PUBLIC_URL', 'STUDIO_STORAGE_ACCOUNT', 'STUDIO_KEY_PREFIX', 'AZURE_CLIENT_ID', 'STUDIO_ALLOWED_TENANTS',
  'STUDIO_ALLOWED_EMAIL_DOMAINS', 'STUDIO_ADMINS', 'STUDIO_SPEECH_ENDPOINT', 'STUDIO_SPEECH_RESOURCE_ID', 'STUDIO_MCP_CLIENT_ID', 'STUDIO_GITHUB_CLIENT_ID',
  'STUDIO_ORGANISATION', 'STUDIO_PLUGIN_REFERENCE_ID'
$other = @{}
foreach ($key in $was.Keys) { if ($key -notin $managed) { $other[$key] = $was[$key] } }
if ($Settings -is [string]) { $Settings = ConvertFrom-StringData ($Settings -replace ';\s*', "`n") }
foreach ($key in $Settings.Keys) {
  if ($key -in $managed) { throw "$key has a parameter of its own, or is set for you. See: Get-Help scripts/setup.ps1 -Detailed" }
  if ("$($Settings[$key])") { $other[$key] = "$($Settings[$key])" } else { $other.Remove($key) }
}

$tenants = @(if ($AllowedTenantIds) { Split-List $AllowedTenantIds } elseif ($was['STUDIO_ALLOWED_TENANTS']) { Split-List $was['STUDIO_ALLOWED_TENANTS'] } else { $account.tenantId })
$bad = $tenants | Where-Object { $_ -notmatch '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' }
if ($bad) { throw "Give tenants by their ID, not by name: $($bad -join ', ')" }
$several = @($tenants | Where-Object { $_ -ne $account.tenantId }).Count -gt 0
$where = if ($several) { "these tenants: $($tenants -join ', ')" } else { 'your tenant' }
$who = if ($domains) { "people in $where with a $($domains -join ' or ') address" } else { "everyone in $where, except guests" }
Write-Host @"

$(if ($app) { "This changes the Studio in $ResourceGroup." } else { 'This installs Reimagination Studio:' })

  Subscription     $($account.name)
  Resource group   $ResourceGroup, in $Location$(if (-not $groupExists) { ' (new)' })
  Azure resources  a Container App ($([int][double]$cpu) vCPUs, $($memory -replace 'Gi', ' GiB'), always on), storage, a container registry, Speech, logs and a private network
  Sign-in          $(if ($ClientId) { "the Entra app registration $ClientId" } else { "a new Entra app registration, with your organisation's consent to its sign-in permissions if your role allows it" })
  Who may sign in  $who
  Administrators   $($Admins -join ', ')

  It costs about USD 135 to 480 a month, by region and use (SETUP.md has the detail). The models run on each person's own GitHub Copilot.
"@
if (-not $Yes -and (Read-Host 'Go ahead? (y/n)') -notmatch '^\s*y') { Write-Host 'Nothing was changed.'; return }

$deployment = @{ subscription = $account.id; tenant = $account.tenantId; resourceGroup = $ResourceGroup; location = $Location; name = $Name }
if ($ClientId) { $deployment.clientId = $ClientId }

# ---- Azure resources ----

Step 'Preparing the subscription'
$providers = 'Microsoft.App', 'Microsoft.CognitiveServices', 'Microsoft.ContainerRegistry', 'Microsoft.Insights', 'Microsoft.ManagedIdentity', 'Microsoft.Network',
  'Microsoft.OperationalInsights', 'Microsoft.Storage'
$registered = Get-AzJson provider list --query "[?registrationState == 'Registered'].namespace"
$missing = @($providers | Where-Object { $_ -notin $registered })
foreach ($p in $missing) { Write-Host "  Registering $p"; Invoke-Az provider register --namespace $p | Out-Null }
foreach ($p in $missing) {
  $giveUp = (Get-Date).AddMinutes(10)
  while ((Invoke-Az provider show --namespace $p --query registrationState -o tsv) -ne 'Registered') {
    if ((Get-Date) -gt $giveUp) { throw "$p is still not registered. Run this again in a few minutes." }
    Start-Sleep -Seconds 10
  }
}
if (-not $groupExists) { Invoke-Az group create --name $ResourceGroup --location $Location --tags workload=reimagination-studio | Out-Null }

$parameters = @{
  name = $Name; location = $Location; allowedTenantIds = $tenants; authIssuerTenant = $(if ($several) { 'common' } else { $account.tenantId }); allowedEmailDomains = @($domains | Where-Object { $_ }); admins = @($Admins); organisation = "$Organisation"
  containerCpu = $cpu; containerMemory = $memory; settings = $other; pluginReferenceId = "$($was['STUDIO_PLUGIN_REFERENCE_ID'])"
  evidenceCredentialKey = if ($secrets['evidence-credential-key']) { $secrets['evidence-credential-key'] } else { New-Key }
  authSigningKey = if ($secrets['auth-signing-key']) { $secrets['auth-signing-key'] } else { New-Key }
  authEncryptionKey = if ($secrets['auth-encryption-key']) { $secrets['auth-encryption-key'] } else { New-Key }
  githubClientSecret = "$($secrets['github-client-secret'])"; scenarioLibraryToken = "$($secrets['scenario-library-token'])"
  customDomains = @($app.properties.configuration.ingress.customDomains | Where-Object { $_ })
}
function Deploy-Template([hashtable]$Extra) {
  $all = @{}
  foreach ($source in $parameters, $Extra) { foreach ($key in $source.Keys) { $all[$key] = @{ value = $source[$key] } } }
  $file = @{ '$schema' = 'https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#'; contentVersion = '1.0.0.0'; parameters = $all }
  Use-JsonFile $file {
    param($path)
    Get-AzJson deployment group create -g $ResourceGroup -n "studio-$([datetime]::UtcNow.ToString('yyyyMMddHHmmss'))" --template-file (Join-Path $Repo 'infra/main.bicep') --parameters "@$path" --query properties.outputs
  }
}

$image = if ($app -and -not $Rebuild) { $app.properties.template.containers[0].image } else { '' }
if ($app) {
  $appName = $app.name
  $registry = Get-AzJson acr list -g $ResourceGroup --query "[?tags.workload == 'reimagination-studio'].name" | Where-Object { $_ -like "cr$($Name -replace '-')*" } | Select-Object -First 1
  $appUrl = "https://$($app.properties.configuration.ingress.fqdn)"
} else {
  Step 'Creating the Azure resources (about 4 minutes)'
  try { $made = Deploy-Template @{} } catch {
    if ("$_" -match 'roleAssignments/write') { Write-Warning 'Your account may not assign roles here. You need Owner, or Contributor with Role Based Access Control Administrator.' }
    if ("$_" -match 'FlagMustBeSetForRestore|soft.deleted') { Write-Warning 'A Speech resource of this name was deleted recently. Remove it for good (SETUP.md, "Remove it"), or install with another -Name.' }
    throw
  }
  $appName, $registry, $appUrl = $made.appName.value, $made.registryName.value, $made.appUrl.value
}
if (-not $PublicUrl) { $PublicUrl = if ($was['STUDIO_PUBLIC_URL']) { $was['STUDIO_PUBLIC_URL'] } else { $appUrl } }
$PublicUrl = $PublicUrl.TrimEnd('/')
if ($PublicUrl -notmatch '^https://[^/]+$') { throw 'The public address must be https://<host>, with no path.' }
$deployment += @{ app = $appName; registry = $registry; url = $PublicUrl }
Save-Deployment $deployment

# ---- Sign-in ----

Step 'Setting up sign-in in Microsoft Entra ID'
$graphApi = '00000003-0000-0000-c000-000000000000'
$graphScopes = [ordered]@{ # who is signing in, and staying signed in: the Studio calls no Microsoft Graph API
  openid = '37f7f235-527c-4136-accd-4a02d197296e'; profile = '14dad69e-099b-42c9-810b-d002981feec1'
  email = '64a6cdd6-aab1-4aaf-94b8-3cc8405e90d0'; offline_access = '7427e0e9-2fba-42fe-b0c0-848c9e6a8182'
}
$given = $PSBoundParameters.ContainsKey('ClientId')
if ($ClientId) { $registration = Get-AzJson ad app show --id $ClientId }
else {
  $title = if ($Name -eq 'studio') { 'Reimagination Studio' } else { "Reimagination Studio ($Name)" }
  $registration = Invoke-Graph POST applications @{ displayName = $title; signInAudience = 'AzureADMyOrg' }
  $ClientId = $registration.appId
}
$deployment.clientId = $ClientId
Save-Deployment $deployment

# What the Studio needs is added to what the registration has. Nothing that is there is taken away.
function Add-Missing($Have, $Need, [string]$Key) {
  $list = @($Have | Where-Object { $_ })
  foreach ($n in $Need) { if (-not ($list | Where-Object { $(if ($Key) { $_.$Key -eq $n.$Key } else { $_ -eq $n }) })) { $list += $n } }
  , $list
}
$claims = 'email', 'xms_edov', 'acct' | ForEach-Object { @{ name = $_; essential = $false } }
$permissions = $graphScopes.Values | ForEach-Object { @{ id = $_; type = 'Scope' } }
$graphAccess = $registration.requiredResourceAccess | Where-Object { $_.resourceAppId -eq $graphApi }
$changes = @{
  identifierUris = Add-Missing $registration.identifierUris "api://$ClientId"
  web = @{
    redirectUris = Add-Missing $registration.web.redirectUris (@("$appUrl/.auth/login/aad/callback", "$PublicUrl/.auth/login/aad/callback", 'https://teams.microsoft.com/api/platform/v1.0/oAuthRedirect') | Select-Object -Unique)
    implicitGrantSettings = @{ enableIdTokenIssuance = $true }
  }
  api = @{
    requestedAccessTokenVersion = 2
    oauth2PermissionScopes = Add-Missing $registration.api.oauth2PermissionScopes @{
      id = [guid]::NewGuid().ToString(); value = 'Studio.ReadWrite'; type = 'User'; isEnabled = $true
      adminConsentDisplayName = 'Use Reimagination Studio'; adminConsentDescription = 'Lets Copilot Cowork work with the signed-in person''s own workshops in Reimagination Studio.'
      userConsentDisplayName = 'Use Reimagination Studio for you'; userConsentDescription = 'Lets Copilot Cowork work with your own workshops in Reimagination Studio.'
    } value
  }
  optionalClaims = @{ idToken = Add-Missing $registration.optionalClaims.idToken $claims name; accessToken = Add-Missing $registration.optionalClaims.accessToken $claims name }
  requiredResourceAccess = @($registration.requiredResourceAccess | Where-Object { $_ -and $_.resourceAppId -ne $graphApi }) + @{ resourceAppId = $graphApi; resourceAccess = Add-Missing $graphAccess.resourceAccess $permissions id }
}
if ($several) { $changes.signInAudience = 'AzureADMultipleOrgs' }
try { Wait-Known { Invoke-Graph PATCH "applications/$($registration.id)" $changes } | Out-Null } catch {
  if (-not $given) { throw }
  Write-Warning "The registration $ClientId could not be changed, so its owner must check it against SETUP.md (`"The app registration by hand`"). Its redirect address is $PublicUrl/.auth/login/aad/callback`n$_"
}

$principal = try { Get-AzJson ad sp show --id $ClientId } catch { Wait-Known { Invoke-Graph POST servicePrincipals @{ appId = $ClientId; tags = @('WindowsAzureActiveDirectoryIntegratedApp') } } }
function Grant-ToEveryone([string]$Resource, [string[]]$Scopes) {
  $grant = (Invoke-Graph GET "servicePrincipals/$($principal.id)/oauth2PermissionGrants").value | Where-Object { $_.consentType -eq 'AllPrincipals' -and $_.resourceId -eq $Resource } | Select-Object -First 1
  $have = @("$($grant.scope)" -split ' ' | Where-Object { $_ })
  $all = Add-Missing $have $Scopes
  if (-not $grant) { Invoke-Graph POST oauth2PermissionGrants @{ clientId = $principal.id; consentType = 'AllPrincipals'; resourceId = $Resource; scope = $all -join ' ' } | Out-Null }
  elseif ($all.Count -gt $have.Count) { Invoke-Graph PATCH "oauth2PermissionGrants/$($grant.id)" @{ scope = $all -join ' ' } | Out-Null }
}
try {
  Wait-Known { Grant-ToEveryone (Invoke-Az ad sp show --id $graphApi --query id -o tsv) @($graphScopes.Keys) }
  Wait-Known { Grant-ToEveryone $principal.id 'Studio.ReadWrite' }
  Write-Host '  Your organisation has consented to it, so nobody is asked when they sign in.'
} catch {
  Write-Host "  People are asked to consent when they first sign in. Where your tenant does not let them, an administrator opens this address once:`n  https://login.microsoftonline.com/$($account.tenantId)/adminconsent?client_id=$ClientId"
}

# ---- GitHub Copilot ----

$githubSecret = if ($GitHubClientSecret) { ConvertFrom-SecureString $GitHubClientSecret -AsPlainText } else { $parameters.githubClientSecret }
if (-not $GitHubClientId -and -not $Yes) {
  Step 'Connecting GitHub Copilot'
  Write-Host @"
The models run on each person's own GitHub Copilot. For people to connect it, the Studio needs a GitHub OAuth app, which you make on GitHub:

  1. Open https://github.com/settings/applications/new
     (to own it with your organisation: the organisation's Settings, Developer settings, OAuth Apps, New)
  2. Fill in   Application name            Reimagination Studio
               Homepage URL                $PublicUrl
               Authorization callback URL  $PublicUrl/api/auth/github/callback
  3. Register it, then choose Generate a new client secret.

"@
  $GitHubClientId = (Read-Host 'Its client ID (Enter to do this later)').Trim()
}
if ($GitHubClientId -and ($GitHubClientId -ne $was['STUDIO_GITHUB_CLIENT_ID'] -or -not $githubSecret) -and -not $GitHubClientSecret -and -not $Yes) {
  $githubSecret = (Read-Host 'Its client secret' -MaskInput).Trim()
}

# ---- The app ----

if (-not $image) {
  Step 'Building the app in your registry (about 10 minutes)'
  $image = Build-Image -Registry $registry -UseDocker:$UseDocker
}
Step 'Starting the app (about 4 minutes)'
Deploy-Template @{ imageName = $image; authClientId = $ClientId; githubClientId = "$GitHubClientId"; githubClientSecret = "$githubSecret"; publicUrl = $PublicUrl } | Out-Null
Wait-Healthy -Group $ResourceGroup -App $appName -Image $image -Url $appUrl

Write-Host @"

Your Studio is ready: $PublicUrl

  Sign in with your work account.
"@ -ForegroundColor Green
if ($GitHubClientId -and $githubSecret) { Write-Host '  Then open Settings (top right) and connect GitHub Copilot. Adventure Works is a finished example to look around in.' }
else { Write-Host "  Nobody can run a model until GitHub is connected: run this script again when you have a GitHub OAuth app (SETUP.md, `"Connect GitHub Copilot`")." -ForegroundColor Yellow }
Write-Host @"

  To use it from Copilot Cowork:   pwsh scripts/connect-cowork.ps1
  To install a newer version:      git pull; pwsh scripts/deploy.ps1
  To change a setting:             pwsh scripts/setup.ps1 (docs/configuration.md lists the settings)
"@
