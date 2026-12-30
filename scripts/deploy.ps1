#Requires -Version 7.2

<#
.SYNOPSIS
  Installs the version of the Studio in this folder in the app that scripts/setup.ps1 created.

.DESCRIPTION
  Builds the image in your registry, waits until nobody has a run in progress, starts the new version and checks that it answers. The address,
  sign-in, data and settings stay as they are. It says how to go back to the version before.

  Waiting is what protects people's work. When a version is replaced, Container Apps stops every process of the old one after at most ten
  minutes, so a longer run would be lost.

.PARAMETER Force
  Do not wait for runs in progress.
.PARAMETER Rollback
  Go back to this image, as an earlier run of this script gave it.
.PARAMETER UseDocker
  Build the image with Docker on this machine, for subscriptions that may not build in a registry.
.PARAMETER Subscription
  With -ResourceGroup, -App and -Registry: another Studio than the one in local/deployment.json.

.EXAMPLE
  git pull; ./scripts/deploy.ps1
.EXAMPLE
  ./scripts/deploy.ps1 -Rollback crstudio1a2b3c4d.azurecr.io/reimagination-studio@sha256:...
#>
[CmdletBinding(PositionalBinding = $false)]
param([switch]$Force, [string]$Rollback, [switch]$UseDocker, [string]$Subscription, [string]$ResourceGroup, [string]$App, [string]$Registry)
. "$PSScriptRoot/common.ps1"

$d = Read-Deployment
if (-not $Subscription) { $Subscription = $d.subscription }
if (-not $ResourceGroup) { $ResourceGroup = $d.resourceGroup }
if (-not $App) { $App = $d.app }
if (-not $Registry) { $Registry = $d.registry }
if (-not $ResourceGroup -or -not $App -or -not $Registry) { throw 'Install the Studio first: pwsh scripts/setup.ps1. (On another machine, run it again there with the same resource group and name.)' }
Assert-SignedIn $Subscription | Out-Null

$now = Get-AzJson containerapp show -g $ResourceGroup -n $App --query '{image: properties.template.containers[0].image, host: properties.configuration.ingress.fqdn}'
$url = "https://$($now.host)"
Write-Host "Running now: $($now.image)"

# How many lines runs in progress wrote to the console in the last 90 seconds: a run writes at least every 30 ("[job] ... running",
# "[agent ...]"). Read live from the replicas, as Log Analytics can be ten minutes behind. $null when a console cannot be read.
function Get-RunLines {
  $since = [datetimeoffset]::UtcNow.AddSeconds(-90)
  $at = [datetimeoffset]::MinValue
  $count = 0
  try {
    foreach ($revision in @(Get-AzJson containerapp revision list -g $ResourceGroup -n $App --query '[?properties.active].name')) {
      foreach ($replica in @(Get-AzJson containerapp replica list -g $ResourceGroup -n $App --revision $revision --query "[?properties.runningState == 'Running'].name")) {
        $lines = (Invoke-Az containerapp logs show -g $ResourceGroup -n $App --revision $revision --replica $replica --container web --type console --tail 300 --format json) -split "`n"
        # A console that cannot be reached answers with a message of its own rather than an error: the app's lines carry an F or P marker.
        if (-not ($lines -match '"Log":\s*"[FP][ "]')) { return $null }
        foreach ($line in $lines) {
          if ($line -match '\[agent |\[job\] ' -and $line -match '"TimeStamp":\s*"([^"]+)"' -and
            [datetimeoffset]::TryParse($Matches[1], [cultureinfo]::InvariantCulture, [Globalization.DateTimeStyles]::AssumeUniversal, [ref]$at) -and $at -gt $since) { $count++ }
        }
      }
    }
  } catch { return $null }
  $count
}

if ($Rollback) { $image = $Rollback }
else {
  Write-Host "Building this version in $Registry (about 10 minutes)..."
  $image = Build-Image -Registry $Registry -UseDocker:$UseDocker
  if (-not $Force) {
    $giveUp = (Get-Date).AddMinutes(30)
    while ($true) {
      $lines = Get-RunLines
      if ($null -ne $lines -and $lines -eq 0) { Write-Host 'Nobody has a run in progress.'; break }
      if ((Get-Date) -gt $giveUp) { Write-Host 'Still busy after 30 minutes: going on. Runs in progress get ten minutes to finish.'; break }
      Write-Host $(if ($null -eq $lines) { '  The console could not be read; trying again (-Force does not wait).' } else { '  Runs in progress; waiting (-Force does not wait).' })
      Start-Sleep -Seconds 30
    }
  }
}

Write-Host "Starting $image"
Invoke-Az containerapp update -g $ResourceGroup -n $App --image $image | Out-Null
try { Wait-Healthy -Group $ResourceGroup -App $App -Image $image -Url $url } catch {
  throw "$_`nThe version before is still running. To put it back: pwsh scripts/deploy.ps1 -Rollback $($now.image)"
}
Write-Host "Your Studio runs the new version: $(if ($d.app -eq $App -and $d.url) { $d.url } else { $url })" -ForegroundColor Green
Write-Host "To go back to the version before: pwsh scripts/deploy.ps1 -Rollback $($now.image)"
