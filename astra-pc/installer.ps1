# Astra PC : installation sous Windows (aucun droit administrateur nécessaire)
#   powershell -ExecutionPolicy Bypass -File .\installer.ps1 [-Demarrage]
#   -Demarrage : ouvre aussi Astra PC à chaque démarrage de Windows
param([switch]$Demarrage, [string]$Version = 'claude/determined-hypatia-67tv7f')
$ErrorActionPreference = 'Stop'
$Depot = 'jessymelanie51600-ui/auralis-launcher'
$Dest  = Join-Path $env:LOCALAPPDATA 'Programs\Astra PC'
function Ok($t) { Write-Host "  OK  $t" -ForegroundColor Green }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

Write-Host "`n=== Installation d'Astra PC ===" -ForegroundColor Cyan
# 1. fichiers : depuis le dossier du script s'il contient l'appli, sinon depuis GitHub
$ici = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$source = $null
if (Test-Path (Join-Path $ici 'app\index.html')) { $source = $ici }
else {
    $tmp = Join-Path $env:TEMP 'astra-pc-installation'
    if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
    New-Item -ItemType Directory $tmp | Out-Null
    Write-Host "  Téléchargement d'Astra PC…"
    $zip = if ($Version -match '^[0-9a-f]{40}$') { "https://github.com/$Depot/archive/$Version.zip" } else { "https://github.com/$Depot/archive/refs/heads/$Version.zip" }
    Invoke-WebRequest $zip -OutFile (Join-Path $tmp 'astra.zip') -UseBasicParsing
    Expand-Archive (Join-Path $tmp 'astra.zip') $tmp -Force
    $racine = Get-ChildItem $tmp -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'astra-pc\app\index.html') } | Select-Object -First 1
    if (-not $racine) { throw "astra-pc introuvable dans le téléchargement." }
    $source = Join-Path $racine.FullName 'astra-pc'
}
New-Item -ItemType Directory -Force $Dest | Out-Null
robocopy (Join-Path $source 'app') (Join-Path $Dest 'app') /MIR /NJH /NJS /NFL /NDL /NP | Out-Null
foreach ($f in 'lanceur.ps1', 'desinstaller.ps1', 'astra.ico') { Copy-Item (Join-Path $source $f) (Join-Path $Dest $f) -Force }
Ok "Fichiers installés dans $Dest"

# 2. raccourcis : menu Démarrer, bureau (et démarrage de Windows si demandé)
$ws = New-Object -ComObject WScript.Shell
function Raccourci($chemin) {
    $l = $ws.CreateShortcut($chemin)
    $l.TargetPath = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
    $l.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$(Join-Path $Dest 'lanceur.ps1')`""
    $l.WorkingDirectory = $Dest
    $l.IconLocation = (Join-Path $Dest 'astra.ico') + ',0'
    $l.Description = 'Astra PC'
    $l.WindowStyle = 7
    $l.Save()
}
$menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Astra PC.lnk'
Raccourci $menu; Ok "Menu Démarrer : Astra PC"
Raccourci (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Astra PC.lnk'); Ok "Icône sur le bureau"
if ($Demarrage) { Raccourci (Join-Path ([Environment]::GetFolderPath('Startup')) 'Astra PC.lnk'); Ok "Ouverture au démarrage de Windows" }

Write-Host "`n  Astra PC est installé. Elle se met à jour toute seule à chaque ouverture." -ForegroundColor Yellow
Start-Process "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$(Join-Path $Dest 'lanceur.ps1')`" -SansMaj"
