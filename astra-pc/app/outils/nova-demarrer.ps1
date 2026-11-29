# Astra PC : démarre NOVA (espace de projets, http://localhost:3199) s'il ne tourne pas, et note le résultat pour Astra.
# Si NOVA n'arrive pas à démarrer, les dernières lignes de son journal s'affichent dans le widget NOVA.
$ErrorActionPreference = 'SilentlyContinue'
$Racine  = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$Donnees = Join-Path $Racine 'donnees'; New-Item -ItemType Directory $Donnees -Force | Out-Null
$Etat = Join-Path $Donnees 'nova-etat.js'; $Journal = Join-Path $Donnees 'nova.log'
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Ecrire($etat, $message, $lignes) {
    $o = [ordered]@{ etat = $etat; message = $message; t = (Get-Date).ToString('o'); journal = @($lignes) }
    [IO.File]::WriteAllText($Etat, 'window.ASTRA_NOVA_ETAT = ' + (ConvertTo-Json $o -Compress -Depth 3) + ';', $utf8)
}
function Ecoute { try { $c = New-Object Net.Sockets.TcpClient; $r = $c.BeginConnect('127.0.0.1', 3199, $null, $null); $ok = $r.AsyncWaitHandle.WaitOne(800) -and $c.Connected; $c.Close(); return $ok } catch { return $false } }

if (Ecoute) { Ecrire 'ok' 'NOVA tourne déjà.' @(); exit }
$dir = @("$env:USERPROFILE\NOVA\application", "$env:USERPROFILE\Desktop\NOVA\application", "$env:USERPROFILE\Documents\NOVA\application", "$env:USERPROFILE\NOVA") |
       Where-Object { Test-Path (Join-Path $_ 'package.json') } | Select-Object -First 1
if (-not $dir) { Ecrire 'absent' 'Dossier de NOVA introuvable (attendu : C:\Users\<vous>\NOVA\application).' @(); exit }
$node = (Get-Command node.exe).Source
if (-not $node) { $node = @("$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe", "$env:LOCALAPPDATA\Programs\nodejs\node.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1 }
if (-not $node) { Ecrire 'echec' 'Node.js n’est pas installé ou introuvable : NOVA en a besoin (nodejs.org).' @(); exit }
$pkg = Get-Content (Join-Path $dir 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
Ecrire 'demarrage' 'Démarrage de NOVA…' @()
Remove-Item $Journal -Force
if ($pkg.scripts.start) {
    $npm = Join-Path (Split-Path $node) 'npm.cmd'; if (-not (Test-Path $npm)) { $npm = 'npm.cmd' }
    Start-Process cmd.exe -WindowStyle Hidden -WorkingDirectory $dir -ArgumentList "/c `"`"$npm`" start > `"$Journal`" 2>&1`""
} else {
    $main = @($pkg.main, 'server.js', 'serveur.js', 'index.js', 'app.js') | Where-Object { $_ -and (Test-Path (Join-Path $dir $_)) } | Select-Object -First 1
    Start-Process cmd.exe -WindowStyle Hidden -WorkingDirectory $dir -ArgumentList "/c `"`"$node`" `"$main`" > `"$Journal`" 2>&1`""
}
for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 1; if (Ecoute) { Ecrire 'ok' 'NOVA a démarré.' @(); exit } }
$l = @(); if (Test-Path $Journal) { $l = Get-Content $Journal -Tail 25 -Encoding UTF8 }
Ecrire 'echec' 'NOVA n’a pas démarré en 30 secondes. Voici ce que NOVA a affiché :' $l
