# Astra PC : agent de rangement. Range les APK dans « APK projet » sur le bureau, vide le bureau des fichiers qui traînent,
# classe les vieux téléchargements, nettoie les fichiers temporaires. Chaque déplacement est noté et peut être annulé.
# Jamais touchés : dossiers de projets (Gradle, Git, Node, Visual Studio), raccourcis, fichiers ouverts depuis moins de 10 minutes,
# dossiers système et programmes. Aucun fichier personnel n'est supprimé : seuls les fichiers temporaires de Windows le sont.
param([ValidateSet('Apercu', 'Appliquer', 'Annuler', 'AutoOui', 'AutoNon')][string]$Mode = 'Apercu', [switch]$Auto)
$ErrorActionPreference = 'SilentlyContinue'
$Racine  = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$Donnees = Join-Path $Racine 'donnees'; New-Item -ItemType Directory $Donnees -Force | Out-Null
$Sortie  = Join-Path $Donnees 'rangement.js'
$Reglages = Join-Path $Donnees 'rangement-reglages.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$reg = @{ auto = $false; dernier = $null }
if (Test-Path $Reglages) { try { $r = Get-Content $Reglages -Raw -Encoding UTF8 | ConvertFrom-Json; $reg.auto = [bool]$r.auto; $reg.dernier = $r.dernier } catch { } }
function SauverReglages { [IO.File]::WriteAllText($Reglages, (ConvertTo-Json $reg), $utf8) }

$Verrou = Join-Path $Donnees 'rangement.en-cours'
if ((Test-Path $Verrou) -and ((Get-Date) - (Get-Item $Verrou).LastWriteTime).TotalMinutes -lt 15) { exit }
Set-Content $Verrou (Get-Date).ToString('o')

$Bureau = [Environment]::GetFolderPath('Desktop')
$Docs   = [Environment]::GetFolderPath('MyDocuments')
$Images = [Environment]::GetFolderPath('MyPictures'); $Videos = [Environment]::GetFolderPath('MyVideos'); $Musique = [Environment]::GetFolderPath('MyMusic')
$Telech = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path
if (-not $Telech) { $Telech = Join-Path $env:USERPROFILE 'Downloads' }
$ApkDir = Join-Path $Bureau 'APK projet'

$etat = [ordered]@{ mode = $Mode; auto = $reg.auto; etat = 'en cours'; debut = (Get-Date).ToString('o'); fin = $null
    stats = [ordered]@{ apk = 0; bureau = 0; telechargements = 0; doublons = 0; tempMo = 0; ignores = 0 }; actions = New-Object System.Collections.ArrayList
    dossiers = [ordered]@{ apk = $ApkDir; bureau = $Bureau; telechargements = $Telech }; annulable = $false }
function Ecrire {
    $etat.auto = $reg.auto
    $copie = [ordered]@{}; foreach ($k in $etat.Keys) { $copie[$k] = $etat[$k] }
    $copie.actions = @($etat.actions | Select-Object -Last 400)
    [IO.File]::WriteAllText($Sortie, 'window.ASTRA_RANGEMENT = ' + (ConvertTo-Json $copie -Depth 6 -Compress) + ';', $utf8)
}
function Noter($type, $cat, $de, $vers, $taille) {
    [void]$etat.actions.Add([ordered]@{ t = (Get-Date).ToString('o'); type = $type; cat = $cat; de = $de; vers = $vers; taille = $taille })
    if ($etat.actions.Count % 15 -eq 0) { Ecrire }
}

# réglages seuls
if ($Mode -in 'AutoOui', 'AutoNon') {
    $reg.auto = ($Mode -eq 'AutoOui'); SauverReglages
    if (Test-Path $Sortie) { $t = Get-Content $Sortie -Raw -Encoding UTF8; $t = $t -replace '"auto":(true|false)', ('"auto":' + $reg.auto.ToString().ToLower()); [IO.File]::WriteAllText($Sortie, $t, $utf8) }
    else { $etat.etat = 'pret'; Ecrire }
    Remove-Item $Verrou -Force; exit
}

# annuler le dernier rangement : chaque fichier revient à sa place d'origine (si la place est libre)
if ($Mode -eq 'Annuler') {
    $j = Get-ChildItem $Donnees -Filter 'rangement-journal-*.json' | Sort-Object Name | Select-Object -Last 1
    if ($j) {
        $liste = @(Get-Content $j.FullName -Raw -Encoding UTF8 | ConvertFrom-Json)
        [array]::Reverse($liste)
        foreach ($a in $liste) {
            if ((Test-Path -LiteralPath $a.vers) -and -not (Test-Path -LiteralPath $a.de)) {
                New-Item -ItemType Directory (Split-Path $a.de) -Force | Out-Null
                Move-Item -LiteralPath $a.vers -Destination $a.de
                Noter 'remis' $a.cat $a.vers $a.de $a.taille
            }
        }
        Rename-Item $j.FullName ($j.Name -replace '\.json$', '.annule')
    }
    $etat.etat = 'annule'; $etat.fin = (Get-Date).ToString('o'); Ecrire; Remove-Item $Verrou -Force; exit
}

$applique = ($Mode -eq 'Appliquer')
$journal = New-Object System.Collections.ArrayList

# dossiers de projets : on n'y touche jamais (vos builds, vos sources, l'appli Astra elle-même)
$projets = @{}
# un dossier de premier niveau (bureau, documents, téléchargements) qui contient un projet quelque part est protégé en entier
# (ex. « Astra apk » : le script de publication du téléphone y cherche ses APK)
$racinesProtegees = @()
foreach ($zone in $Bureau, $Docs, $Telech) {
    Get-ChildItem -LiteralPath $zone -Directory | ForEach-Object {
        $m = Get-ChildItem -LiteralPath $_.FullName -Recurse -Depth 4 -Force -Include 'gradlew', 'build.gradle', 'build.gradle.kts', 'settings.gradle', '.git', 'package.json', 'compiler-apk.ps1', '*.sln', 'pubspec.yaml', 'AndroidManifest.xml' | Select-Object -First 1
        if ($m) { $racinesProtegees += ($_.FullName.TrimEnd('\') + '\') }
    }
}
function EstProjet([string]$dir) {
    foreach ($r in $racinesProtegees) { if (($dir + '\').StartsWith($r, [StringComparison]::OrdinalIgnoreCase)) { return $true } }
    $d = $dir
    while ($d -and $d.Length -gt 3) {
        if ($projets.ContainsKey($d)) { return $projets[$d] }
        foreach ($m in 'gradlew', 'build.gradle', 'build.gradle.kts', 'settings.gradle', '.git', 'package.json', 'AndroidManifest.xml', 'pubspec.yaml') {
            if (Test-Path -LiteralPath (Join-Path $d $m)) { $projets[$dir] = $true; return $true }
        }
        if (Get-ChildItem -LiteralPath $d -Filter '*.sln' -File | Select-Object -First 1) { $projets[$dir] = $true; return $true }
        if ($d -eq $Bureau -or $d -eq $Docs -or $d -eq $Telech) { break }
        $d = Split-Path $d -Parent
    }
    $projets[$dir] = $false; return $false
}
function Libre([string]$cible) {
    if (-not (Test-Path -LiteralPath $cible)) { return $cible }
    $b = [IO.Path]::GetFileNameWithoutExtension($cible); $e = [IO.Path]::GetExtension($cible); $d = Split-Path $cible
    for ($i = 2; $i -lt 999; $i++) { $c = Join-Path $d "$b ($i)$e"; if (-not (Test-Path -LiteralPath $c)) { return $c } }
}
function Deplacer($f, [string]$dossier, [string]$cat) {
    $cible = Join-Path $dossier $f.Name
    if (Test-Path -LiteralPath $cible) {
        $autre = Get-Item -LiteralPath $cible
        if ($autre.Length -eq $f.Length -and (Get-FileHash -LiteralPath $cible).Hash -eq (Get-FileHash -LiteralPath $f.FullName).Hash) {
            $dossier = Join-Path $dossier 'Doublons'; $cat = $cat + ' · doublon'; $etat.stats.doublons++
            $cible = Join-Path $dossier $f.Name
        }
        $cible = Libre $cible
    }
    if ($applique) {
        New-Item -ItemType Directory $dossier -Force | Out-Null
        try { Move-Item -LiteralPath $f.FullName -Destination $cible -ErrorAction Stop } catch { $etat.stats.ignores++; Noter 'ignore' $cat $f.FullName 'fichier ouvert ou protégé' $f.Length; return $false }
        [void]$journal.Add([ordered]@{ de = $f.FullName; vers = $cible; cat = $cat; taille = $f.Length })
    }
    Noter $(if ($applique) { 'deplace' } else { 'prevu' }) $cat $f.FullName $cible $f.Length
    return $true
}
function Categorie($ext) {
    switch -regex ($ext.ToLower()) {
        '^\.(apk|xapk|apks|aab)$' { return 'APK' }
        '^\.(jpe?g|png|gif|webp|heic|bmp|tiff?|svg|raw|cr2|nef|psd)$' { return 'Images' }
        '^\.(mp4|mkv|avi|mov|wmv|webm|m4v|flv)$' { return 'Vidéos' }
        '^\.(mp3|wav|flac|aac|ogg|m4a|wma|opus)$' { return 'Musique' }
        '^\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|txt|rtf|csv|md|epub)$' { return 'Documents' }
        '^\.(zip|rar|7z|tar|gz|bz2|xz|iso)$' { return 'Archives' }
        '^\.(exe|msi|msix|appx|appxbundle|bat|cmd|ps1)$' { return 'Installateurs et scripts' }
        default { return 'Autres' }
    }
}
function DossierPour($cat, $base) {
    switch ($cat) {
        'APK' { return $ApkDir }
        'Images' { return (Join-Path $Images 'Rangé par Astra') }
        'Vidéos' { return (Join-Path $Videos 'Rangé par Astra') }
        'Musique' { return (Join-Path $Musique 'Rangé par Astra') }
        default { if ($base -eq 'telech') { return (Join-Path $Telech $cat) } else { return (Join-Path $Docs "Rangé par Astra\$cat") } }
    }
}
$recent = (Get-Date).AddMinutes(-10)
Noter 'etape' 'Départ' "Bureau, Documents, Téléchargements" $(if ($applique) { 'rangement' } else { 'aperçu, rien n’est déplacé' }) 0

# 1. tous les APK du bureau, des documents et des téléchargements → bureau\APK projet
Noter 'etape' 'APK' 'Recherche des APK' $ApkDir 0
Get-ChildItem -LiteralPath $Bureau, $Docs, $Telech -Recurse -File -Include *.apk, *.xapk, *.apks, *.aab |
    Where-Object { -not $_.FullName.StartsWith($ApkDir, [StringComparison]::OrdinalIgnoreCase) -and $_.LastWriteTime -lt $recent } | ForEach-Object {
        if (EstProjet $_.DirectoryName) { $etat.stats.ignores++; Noter 'protege' 'APK' $_.FullName 'dossier de projet, laissé en place' $_.Length; return }
        if (Deplacer $_ $ApkDir 'APK') { $etat.stats.apk++ }
    }

# 2. bureau : les fichiers qui traînent (les raccourcis et dossiers restent)
Noter 'etape' 'Bureau' 'Fichiers posés sur le bureau' $Bureau 0
Get-ChildItem -LiteralPath $Bureau -File | Where-Object { $_.Extension -notin '.lnk', '.url', '.ini' -and $_.Name -ne 'desktop.ini' -and $_.LastWriteTime -lt $recent } | ForEach-Object {
    $c = Categorie $_.Extension; if (Deplacer $_ (DossierPour $c 'bureau') $c) { $etat.stats.bureau++ }
}

# 3. téléchargements de plus de 7 jours : classés par type dans Téléchargements\<type>
Noter 'etape' 'Téléchargements' 'Fichiers de plus de 7 jours' $Telech 0
Get-ChildItem -LiteralPath $Telech -File | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) -and $_.Extension -notin '.crdownload', '.part', '.tmp', '.ini' } | ForEach-Object {
    $c = Categorie $_.Extension; if (Deplacer $_ (DossierPour $c 'telech') $c) { $etat.stats.telechargements++ }
}

# 4. fichiers temporaires de Windows de plus de 2 jours
Noter 'etape' 'Optimisation' 'Fichiers temporaires' $env:TEMP 0
$octets = 0
Get-ChildItem -LiteralPath $env:TEMP -Recurse -File -Force | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-2) -and $_.FullName -notmatch 'astra-pc' } | ForEach-Object {
    if ($applique) { try { $l = $_.Length; Remove-Item -LiteralPath $_.FullName -Force -ErrorAction Stop; $octets += $l } catch { } } else { $octets += $_.Length }
}
$etat.stats.tempMo = [math]::Round($octets / 1MB)
Noter $(if ($applique) { 'nettoye' } else { 'prevu' }) 'Optimisation' 'Fichiers temporaires' ("{0} Mo {1}" -f $etat.stats.tempMo, $(if ($applique) { 'libérés' } else { 'à libérer' })) $octets
if ($applique) { Get-ChildItem -LiteralPath $env:TEMP -Recurse -Directory -Force | Sort-Object { $_.FullName.Length } -Descending | Where-Object { -not (Get-ChildItem -LiteralPath $_.FullName -Force) } | Remove-Item -Force }

# 5. fin
if ($applique -and $journal.Count) {
    [IO.File]::WriteAllText((Join-Path $Donnees ('rangement-journal-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json')), (ConvertTo-Json @($journal) -Depth 4), $utf8)
    Get-ChildItem $Donnees -Filter 'rangement-journal-*' | Sort-Object Name -Descending | Select-Object -Skip 10 | Remove-Item -Force
}
$etat.annulable = [bool](Get-ChildItem $Donnees -Filter 'rangement-journal-*.json')
if ($applique) { $reg.dernier = (Get-Date).ToString('o'); SauverReglages }
$etat.etat = $(if ($applique) { 'fini' } else { 'apercu' }); $etat.fin = (Get-Date).ToString('o')
Noter 'etape' 'Terminé' $(if ($applique) { 'Rangement terminé' } else { 'Aperçu prêt' }) '' 0
Ecrire
Remove-Item $Verrou -Force
