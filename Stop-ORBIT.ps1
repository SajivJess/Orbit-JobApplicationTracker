$ErrorActionPreference = 'Stop'
$orbitPidFile = Join-Path $PSScriptRoot 'data\server.pid'
if (-not (Test-Path -LiteralPath $orbitPidFile)) { Write-Output 'No ORBIT PID file.'; exit 0 }
$orbitExistingPid = [int](Get-Content -LiteralPath $orbitPidFile)
$orbitProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$orbitExistingPid" -ErrorAction SilentlyContinue
if ($orbitProcess -and $orbitProcess.CommandLine -like "*$PSScriptRoot*server.mjs*") { Stop-Process -Id $orbitExistingPid; Write-Output 'ORBIT stopped.' }
else { Write-Output 'The recorded PID is not this ORBIT server; no process was stopped.' }
