$ErrorActionPreference = 'Stop'
$orbitRoot = $PSScriptRoot
try {
  $orbitHealth = Invoke-RestMethod -Uri 'http://127.0.0.1:4317/api/health' -TimeoutSec 3
  if ($orbitHealth.app -eq 'ORBIT' -and $orbitHealth.status -eq 'ok') {
    Write-Output 'ORBIT is already serving at http://127.0.0.1:4317.'
    exit 0
  }
} catch { }

$orbitPidFile = Join-Path $orbitRoot 'data\server.pid'
$orbitNodeCandidates = @(
  (Get-Command node -ErrorAction SilentlyContinue).Source,
  (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe')
)
$orbitNode = $orbitNodeCandidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if (-not $orbitNode) { throw 'Install Node.js 24 or later (or use Docker Compose).' }

if (Test-Path -LiteralPath $orbitPidFile) {
  $orbitExistingPid = [int](Get-Content -LiteralPath $orbitPidFile)
  $orbitProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$orbitExistingPid" -ErrorAction SilentlyContinue
  if ($orbitProcess -and $orbitProcess.CommandLine -like "*$orbitRoot*server.mjs*") {
    Write-Output 'ORBIT is already running.'
    exit 0
  }
}

New-Item -ItemType Directory -Path (Join-Path $orbitRoot 'logs'), (Join-Path $orbitRoot 'data') -Force | Out-Null
$orbitProcess = Start-Process -FilePath $orbitNode -ArgumentList @(('"' + (Join-Path $orbitRoot 'server.mjs') + '"')) -WorkingDirectory $orbitRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $orbitRoot 'logs\server.log') -RedirectStandardError (Join-Path $orbitRoot 'logs\server-error.log') -PassThru
Set-Content -LiteralPath $orbitPidFile -Value $orbitProcess.Id
Write-Output "ORBIT started (PID $($orbitProcess.Id)). Open http://127.0.0.1:4317"
