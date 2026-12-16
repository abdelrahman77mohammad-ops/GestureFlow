# Builds the computer app in dist\GestureFlow: one folder that runs on any Windows 10 or 11 computer without installing anything.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$out = Join-Path $root 'dist\GestureFlow'
if (-not (Test-Path (Join-Path $root 'node_modules\express'))) { throw 'Run "npm install" first.' }

foreach ($d in 'app', 'runtime') { if (Test-Path "$out\$d") { Remove-Item "$out\$d" -Recurse -Force -Confirm:$false } }   # data\ is kept
New-Item -ItemType Directory -Force "$out\app", "$out\runtime" | Out-Null
foreach ($d in 'server', 'public', 'docs', 'node_modules') { Copy-Item "$root\$d" "$out\app\$d" -Recurse }
Copy-Item "$root\package.json" "$out\app"
Copy-Item (Get-Command node.exe).Source "$out\runtime\node.exe"

$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /platform:anycpu "/out:$out\GestureFlow.exe" "/win32icon:$root\public\images\icon.ico" /r:System.Windows.Forms.dll "$PSScriptRoot\Launcher.cs"
if ($LASTEXITCODE -ne 0) { throw 'The launcher was not built.' }
$mb = [math]::Round((Get-ChildItem $out -Recurse -File | Measure-Object Length -Sum).Sum / 1MB)
Write-Output "Ready: $out\GestureFlow.exe ($mb MB)"
