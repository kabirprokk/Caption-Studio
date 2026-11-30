$ErrorActionPreference = 'Stop'
$baseUrl = 'http://127.0.0.1:4177'
$healthUrl = "$baseUrl/api/config"
$repo = $PSScriptRoot
$dataDir = Join-Path $repo 'data'
$stdoutLog = Join-Path $dataDir 'server.log'
$stderrLog = Join-Path $dataDir 'server-error.log'

New-Item -ItemType Directory -Path $dataDir -Force | Out-Null

# Reuse a running server instead of launching a second process on the same port.
$alreadyRunning = $false
try {
  $null = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
  $alreadyRunning = $true
} catch {}

if (-not $alreadyRunning) {
  $node = (Get-Command node.exe -ErrorAction Stop).Source
  Start-Process -FilePath $node `
    -ArgumentList 'server.js' `
    -WorkingDirectory $repo `
    -WindowStyle Hidden `
    -RedirectStandardOutput $stdoutLog `
    -RedirectStandardError $stderrLog
}

for ($attempt = 0; $attempt -lt 30; $attempt++) {
  try {
    $null = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
    Start-Process $baseUrl
    exit 0
  } catch {
    Start-Sleep -Seconds 1
  }
}

Write-Error "Textcap's local service did not start. See '$stderrLog'."
exit 1
