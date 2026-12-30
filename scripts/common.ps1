# Shared by setup.ps1, connect-cowork.ps1 and deploy.ps1: running the Azure CLI, remembering the installation, building the image.

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$env:AZURE_EXTENSION_USE_DYNAMIC_INSTALL = 'yes_without_prompt'
$env:AZURE_CORE_ONLY_SHOW_ERRORS = 'true'

$Repo = Split-Path -Parent $PSScriptRoot
$DeploymentFile = Join-Path $Repo 'local/deployment.json'

$AzPath = Get-Command az -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
if (-not $AzPath) { throw 'Install the Azure CLI first (https://learn.microsoft.com/cli/azure/install-azure-cli), or run this in Azure Cloud Shell.' }

# Runs az and returns what it prints. When it fails, stops with az's own message.
function Invoke-Az {
  $all = & $AzPath @args 2>&1
  $code = $LASTEXITCODE
  $out = @($all | Where-Object { $_ -isnot [Management.Automation.ErrorRecord] })
  if ($code -ne 0) {
    $why = @($all | Where-Object { $_ -is [Management.Automation.ErrorRecord] } | ForEach-Object { "$_" }) -join "`n"
    throw "az $(($args | Select-Object -First 3) -join ' ') failed.`n$why"
  }
  $out -join "`n"
}

function Get-AzJson {
  $text = Invoke-Az @args -o json
  if ($text) { $text | ConvertFrom-Json }
}

# Writes a value to a JSON file that only you can read, runs the block with its path, and deletes it: secrets never reach a command line.
function Use-JsonFile($Value, [scriptblock]$Do) {
  $file = Join-Path ([IO.Path]::GetTempPath()) "studio-$([guid]::NewGuid().ToString('n')).json"
  try {
    New-Item -ItemType File $file | Out-Null
    if (-not $IsWindows) { chmod 600 $file }
    [IO.File]::WriteAllText($file, (ConvertTo-Json $Value -Depth 20))
    & $Do $file
  } finally { Remove-Item $file -Force -ErrorAction SilentlyContinue }
}

# Calls Microsoft Graph as the signed-in person. "az ad app create" and "az ad app permission grant" are never used: the first changes an
# app that happens to have the same name rather than creating one, and the second replaces the consent an app already has.
function Invoke-Graph([string]$Method, [string]$Path, $Body) {
  $call = 'rest', '--method', $Method, '--url', "https://graph.microsoft.com/v1.0/$Path"
  $text = if ($null -eq $Body) { Invoke-Az @call } else {
    Use-JsonFile $Body { param($file) Invoke-Az @call --headers 'Content-Type=application/json' --body "@$file" }
  }
  if ($text) { $text | ConvertFrom-Json }
}

# Tries again for up to a minute when something is not found: what was just created in Microsoft Entra ID takes a moment to be known.
function Wait-Known([scriptblock]$Do) {
  for ($i = 1; ; $i++) {
    try { return & $Do } catch {
      if ($i -ge 10 -or "$_" -notmatch 'not exist|not found|notfound|not present') { throw }
      Start-Sleep -Seconds 6
    }
  }
}

# Where the Studio was installed (local/deployment.json, which git ignores). It holds no secrets.
function Read-Deployment {
  if (Test-Path $DeploymentFile) { Get-Content $DeploymentFile -Raw | ConvertFrom-Json -AsHashtable } else { @{} }
}

function Save-Deployment([hashtable]$Deployment) {
  New-Item -ItemType Directory -Force (Split-Path $DeploymentFile) | Out-Null
  $sorted = [ordered]@{}
  foreach ($key in $Deployment.Keys | Sort-Object) { $sorted[$key] = $Deployment[$key] }
  $sorted | ConvertTo-Json | Set-Content $DeploymentFile
}

function Assert-SignedIn([string]$Subscription) {
  try { $account = Get-AzJson account show } catch { throw 'Sign in to Azure first: az login' }
  if ($Subscription -and $account.id -ne $Subscription -and $account.name -ne $Subscription) {
    Invoke-Az account set --subscription $Subscription | Out-Null
    $account = Get-AzJson account show
  }
  $account
}

# Builds the image from this folder and returns its address. It is built in your registry, or by Docker on this machine with -UseDocker.
function Build-Image([string]$Registry, [switch]$UseDocker) {
  $tag = 'studio-' + [datetime]::UtcNow.ToString('yyyyMMdd-HHmmss')
  $image = "$Registry.azurecr.io/reimagination-studio"
  if ($UseDocker) {
    Invoke-Az acr login --name $Registry | Out-Null
    docker build --platform linux/amd64 --tag "${image}:$tag" $Repo | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'The Docker build failed.' }
    docker push "${image}:$tag" | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'The image could not be pushed to your registry.' }
  } else {
    try {
      $run = Get-AzJson acr build --registry $Registry --image "reimagination-studio:$tag" --file (Join-Path $Repo 'Dockerfile') --no-logs $Repo
    } catch {
      if ("$_" -match 'TasksOperationsNotAllowed') {
        throw 'This subscription may not build images in its registry (free and trial subscriptions often may not). Install Docker, start it, and run this again with -UseDocker.'
      }
      throw
    }
    if ($run.status -ne 'Succeeded') {
      # Read from its own address: "az acr task logs" stops at the first character a Windows console cannot show.
      try {
        $id = Invoke-Az acr show --name $Registry --query id -o tsv
        $log = Invoke-Az rest --method POST --url "https://management.azure.com$id/runs/$($run.runId)/listLogSasUrl?api-version=2019-06-01-preview" --query logLink -o tsv
        (Invoke-RestMethod $log) -split "`n" | Select-Object -Last 40 | Out-Host
      } catch { Write-Verbose "$_" }
      throw "The image build $($run.runId) ended as $($run.status). The end of its log is above."
    }
  }
  $digest = Invoke-Az acr repository show --name $Registry --image "reimagination-studio:$tag" --query digest -o tsv
  "$image@$digest"
}

# Waits until the app runs this image and answers. Container Apps keeps the version before in place until then.
function Wait-Healthy([string]$Group, [string]$App, [string]$Image, [string]$Url) {
  $giveUp = (Get-Date).AddMinutes(12)
  while ((Get-Date) -lt $giveUp) {
    Start-Sleep -Seconds 10
    $state = Get-AzJson containerapp revision list -g $Group -n $App --query '[?properties.active].{image: properties.template.containers[0].image, health: properties.healthState}'
    if (@($state | Where-Object { $_.image -eq $Image -and $_.health -eq 'Healthy' }).Count) {
      try { if ((Invoke-RestMethod "$Url/api/health" -TimeoutSec 20).status -eq 'ok') { return } } catch { Write-Verbose "$_" }
    }
  }
  throw "The app did not become healthy in 12 minutes. See why with: az containerapp logs show -g $Group -n $App --type system"
}
