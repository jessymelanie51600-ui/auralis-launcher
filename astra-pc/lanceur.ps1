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

# 2. liens « astrapc:… » (Actualiser des jeux, agent de rangement), détection des jeux et rangement autonome en arrière-plan
$ps  = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
$det = Join-Path $Dossier 'app\outils\detecter-jeux.ps1'
if (Test-Path $det) {
    $cmd = "`"$ps`" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$(Join-Path $Dossier 'app\outils\astrapc.ps1')`" `"%1`""
    $k = 'HKCU:\Software\Classes\astrapc'
    if ((Get-ItemProperty "$k\shell\open\command").'(default)' -ne $cmd) {
        New-Item "$k\shell\open\command" -Force | Out-Null
        Set-ItemProperty $k '(default)' 'URL:Astra PC'; Set-ItemProperty $k 'URL Protocol' ''
        Set-ItemProperty "$k\shell\open\command" '(default)' $cmd
    }
    Start-Process $ps -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$det`""
    # agent de rangement en mode autonome : il range tout seul à chaque ouverture d'Astra PC
    $rg = Join-Path $Dossier 'donnees\rangement-reglages.json'
    if ((Test-Path $rg) -and ((Get-Content $rg -Raw | ConvertFrom-Json).auto)) {
        Start-Process $ps -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $Dossier 'app\outils\ranger-pc.ps1')`" -Mode Appliquer -Auto"
    }
}

# NOVA (espace de projets local) : Astra lit son jeton d'accès pour afficher ses chiffres dans le widget NOVA
$jetonNova = @("$env:USERPROFILE\NOVA\application\donnees\astra-jeton.txt", "$env:USERPROFILE\Desktop\NOVA\application\donnees\astra-jeton.txt") | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($jetonNova) {
    $j = (Get-Content $jetonNova -Raw).Trim() -replace '[^A-Za-z0-9]', ''
    New-Item -ItemType Directory (Join-Path $Dossier 'donnees') -Force | Out-Null
    [IO.File]::WriteAllText((Join-Path $Dossier 'donnees\nova.js'), "window.ASTRA_NOVA = { url: 'http://localhost:3199', jeton: '$j' };", (New-Object System.Text.UTF8Encoding($false)))
}

# 3. notifications autorisées d'office pour Astra PC (uniquement dans son propre profil Edge, jamais dans votre Edge habituel)
$profil = Join-Path $Dossier 'profil'
$ouvert = Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*$profil*" }
if (-not $ouvert) {
    try {
        $prefs = Join-Path $profil 'Default\Preferences'
        New-Item -ItemType Directory (Split-Path $prefs) -Force | Out-Null
        $p = if (Test-Path $prefs) { Get-Content $prefs -Raw -Encoding UTF8 | ConvertFrom-Json } else { New-Object PSObject }
        $n = $p
        foreach ($c in 'profile', 'content_settings', 'exceptions', 'notifications') {
            if (-not ($n.PSObject.Properties.Name -contains $c)) { $n | Add-Member -NotePropertyName $c -NotePropertyValue (New-Object PSObject) }
            $n = $n.$c
        }
        $maintenant = [string][int64](((Get-Date).ToUniversalTime() - [datetime]'1601-01-01').Ticks / 10)
        $page = ([System.Uri](Join-Path $Dossier 'app\index.html')).AbsoluteUri
        $change = $false
        foreach ($motif in "$page,*", 'file:///*,*') {
            $e = $n.PSObject.Properties[$motif]
            if (-not $e -or $e.Value.setting -ne 1) {
                if ($e) { $n.PSObject.Properties.Remove($motif) }
                $n | Add-Member -NotePropertyName $motif -NotePropertyValue ([pscustomobject]@{ last_modified = $maintenant; setting = 1 })
                $change = $true
            }
        }
        if ($change) {
            if (Test-Path $prefs) { Copy-Item $prefs "$prefs.astra-sauvegarde" -Force }
            [IO.File]::WriteAllText($prefs, (ConvertTo-Json $p -Depth 100 -Compress), (New-Object System.Text.UTF8Encoding($false)))
        }
    } catch { }
}

# 4. ouverture dans une fenêtre d'appli (sans barres de navigateur), profil propre à Astra PC
$navig = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
           "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
           "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") |
         Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
$url = ([System.Uri](Join-Path $Dossier 'app\index.html')).AbsoluteUri
# NOVA : démarré automatiquement s'il est installé et ne tourne pas
$nd = Join-Path $Dossier 'app\outils\nova-demarrer.ps1'
if (Test-Path $nd) { Start-Process "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$nd`"" }
# notifications de Windows (Snapchat, WhatsApp, Messenger…) lues pour l'espace Messages, tant qu'Astra PC est ouvert
$np = Join-Path $Dossier 'app\outils\notifs-pc.ps1'
if (Test-Path $np) { Start-Process "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$np`"" }

if ($navig) {
    Start-Process $navig -ArgumentList @("--app=`"$url`"", "--user-data-dir=`"$(Join-Path $Dossier 'profil')`"", '--window-size=1440,900', '--no-first-run', '--no-default-browser-check')
} else {
    Start-Process $url
}
