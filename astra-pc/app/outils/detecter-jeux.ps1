# Astra PC : détection des jeux installés sur ce PC (Steam, Epic Games, GOG, Ubisoft Connect, EA app, Battle.net).
# Les fiches (description, genres, studio, date, note, images) viennent du magasin Steam ; elles sont gardées en cache.
# Résultat : <Astra PC>\donnees\jeux.js, lu par la page Jeux. Rien n'est envoyé ailleurs que vers store.steampowered.com.
$ErrorActionPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Racine  = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$Donnees = Join-Path $Racine 'donnees'
New-Item -ItemType Directory $Donnees -Force | Out-Null
$Sortie  = Join-Path $Donnees 'jeux.js'
$CacheF  = Join-Path $Donnees 'jeux-cache.json'
$Verrou  = Join-Path $Donnees 'detection.en-cours'
if ((Test-Path $Verrou) -and ((Get-Date) - (Get-Item $Verrou).LastWriteTime).TotalMinutes -lt 5) { exit }
Set-Content $Verrou (Get-Date).ToString('o')
$utf8 = New-Object System.Text.UTF8Encoding($false)

function LireJson($url) {
    try {
        $r = Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 12 -Headers @{ 'Accept-Language' = 'fr-FR,fr' }
        $ms = New-Object IO.MemoryStream; $r.RawContentStream.CopyTo($ms)
        return ($utf8.GetString($ms.ToArray()) | ConvertFrom-Json)
    } catch { return $null }
}
function Simple($s) { ($s -replace '[®™©:\-–—''’.,!?]', ' ' -replace '\s+', ' ').Trim().ToLower() }

# cache des fiches
$cache = @{}
if (Test-Path $CacheF) { try { (Get-Content $CacheF -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $cache[$_.Name] = $_.Value } } catch { } }

function Fiche($appid) {
    $k = "steam:$appid"
    if ($cache.ContainsKey($k)) { return $cache[$k] }
    $j = LireJson "https://store.steampowered.com/api/appdetails?appids=$appid&l=french&cc=fr"
    $d = $null; if ($j) { $d = $j."$appid".data }
    if (-not $d) { return $null }
    $f = [ordered]@{
        type = $d.type; nom = $d.name; resume = $d.short_description
        studios = @($d.developers); editeurs = @($d.publishers)
        genres = @($d.genres | ForEach-Object { $_.description })
        sortie = $d.release_date.date; note = $d.metacritic.score
        site = $d.website; captures = @($d.screenshots | Select-Object -First 6 | ForEach-Object { $_.path_full })
        fond = $d.background_raw; entete = $d.header_image
        multijoueur = [bool]($d.categories | Where-Object { $_.id -in 1, 9, 36, 38 })
        manette = [bool]($d.categories | Where-Object { $_.id -in 18, 28 })
    }
    $cache[$k] = $f; Start-Sleep -Milliseconds 350
    return $f
}
function Chercher($nom) {
    $k = 'nom:' + (Simple $nom)
    if ($cache.ContainsKey($k)) { return $cache[$k] }
    $id = $null
    $j = LireJson ("https://store.steampowered.com/api/storesearch/?l=french&cc=FR&term=" + [uri]::EscapeDataString($nom))
    if ($j -and $j.items) {
        $cible = Simple $nom
        $m = $j.items | Where-Object { (Simple $_.name) -eq $cible } | Select-Object -First 1
        if (-not $m) { $m = $j.items | Where-Object { (Simple $_.name).StartsWith($cible) -or $cible.StartsWith((Simple $_.name)) } | Select-Object -First 1 }
        if ($m) { $id = [string]$m.id }
    }
    $cache[$k] = $id
    return $id
}

$jeux = New-Object System.Collections.ArrayList
$exclus = 'Steamworks|Redistributable|Proton|Steam Linux Runtime|SteamVR|Soundtrack|Dedicated Server|SDK'
function Ajouter($j) {
    if ($j.nom -match $exclus) { return }
    if ($jeux | Where-Object { (Simple $_.nom) -eq (Simple $j.nom) }) { return }
    [void]$jeux.Add($j)
}
function Taille($dossier) { try { [math]::Round(((Get-ChildItem $dossier -Recurse -File -Force | Measure-Object Length -Sum).Sum) / 1GB, 1) } catch { $null } }

# --- Steam
$steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath
if (-not $steam) { $steam = (Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam').InstallPath }
if ($steam) {
    $steam = $steam -replace '/', '\'
    $biblios = @($steam)
    $vdf = Join-Path $steam 'steamapps\libraryfolders.vdf'
    if (Test-Path $vdf) { [regex]::Matches((Get-Content $vdf -Raw), '"path"\s+"([^"]+)"') | ForEach-Object { $biblios += ($_.Groups[1].Value -replace '\\\\', '\') } }
    foreach ($b in ($biblios | Select-Object -Unique)) {
        Get-ChildItem (Join-Path $b 'steamapps') -Filter 'appmanifest_*.acf' | ForEach-Object {
            $t = Get-Content $_.FullName -Raw
            $v = { param($c) $m = [regex]::Match($t, '"' + $c + '"\s+"([^"]*)"'); if ($m.Success) { $m.Groups[1].Value } }
            $id = & $v 'appid'; $nom = & $v 'name'
            if (-not $id -or -not $nom) { return }
            $f = Fiche $id
            if ($f -and $f.type -and $f.type -ne 'game') { return }
            $lp = [int64](& $v 'LastPlayed')
            Ajouter ([ordered]@{
                nom = $(if ($f -and $f.nom) { $f.nom } else { $nom }); source = 'Steam'; steam = $id
                lancer = "steam://rungameid/$id"; dossier = Join-Path $b ("steamapps\common\" + (& $v 'installdir'))
                taille = [math]::Round([int64](& $v 'SizeOnDisk') / 1GB, 1)
                joue = $(if ($lp -gt 0) { [DateTimeOffset]::FromUnixTimeSeconds($lp).LocalDateTime.ToString('o') } else { $null })
                fiche = $f
            })
        }
    }
}

# --- Epic Games
Get-ChildItem "$env:ProgramData\Epic\EpicGamesLauncher\Data\Manifests" -Filter '*.item' | ForEach-Object {
    try { $m = Get-Content $_.FullName -Raw -Encoding UTF8 | ConvertFrom-Json } catch { return }
    if ($m.bIsApplication -eq $false -or ($m.AppCategories -and -not ($m.AppCategories -contains 'games'))) { return }
    if ($m.MainGameAppName -and $m.MainGameAppName -ne $m.AppName) { return }   # extensions / DLC
    $id = Chercher $m.DisplayName; $f = $null; if ($id) { $f = Fiche $id }
    Ajouter ([ordered]@{ nom = $m.DisplayName; source = 'Epic Games'; steam = $id
        lancer = "com.epicgames.launcher://apps/$($m.CatalogNamespace)%3A$($m.CatalogItemId)%3A$($m.AppName)?action=launch&silent=true"
        dossier = $m.InstallLocation; taille = [math]::Round([int64]$m.InstallSize / 1GB, 1); joue = $null; fiche = $f })
}

# --- GOG
foreach ($cle in 'HKLM:\SOFTWARE\WOW6432Node\GOG.com\Games', 'HKLM:\SOFTWARE\GOG.com\Games') {
    Get-ChildItem $cle | ForEach-Object {
        $g = Get-ItemProperty $_.PSPath
        if (-not $g.gameName -or ($g.dependsOn)) { return }
        $id = Chercher $g.gameName; $f = $null; if ($id) { $f = Fiche $id }
        Ajouter ([ordered]@{ nom = $g.gameName; source = 'GOG'; steam = $id; lancer = "goggalaxy://openGameView/$($g.gameID)"
            dossier = $g.path; taille = Taille $g.path; joue = $null; fiche = $f })
    }
}

# --- Ubisoft Connect, EA app, Battle.net et autres : programmes installés dont l'éditeur est un lanceur de jeux
Get-ChildItem 'HKLM:\SOFTWARE\WOW6432Node\Ubisoft\Launcher\Installs' | ForEach-Object {
    $dir = (Get-ItemProperty $_.PSPath).InstallDir; if (-not $dir) { return }
    $nom = Split-Path ($dir.TrimEnd('/', '\')) -Leaf
    $id = Chercher $nom; $f = $null; if ($id) { $f = Fiche $id }
    Ajouter ([ordered]@{ nom = $(if ($f -and $f.nom) { $f.nom } else { $nom }); source = 'Ubisoft Connect'; steam = $id
        lancer = "uplay://launch/$($_.PSChildName)/0"; dossier = $dir; taille = $null; joue = $null; fiche = $f })
}
$desinst = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
Get-ItemProperty $desinst | Where-Object { $_.DisplayName -and $_.InstallLocation -and (
        ($_.Publisher -match 'Electronic Arts' -and $_.InstallLocation -match 'EA Games|Origin Games') -or
        ($_.Publisher -match 'Blizzard' -and $_.DisplayName -notmatch 'Battle\.net') -or
        ($_.Publisher -match 'Riot Games' -and $_.DisplayName -notmatch 'Riot Client')) } | ForEach-Object {
    $src = if ($_.Publisher -match 'Electronic Arts') { 'EA app' } elseif ($_.Publisher -match 'Blizzard') { 'Battle.net' } else { 'Riot' }
    $id = Chercher $_.DisplayName; $f = $null; if ($id) { $f = Fiche $id }
    Ajouter ([ordered]@{ nom = $_.DisplayName; source = $src; steam = $id; lancer = $null
        dossier = $_.InstallLocation; taille = $(if ($_.EstimatedSize) { [math]::Round($_.EstimatedSize / 1MB, 1) } else { $null }); joue = $null; fiche = $f })
}

# --- écriture
$cacheObj = [ordered]@{}; foreach ($k in $cache.Keys) { $cacheObj[$k] = $cache[$k] }
[IO.File]::WriteAllText($CacheF, (ConvertTo-Json $cacheObj -Depth 6), $utf8)
$res = [ordered]@{ maj = (Get-Date).ToString('o'); pc = $env:COMPUTERNAME; jeux = @($jeux | Sort-Object { $_.nom }) }
[IO.File]::WriteAllText($Sortie, 'window.ASTRA_JEUX = ' + (ConvertTo-Json $res -Depth 7 -Compress) + ';', $utf8)
Remove-Item $Verrou -Force
