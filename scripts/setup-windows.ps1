# Run in the existing PowerShell session; do not start a nested PowerShell probe.
$appRoot = Split-Path -Parent $PSScriptRoot
$workspaceRoot = Split-Path -Parent $appRoot
$sourcePath = Join-Path $PSScriptRoot 'ProcessIdentity.cs'
$sourceHash = (Get-FileHash -LiteralPath $sourcePath -Algorithm SHA256).Hash.ToLowerInvariant().Substring(0,16)
$nativeDirectory = Join-Path $workspaceRoot '.tool-cache\native'
New-Item -ItemType Directory -Force -Path $nativeDirectory | Out-Null
$helperPath = Join-Path $nativeDirectory ('process-identity-' + $sourceHash + '.exe')
$compilerPath = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compilerPath /nologo /optimize+ ('/out:' + $helperPath) $sourcePath
if ($LASTEXITCODE -ne 0) { throw 'Process identity helper compilation failed.' }
$actual = & $helperPath ([string]$PID)
if ($LASTEXITCODE -ne 0 -or -not $actual) { throw 'Process identity helper failed.' }
$expected = (Get-Process -Id $PID).StartTime.ToUniversalTime().Ticks.ToString()
if ($actual.Trim() -ne $expected) { throw 'Process identity equivalence failed; SDK must remain unchanged.' }
$record = @{ sourceHash = $sourceHash; binaryHash = (Get-FileHash -LiteralPath $helperPath -Algorithm SHA256).Hash.ToLowerInvariant() }
[IO.File]::WriteAllText($helperPath + '.json', ($record | ConvertTo-Json -Compress), [Text.UTF8Encoding]::new($false))
Write-Output 'Windows identity helper matches the PowerShell reference. Verified cache receipt written.'
