# Compila Alpha Fang y deja el instalador en dist\AlphaFang_<versión>_x64-setup.exe
# Uso: powershell -ExecutionPolicy Bypass -File tools\build.ps1 [carpeta_de_compilación_corta]
param([string]$Target = "$env:TEMP\af-target")
# (sin ErrorActionPreference=Stop: npx escribe avisos en stderr y PowerShell 5 los trataría como errores)
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
$env:CARGO_TARGET_DIR = $Target   # ruta corta: el enlazador de Windows falla con rutas largas
$version = (Get-Content src-tauri\tauri.conf.json -Raw | ConvertFrom-Json).version
cmd /c "npx tauri build > build.log 2>&1"
if ($LASTEXITCODE -ne 0) { Get-Content build.log -Tail 30; throw "La compilación falló" }
New-Item -ItemType Directory -Force dist | Out-Null
$setup = Get-ChildItem "$Target\release\bundle\nsis" -Filter "*_${version}_x64-setup.exe" | Select-Object -First 1
Copy-Item $setup.FullName "dist\AlphaFang_${version}_x64-setup.exe" -Force
Remove-Item build.log
"dist\AlphaFang_${version}_x64-setup.exe  ($([math]::Round($setup.Length / 1MB, 2)) MB)"
