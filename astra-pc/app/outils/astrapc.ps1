# Astra PC : reçoit les liens « astrapc:… » envoyés par l'appli (Windows les transmet ici) et lance l'outil demandé.
param([string]$Lien = '')
$ici = Split-Path -Parent $MyInvocation.MyCommand.Path
$ps = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
function Lancer($script, $args2) { Start-Process $ps -WindowStyle Hidden -ArgumentList ("-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $ici $script)`" $args2") }
switch -regex ($Lien.ToLower()) {
    '^astrapc:/*nova'            { Lancer 'nova-demarrer.ps1' '' }
    '^astrapc:/*jeux'            { Lancer 'detecter-jeux.ps1' '' }
    '^astrapc:/*ranger-apercu'   { Lancer 'ranger-pc.ps1' '-Mode Apercu' }
    '^astrapc:/*ranger-annuler'  { Lancer 'ranger-pc.ps1' '-Mode Annuler' }
    '^astrapc:/*ranger-auto-oui' { Lancer 'ranger-pc.ps1' '-Mode AutoOui' }
    '^astrapc:/*ranger-auto-non' { Lancer 'ranger-pc.ps1' '-Mode AutoNon' }
    '^astrapc:/*ranger'          { Lancer 'ranger-pc.ps1' '-Mode Appliquer' }
}
