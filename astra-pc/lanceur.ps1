# Astra PC : lanceur. Met à jour Astra PC si une nouvelle version est publiée, puis l'ouvre dans sa propre fenêtre.
param([switch]$SansMaj)
$ErrorActionPreference = 'SilentlyContinue'
$Dossier = Split-Path -Parent $MyInvocation.MyCommand.Path
$Depot   = 'jessymelanie51600-ui/auralis-launcher'
$Branche = 'claude/determined-hypatia-67tv7f'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# 1. mise à jour automatique (4 s au plus ; sans internet, Astra s'ouvre telle quelle)
if (-not $SansMaj) {
    try {
        $distant = Invoke-RestMethod "https://raw.githubusercontent.com/$Depot/$Branche/astra-pc/app/version.json" -TimeoutSec 4
        $local   = Get-Content (Join-Path $Dossier 'app\version.json') -Raw -Encoding UTF8 | ConvertFrom-Json
        if ([version]$distant.version -gt [version]$local.version) {
            $tmp = Join-Path $env:TEMP 'astra-pc-maj'
            Remove-Item $tmp -Recurse -Force; New-Item -ItemType Directory $tmp | Out-Null
            Invoke-WebRequest "https://github.com/$Depot/archive/refs/heads/$Branche.zip" -OutFile (Join-Path $tmp 'maj.zip') -UseBasicParsing -TimeoutSec 90
            Expand-Archive (Join-Path $tmp 'maj.zip') $tmp -Force
            $src = Get-ChildItem $tmp -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'astra-pc\app\index.html') } | Select-Object -First 1
            if ($src) {
                robocopy (Join-Path $src.FullName 'astra-pc\app') (Join-Path $Dossier 'app') /MIR /NJH /NJS /NFL /NDL /NP | Out-Null
                foreach ($f in 'lanceur.ps1', 'desinstaller.ps1', 'astra.ico') { Copy-Item (Join-Path $src.FullName "astra-pc\$f") (Join-Path $Dossier $f) -Force }
            }
            Remove-Item $tmp -Recurse -Force
        }
    } catch { }
}

# 2. jeux du PC : lien « astrapc:jeux » (bouton Actualiser de la page Jeux) et détection en arrière-plan
$ps  = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
$det = Join-Path $Dossier 'app\outils\detecter-jeux.ps1'
if (Test-Path $det) {
    $cmd = "`"$ps`" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$det`""
    $k = 'HKCU:\Software\Classes\astrapc'
    if ((Get-ItemProperty "$k\shell\open\command").'(default)' -ne $cmd) {
        New-Item "$k\shell\open\command" -Force | Out-Null
        Set-ItemProperty $k '(default)' 'URL:Astra PC'; Set-ItemProperty $k 'URL Protocol' ''
        Set-ItemProperty "$k\shell\open\command" '(default)' $cmd
    }
    Start-Process $ps -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$det`""
}

# 3. ouverture dans une fenêtre d'appli (sans barres de navigateur), profil propre à Astra PC
$navig = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
           "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
           "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") |
         Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
$url = ([System.Uri](Join-Path $Dossier 'app\index.html')).AbsoluteUri
if ($navig) {
    Start-Process $navig -ArgumentList @("--app=`"$url`"", "--user-data-dir=`"$(Join-Path $Dossier 'profil')`"", '--window-size=1440,900', '--no-first-run', '--no-default-browser-check')
} else {
    Start-Process $url
}
