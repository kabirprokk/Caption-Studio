param(
  [ValidateSet('large-v3-turbo-q5_0','large-v3-turbo-q8_0','large-v3-turbo','large-v3-q5_0','medium-q5_0','small-q5_1','base-q5_1','tiny-q5_1','tiny','base','small','medium','large-v3')]
  [string]$Model = 'large-v3-turbo-q5_0',
  [ValidateSet('auto','cuda','cpu')]
  [string]$Backend = 'auto',
  [switch]$ForceBinary
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-Location -LiteralPath $PSScriptRoot

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js 20 or newer is required.'
}

function Download-File([string]$Url, [string]$OutFile) {
  $partial = "$OutFile.part"
  if (Test-Path -LiteralPath $partial) { Remove-Item -LiteralPath $partial -Force }
  if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
    & curl.exe -fSL --retry 3 --retry-delay 2 -o $partial $Url
    if ($LASTEXITCODE -ne 0) { throw "Failed to download $Url (curl exit $LASTEXITCODE)" }
  } else {
    Invoke-WebRequest -Uri $Url -OutFile $partial
  }
  Move-Item -LiteralPath $partial -Destination $OutFile -Force
}

if (-not (Test-Path -LiteralPath 'node_modules')) {
  Write-Host 'Installing Node dependencies...'
  npm install
}

$toolsDir = Join-Path $PSScriptRoot 'tools'
$modelsDir = Join-Path $PSScriptRoot 'models'
New-Item -ItemType Directory -Path $toolsDir, $modelsDir -Force | Out-Null

$useCuda = $false
if ($Backend -eq 'cuda') {
  $useCuda = $true
} elseif ($Backend -eq 'auto') {
  if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
    try {
      $gpuCheck = & nvidia-smi --query-gpu=name --format=csv,noheader 2>$null
      if ($LASTEXITCODE -eq 0 -and $gpuCheck) { $useCuda = $true }
    } catch {}
  }
}

$cli = Join-Path $toolsDir 'whisper-cli.exe'
$backendMarker = Join-Path $toolsDir 'backend.txt'
$desiredBackend = if ($useCuda) { 'cuda-12.4' } else { 'cpu' }
$currentBackend = if (Test-Path -LiteralPath $backendMarker) { (Get-Content -LiteralPath $backendMarker -Raw).Trim() } else { '' }

if ($ForceBinary -or -not (Test-Path -LiteralPath $cli) -or ($currentBackend -ne $desiredBackend)) {
  $asset = if ($useCuda) { 'whisper-bin-win-cuda-12.4.0-x64.zip' } else { 'whisper-bin-x64.zip' }
  $url = "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/$asset"
  Write-Host "Downloading whisper.cpp ($desiredBackend) binary..."
  $archive = Join-Path $env:TEMP "textcap-$asset"
  $extract = Join-Path $env:TEMP "textcap-extract-$desiredBackend"
  if (Test-Path -LiteralPath $extract) { Remove-Item -LiteralPath $extract -Recurse -Force }
  Download-File -Url $url -OutFile $archive
  New-Item -ItemType Directory -Path $extract -Force | Out-Null
  Expand-Archive -LiteralPath $archive -DestinationPath $extract -Force
  Get-ChildItem -LiteralPath $toolsDir -File | Where-Object { $_.Extension -in '.exe','.dll' } | Remove-Item -Force -ErrorAction SilentlyContinue
  Get-ChildItem -LiteralPath $extract -Recurse -File | Where-Object { $_.Extension -in '.exe','.dll' } | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $toolsDir $_.Name) -Force
  }
  Set-Content -LiteralPath $backendMarker -Value $desiredBackend -NoNewline
  Remove-Item -LiteralPath $archive -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $extract -Recurse -Force -ErrorAction SilentlyContinue
}

$vadFile = Join-Path $modelsDir 'ggml-silero-v6.2.0.bin'
if (-not (Test-Path -LiteralPath $vadFile) -or (Get-Item -LiteralPath $vadFile).Length -lt 500000) {
  Write-Host 'Downloading Silero VAD v6.2.0 model (0.9 MB)...'
  Download-File -Url 'https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v6.2.0.bin' -OutFile $vadFile
}

$modelFile = Join-Path $modelsDir "ggml-$Model.bin"
if (-not (Test-Path -LiteralPath $modelFile) -or (Get-Item -LiteralPath $modelFile).Length -lt 10000000) {
  Write-Host "Downloading multilingual Whisper model '$Model'..."
  Download-File -Url "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-$Model.bin" -OutFile $modelFile
  if ((Get-Item -LiteralPath $modelFile).Length -lt 10000000) {
    Remove-Item -LiteralPath $modelFile -Force -ErrorAction SilentlyContinue
    throw 'Model download is incomplete.'
  }
}

# Optional: enable text-behind-subject export if Python is available
$py = Get-Command python -ErrorAction SilentlyContinue
if ($py) {
  Write-Host 'Checking text-behind dependencies (rembg, opencv)...'
  & $py.Source -c 'import rembg, cv2' 2>$null
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'Installing rembg + opencv-python (optional, for text-behind export)...'
    & $py.Source -m pip install --quiet --disable-pip-version-check rembg opencv-python 2>$null
    if ($LASTEXITCODE -eq 0) { Write-Host 'rembg ready — text-behind export enabled.' }
    else { Write-Host 'rembg install skipped. Text-behind export stays disabled.' }
  } else {
    Write-Host 'rembg ready — text-behind export enabled.'
  }
} else {
  Write-Host 'Python not found. Text-behind export disabled (optional). Install Python 3 to enable.'
}

Write-Host ""
Write-Host "Setup complete ($desiredBackend · model: $Model · Silero VAD enabled)."
Write-Host "Start with: npm start   (or double-click start.bat)"
Write-Host "Then open:  http://127.0.0.1:4177"
Write-Host ""
Write-Host "Optional — Text-behind-subject export needs Python 3 + rembg:"
Write-Host "  pip install rembg opencv-python numpy"
Write-Host "The export dialog will enable the feature automatically once installed."
