# Astra 5.10 : or et graphite, accueil compact, moins de chauffe (+ correctif d'affichage 5.06 si besoin), compile, vérifie et publie v5.10.
# Usage (dans PowerShell, depuis le dossier du projet) :
#   powershell -ExecutionPolicy Bypass -File .\publier-5.10.ps1
# Options : -Racine <dossier du projet>   -SansTest (ne demande pas de vérifier l'appli avant de publier)
param(
    [string]$Racine = $(if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }),
    [switch]$SansTest
)
$ErrorActionPreference = 'Stop'
$Depot      = 'jessymelanie51600-ui/auralis-launcher'
$Version    = '5.10'
$Tag        = 'v5.10'
$CodeMin    = 2309   # versionCode de la 5.09 publiée
# Empreinte SHA-256 du certificat qui signe les 5.03 et 5.04 publiées (C=FR, O=Auralis, CN=Astra)
$CertAttendu = '6C5BAD4D5601CF04E1EBCD0B6FC622265CB1D3B9C9034E3848FE34B003325852'
$Exclus     = '\\(sauvegardes?|build|intermediates|node_modules|\.git|\.gradle|astra-5\.10-tmp)\\'
$Branche    = 'claude/determined-hypatia-67tv7f'   # branche où se trouve mise-a-jour-5.10
$Utf8       = New-Object System.Text.UTF8Encoding $false
$Debut      = Get-Date

function Etape($t) { Write-Host ""; Write-Host "=== $t ===" -ForegroundColor Cyan }
function Ok($t)    { Write-Host "  OK  $t" -ForegroundColor Green }
function Arreter($t)  { Write-Host ""; Write-Host "ARRÊT : $t" -ForegroundColor Red; exit 1 }
function Lire($p)  { [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8) }
function Ecrire($p, $t) { if ((Test-Path $p) -and ((Lire $p) -ceq $t)) { return }; [IO.File]::WriteAllText($p, $t, $Utf8) }
function Trouver($nom) {
    # cherche un outil Android : SDK habituel, PATH, puis sous le dossier du projet
    $sdks = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk") | Where-Object { $_ -and (Test-Path "$_\build-tools") }
    foreach ($s in $sdks) {
        $f = Get-ChildItem "$s\build-tools" -Directory | Sort-Object { try { [version]($_.Name -replace '[^0-9.].*$','') } catch { [version]'0.0' } } -Descending |
            ForEach-Object { Join-Path $_.FullName $nom } | Where-Object { Test-Path $_ } | Select-Object -First 1
        if ($f) { return $f }
    }
    $c = Get-Command $nom -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($c) { return $c.Source }
    $ici = Get-ChildItem -Path $Racine -Recurse -Depth 8 -Filter $nom -ErrorAction SilentlyContinue | Select-Object -First 1 | ForEach-Object FullName
    if ($ici) { return $ici }
    # emplacements habituels d'Android Studio et des SDK installés à la main
    foreach ($d in @("$env:LOCALAPPDATA\Android", "$env:ProgramFiles\Android", "${env:ProgramFiles(x86)}\Android", "C:\Android", "$env:USERPROFILE\AppData\Local\Android", "$env:USERPROFILE\Android")) {
        if ($d -and (Test-Path $d)) { $f = Get-ChildItem -Path $d -Recurse -Depth 6 -Filter $nom -ErrorAction SilentlyContinue | Select-Object -First 1 | ForEach-Object FullName; if ($f) { return $f } }
    }
    return $null
}
function TrouverJava {
    $c = Get-Command java -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { return $c.Source }
    foreach ($j in @("$env:JAVA_HOME\bin\java.exe", "$env:ProgramFiles\Android\Android Studio\jbr\bin\java.exe", "$env:ProgramFiles\Android\Android Studio\jre\bin\java.exe")) { if ($j -and (Test-Path $j)) { return $j } }
    return (Trouver 'java.exe')
}
function Choisir($liste, $quoi) {
    if ($liste.Count -eq 1) { return $liste[0] }
    Write-Host "Plusieurs $quoi trouvés :"
    for ($i = 0; $i -lt $liste.Count; $i++) { Write-Host "  [$($i+1)] $($liste[$i])" }
    $n = Read-Host "Numéro à utiliser"
    return $liste[[int]$n - 1]
}

# ---------------------------------------------------------------- 0. Repérage
Etape "Repérage du projet dans $Racine"
$compil = @(Get-ChildItem -Path $Racine -Recurse -Depth 5 -Filter 'compiler-apk.ps1' -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch $Exclus -and $_.Directory.Name -eq 'outils' } | ForEach-Object FullName)
if ($compil.Count -eq 0) { Arreter "outils\compiler-apk.ps1 introuvable sous $Racine. Relancez avec -Racine '<dossier du projet>'." }
$Compilateur = Choisir $compil 'scripts compiler-apk.ps1'
$Projet = Split-Path (Split-Path $Compilateur)
Ok "Script de compilation : $Compilateur"

$apps = @(Get-ChildItem -Path $Racine -Recurse -Depth 6 -Filter 'index.html' -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch $Exclus -and (Test-Path (Join-Path $_.DirectoryName 'js\tout.js')) -and (Test-Path (Join-Path $_.DirectoryName 'refonte.css')) } |
    ForEach-Object DirectoryName)
if ($apps.Count -eq 0) { Arreter "Dossier de l'appli (index.html + refonte.css + js\tout.js) introuvable sous $Racine." }
$apps = @($apps | Sort-Object { $_ -match '\\assets\\' })   # les copies extraites d'anciens APK en dernier
$App = Choisir $apps "dossiers d'appli (prenez celui du projet, pas une copie Astra-x.xx\assets)"
Ok "Dossier de l'appli : $App"

# ---------------------------------------------------------------- 1. Téléchargement de la mise à jour
Etape "Téléchargement de mise-a-jour-5.10"
$Tmp = Join-Path $env:TEMP 'astra-5.10-tmp'
if (Test-Path $Tmp) { Remove-Item $Tmp -Recurse -Force }
New-Item -ItemType Directory $Tmp | Out-Null
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Invoke-WebRequest "https://github.com/$Depot/archive/refs/heads/$Branche.zip" -OutFile (Join-Path $Tmp 'main.zip') -UseBasicParsing
Expand-Archive (Join-Path $Tmp 'main.zip') -DestinationPath $Tmp
$MajRacine = Get-ChildItem $Tmp -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'mise-a-jour-5.10') } | Select-Object -First 1
if (-not $MajRacine) { Arreter "mise-a-jour-5.10 absent de la branche $Branche." }
$Maj = Join-Path $MajRacine.FullName 'mise-a-jour-5.10'
$F   = Join-Path $Maj 'fichiers'
$Css = 'astra-finitions','astra-graphite','astra-ambiances','astra-lien','astra-compact','astra-epure'
$Js  = 'astra-finitions','astra-ambiances','astra-lien','astra-compact','astra-epure','astra-bienvenue'
$Css505 = 'astra-finitions','astra-graphite','astra-ambiances','astra-lien'
$Js505  = 'astra-finitions','astra-ambiances','astra-lien'
foreach ($c in $Css) { if (-not (Test-Path "$F\$c.css")) { Arreter "Fichier manquant dans la mise à jour : $c.css" } }
foreach ($j in $Js)  { if (-not (Test-Path "$F\js\$j.js")) { Arreter "Fichier manquant dans la mise à jour : js\$j.js" } }
if (-not (Test-Path "$F\version.json")) { Arreter "version.json manquant dans la mise à jour." }
if (-not (Test-Path "$Maj\natif\AstraWeb.java")) { Arreter "natif\AstraWeb.java manquant dans la mise à jour." }
Ok "Fichiers 5.10 (or et graphite, compact, anti-chauffe), version.json et correctif natif récupérés"

# ---------------------------------------------------------------- 2. Sauvegarde puis application
Etape "Sauvegarde de l'appli"
# nom de sauvegarde propre à chaque dossier d'appli (ex. astra-app), pour ne jamais confondre deux dossiers
$Marque = ((Split-Path (Split-Path $App) -Leaf) + '-' + (Split-Path $App -Leaf)) -replace '[^A-Za-z0-9._-]', '_'
$dejaSauv = Get-ChildItem (Join-Path $Racine 'sauvegardes') -Directory -Filter "appli-avant-5.10-$Marque-*" -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -First 1
if ($dejaSauv) {
    $Sauv = $dejaSauv.FullName
    Ok "Sauvegarde déjà faite lors d'un premier passage : $Sauv"
} else {
    $Sauv = Join-Path $Racine ("sauvegardes\appli-avant-5.10-$Marque-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
    New-Item -ItemType Directory -Force (Split-Path $Sauv) | Out-Null
    Copy-Item $App $Sauv -Recurse
    Ok "Copie : $Sauv"
}

Etape "Application de la 5.10"
foreach ($c in $Css505) { if (-not (Test-Path (Join-Path $App "$c.css"))) { Arreter "$c.css absent de l'appli : la 5.05 n'est pas appliquée dans ce dossier. Lancez d'abord publier-5.05.ps1 (ou choisissez le bon dossier)." } }
foreach ($c in $Css) { Copy-Item "$F\$c.css" (Join-Path $App "$c.css") -Force }
foreach ($j in $Js)  { Copy-Item "$F\js\$j.js" (Join-Path $App "js\$j.js") -Force }
Copy-Item "$F\js\snap-refonte.js" (Join-Path $App 'js\snap-refonte.js') -Force
Copy-Item "$F\version.json" (Join-Path $App 'version.json') -Force
Ok "Fichiers 5.10 copiés (6 feuilles de style, 7 scripts, version.json)"

# sw.js : on ne change que VERSION et la liste FICHIERS du fichier local
$swP = Join-Path $App 'sw.js'
$sw = Lire $swP
if ($sw -notmatch "const VERSION = '[^']*';") { Arreter "sw.js : ligne const VERSION introuvable." }
$sw = [regex]::Replace($sw, "const VERSION = '[^']*';", "const VERSION = '$Version';")
$m = [regex]::Match($sw, "const FICHIERS = \[(.*?)\];")
if (-not $m.Success) { Arreter "sw.js : liste FICHIERS introuvable." }
$liste = New-Object System.Collections.Generic.List[string]
[regex]::Matches($m.Groups[1].Value, "'([^']*)'") | ForEach-Object { $liste.Add($_.Groups[1].Value) }
foreach ($x in (($Css | ForEach-Object { "$_.css" }) + ($Js | ForEach-Object { "js/$_.js" }))) { if (-not $liste.Contains($x)) { $liste.Add($x) } }
$nouv = "const FICHIERS = [" + (($liste | ForEach-Object { "'$_'" }) -join ', ') + "];"
$sw = $sw.Substring(0, $m.Index) + $nouv + $sw.Substring($m.Index + $m.Length)
Ecrire $swP $sw
Ok "sw.js : VERSION = '$Version', FICHIERS = $($liste.Count) fichiers"

# index.html : la 5.05 doit être reliée ; on ajoute astra-compact (css après astra-lien.css, js après js/astra-lien.js)
$ixP = Join-Path $App 'index.html'
$h = Lire $ixP
$manquants = New-Object System.Collections.Generic.List[string]
foreach ($c in $Css505) { if (-not $h.Contains("href=`"$c.css`"")) { $manquants.Add("$c.css") } }
foreach ($j in $Js505)  { if (-not $h.Contains("src=`"js/$j.js`"")) { $manquants.Add("js/$j.js") } }
if ($manquants.Count -gt 0) { Arreter "index.html ne relie pas : $($manquants -join ', '). La 5.05 n'est pas appliquée dans ce dossier." }
$nl = if ($h.Contains("`r`n")) { "`r`n" } else { "`n" }
$apresL = 'astra-lien.css'; $apresS = 'js/astra-lien.js'
foreach ($n in 'astra-compact', 'astra-epure') {
    if (-not $h.Contains("href=`"$n.css`"")) {
        $m = [regex]::Match($h, '<link[^>]*href="' + [regex]::Escape($apresL) + '"[^>]*>'); if (-not $m.Success) { Arreter "index.html : ligne $apresL introuvable." }
        $h = $h.Insert($m.Index + $m.Length, $nl + "<link rel=`"stylesheet`" href=`"$n.css`">")
    }
    if (-not $h.Contains("src=`"js/$n.js`"")) {
        $m = [regex]::Match($h, '<script[^>]*src="' + [regex]::Escape($apresS) + '"[^>]*></script>'); if (-not $m.Success) { Arreter "index.html : ligne $apresS introuvable." }
        $h = $h.Insert($m.Index + $m.Length, $nl + "<script src=`"js/$n.js`"></script>")
    }
    $apresL = "$n.css"; $apresS = "js/$n.js"
}
if (-not $h.Contains('src="js/astra-bienvenue.js"')) {
    $m = [regex]::Match($h, '<script[^>]*src="js/astra-epure\.js"[^>]*></script>'); if (-not $m.Success) { Arreter "index.html : ligne js/astra-epure.js introuvable." }
    $h = $h.Insert($m.Index + $m.Length, $nl + '<script src="js/astra-bienvenue.js"></script>')
}
Ecrire $ixP $h
Ok "index.html : astra-compact et astra-epure (css et js) reliés"

# build.gradle (astra-natif) : la tâche preparerWeb ne copie dans l'APK qu'une liste fixe de fichiers web.
# On y ajoute les fichiers 5.05, sinon ils ne sont pas embarqués.
$gradle = Get-ChildItem -Path $Racine -Recurse -Depth 4 -Filter 'build.gradle' -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch $Exclus -and (Select-String -Path $_.FullName -Pattern 'preparerWeb' -Quiet) } | Select-Object -First 1
if (-not $gradle) { Arreter "build.gradle contenant la tâche preparerWeb introuvable (astra-natif\app\build.gradle)." }
$g = Lire $gradle.FullName
if (-not $g.Contains("'js/astra-lien.js'")) { Arreter "build.gradle : les fichiers 5.05 ne sont pas dans la liste copiée dans l'APK. Lancez d'abord publier-5.05.ps1." }
if (-not $g.Contains("'js/astra-bienvenue.js'")) {
    $sg = Join-Path $Racine 'sauvegardes\build.gradle-avant-5.10'
    if (-not (Test-Path $sg)) { New-Item -ItemType Directory -Force (Split-Path $sg) | Out-Null; Copy-Item $gradle.FullName $sg }
    $g = $g.Replace("'js/astra-lien.js','astra-compact.css','js/astra-compact.js'", "'js/astra-lien.js'").Replace("'js/astra-lien.js','astra-compact.css','js/astra-compact.js','astra-epure.css','js/astra-epure.js'", "'js/astra-lien.js'").Replace("'js/astra-lien.js'", "'js/astra-lien.js','astra-compact.css','js/astra-compact.js','astra-epure.css','js/astra-epure.js','js/astra-bienvenue.js'")
    Ecrire $gradle.FullName $g
    Ok "build.gradle : astra-compact et astra-epure ajoutés à la liste copiée dans l'APK (sauvegarde : $sg)"
} else { Ok "build.gradle : les fichiers 5.10 sont déjà dans la liste" }

# correctif natif : l'activité qui charge https://hub.auralis.app appelle AstraWeb.preparer(this) juste après super.onCreate
Etape "Correctif natif : service worker servi depuis l'APK"
$Natif = Split-Path (Split-Path $gradle.FullName)          # astra-natif
$sources = @(Get-ChildItem -Path (Split-Path $gradle.FullName) -Recurse -Include *.java, *.kt -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch $Exclus -and $_.FullName -match '\\src\\main\\' } |
    Where-Object { $s = Lire $_.FullName; $s.Contains('hub.auralis.app') -and $s -match 'super\.onCreate\s*\(' })
if ($sources.Count -eq 0) { Arreter "Aucune activité (.java ou .kt) contenant « hub.auralis.app » et « super.onCreate » sous $(Split-Path $gradle.FullName). Rien n'a été modifié." }
foreach ($src in $sources) {
    $s = Lire $src.FullName
    $pm = [regex]::Match($s, '(?m)^\s*package\s+([A-Za-z0-9_.]+)\s*;?')
    if (-not $pm.Success) { Arreter "Ligne « package » introuvable dans $($src.FullName)." }
    $paquet = $pm.Groups[1].Value
    $racineSrc = $src.FullName.Substring(0, $src.FullName.IndexOf('\src\main\') + 10)
    $dest = Join-Path $racineSrc ("java\" + ($paquet -replace '\.', '\') + "\AstraWeb.java")
    New-Item -ItemType Directory -Force (Split-Path $dest) | Out-Null
    Ecrire $dest ((Lire "$Maj\natif\AstraWeb.java").Replace('__PAQUET__', $paquet))
    Ok "AstraWeb.java ajouté : $dest"
    if ($s.Contains('AstraWeb.preparer(')) { Ok "$($src.Name) appelle déjà AstraWeb.preparer"; continue }
    $sv = Join-Path $Racine ("sauvegardes\" + $src.Name + "-avant-5.06")
    if (-not (Test-Path $sv)) { New-Item -ItemType Directory -Force (Split-Path $sv) | Out-Null; Copy-Item $src.FullName $sv }
    $kt = $src.Extension -eq '.kt'
    $appel = if ($kt) { ' try { AstraWeb.preparer(this) } catch (e: Throwable) { }' } else { ' try { AstraWeb.preparer(this); } catch (Throwable t) { }' }
    $m = [regex]::Match($s, 'super\.onCreate\s*\([^)]*\)\s*;?')
    $s = $s.Insert($m.Index + $m.Length, $appel)
    Ecrire $src.FullName $s
    Ok "$($src.Name) : AstraWeb.preparer(this) ajouté après super.onCreate (sauvegarde : $sv)"
}
# le code natif a changé : on date build.gradle de maintenant pour que la recompilation soit bien faite
(Get-Item $gradle.FullName).LastWriteTime = Get-Date

# ---------------------------------------------------------------- 3. Compilation
$dernierFichier = (Get-ChildItem $App -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1).LastWriteTime
$dg = (Get-Item $gradle.FullName).LastWriteTime   # date relue : build.gradle a pu être modifié juste avant
if ($dg -gt $dernierFichier) { $dernierFichier = $dg }
$apkPret = Get-ChildItem -Path $Racine -Recurse -Filter 'Astra*5.10*.apk' -ErrorAction SilentlyContinue |
    Where-Object { $_.Length -gt 200KB -and $_.FullName -notmatch '\\sauvegardes?\\' -and $_.LastWriteTime -gt $dernierFichier } |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($apkPret) {
    Etape "Compilation"
    Ok "Déjà compilé après les dernières modifications : $($apkPret.FullName) (on ne recompile pas)"
    $depuis = $apkPret.LastWriteTime.AddSeconds(-1)
} else {
    Etape "Compilation : compiler-apk.ps1 -Version $Version"
    Write-Host "  (si le mot de passe de la clé est demandé, tapez-le ici, dans cette fenêtre)" -ForegroundColor Yellow
    $depuis = Get-Date
    Push-Location $Projet
    try { & $Compilateur -Version $Version } finally { Pop-Location }
}

# le vrai APK : Astra-<version>.apk produit par compiler-apk.ps1 (sa date peut être ancienne : la copie garde la date d'origine) ;
# à défaut, l'APK le plus récent de taille réelle. Son contenu est vérifié juste après (fichiers et version.json 5.05).
$apk = Get-ChildItem -Path $Racine -Recurse -Depth 3 -Filter "Astra-$Version.apk" -ErrorAction SilentlyContinue |
    Where-Object { $_.Length -gt 200KB -and $_.FullName -notmatch '\\(sauvegardes?|intermediates)\\' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $apk) {
    $apk = Get-ChildItem -Path $Racine -Recurse -Filter '*.apk' -ErrorAction SilentlyContinue |
        Where-Object { $_.Length -gt 200KB -and $_.FullName -notmatch '\\(sauvegardes?|intermediates)\\' } |
        Sort-Object @{ e = { $_.Name -notlike 'Astra*' } }, @{ e = 'LastWriteTime'; Descending = $true } | Select-Object -First 1
}
if (-not $apk) { Arreter "Aucun APK Astra-$Version.apk trouvé après la compilation." }
$TailleApk = $apk.Length
$Apk = $apk.FullName
Ok "APK : $Apk ($TailleApk octets)"

# ---------------------------------------------------------------- 4. Vérifications
Etape "Vérification de l'APK"
$apksigner = Trouver 'apksigner.bat'
$aapt = @((Trouver 'aapt2.exe'), (Trouver 'aapt.exe')) | Where-Object { $_ }

# contenu : la 5.05 est bien embarquée
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($Apk)
try {
    $noms = $zip.Entries | ForEach-Object FullName
    $manque = @(($Js | ForEach-Object { "js/$_.js" }) + ($Css | ForEach-Object { "$_.css" }) | Where-Object { $n = $_; -not ($noms | Where-Object { $_ -like "assets/*/$n" -or $_ -eq "assets/$n" }) })
    if ($manque.Count) {
        $tj = $zip.Entries | Where-Object { $_.FullName -like 'assets/*js/tout.js' } | Select-Object -First 1
        $tout = ''
        if ($tj) { $sr = New-Object IO.StreamReader($tj.Open(), [Text.Encoding]::UTF8); $tout = $sr.ReadToEnd(); $sr.Close() }
        $integres = @($manque | Where-Object { $_ -like 'js/*' -and $tout -and ((Lire (Join-Path $App ($_ -replace '/', '\'))) -split "`n" | Where-Object { $_.Trim().Length -gt 50 } | Select-Object -Skip 3 -First 1 | ForEach-Object { $tout.Contains($_.Trim()) }) })
        Write-Host "  Fichiers de l'APK (assets) :" ; $noms | Where-Object { $_ -like 'assets/*' -and $_ -notlike 'assets/*/icones/*' } | ForEach-Object { Write-Host "    $_" }
        Arreter "L'APK $Apk ne contient pas séparément : $($manque -join ', ').`n  Dont intégrés dans tout.js : $(if ($integres.Count) { $integres -join ', ' } else { 'aucun' })."
    }
    $vj = $zip.Entries | Where-Object { $_.FullName -like 'assets/*version.json' } | Select-Object -First 1
    if ($vj) { $sr = New-Object IO.StreamReader($vj.Open(), [Text.Encoding]::UTF8); $vtxt = $sr.ReadToEnd(); $sr.Close(); if ($vtxt -notmatch '"version"\s*:\s*"5\.10"') { Arreter "version.json dans l'APK n'indique pas 5.10." } }
    # le correctif natif est compilé : la classe AstraWeb est dans le code de l'APK
    $dexOk = $false
    foreach ($d in ($zip.Entries | Where-Object { $_.FullName -match '^classes\d*\.dex$' })) {
        $ms = New-Object IO.MemoryStream; $st = $d.Open(); $st.CopyTo($ms); $st.Close()
        if ([Text.Encoding]::ASCII.GetString($ms.ToArray()).Contains('astra_web')) { $dexOk = $true; break }
    }
    if (-not $dexOk) { Arreter "Le correctif natif (AstraWeb) n'est pas dans l'APK : la compilation n'a pas pris le code Java. Rien n'a été publié." }
} finally { $zip.Dispose() }
Ok "Fichiers 5.05 et 5.10, version.json 5.10 et correctif natif AstraWeb présents dans l'APK"

# versionName / versionCode
$vCode = $null; $vName = $null
foreach ($outil in $aapt) {
    if ($outil) {
        $l = (& $outil dump badging $Apk 2>$null | Select-String '^package:' | Select-Object -First 1)
        if ($l) { $vCode = [int]([regex]::Match($l, "versionCode='(\d+)'").Groups[1].Value); $vName = [regex]::Match($l, "versionName='([^']*)'").Groups[1].Value; break }
    }
}
if (-not $vCode) {
    $mj = Get-ChildItem -Path $Racine -Recurse -Filter 'mise-a-jour.json' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt $Debut } | Select-Object -First 1
    if ($mj) { $o = Lire $mj.FullName | ConvertFrom-Json; $vCode = [int]$o.versionCode; $vName = $o.versionName; Write-Host "  (versionCode lu dans $($mj.FullName))" }
}
if (-not $vCode) { $vCode = [int](Read-Host "versionCode introuvable automatiquement (aapt absent). Tapez le versionCode affiché par la compilation"); $vName = $Version }
if ($vName -ne $Version) { Arreter "versionName = '$vName' (attendu $Version)." }
if ($vCode -le $CodeMin) { Arreter "versionCode = $vCode, pas supérieur à $CodeMin : le téléphone ne proposerait pas la mise à jour." }
Ok "versionName $vName, versionCode $vCode"

# signature
$empreinte = $null; $sujet = ''
$apksignerJar = if (-not $apksigner) { Trouver 'apksigner.jar' } else { $null }
$java = TrouverJava
if ($apksigner -or ($apksignerJar -and $java)) {
    $out = if ($apksigner) { & $apksigner verify --print-certs $Apk 2>&1 | Out-String } else { & $java -jar $apksignerJar verify --print-certs $Apk 2>&1 | Out-String }
    if ($LASTEXITCODE -ne 0) { Arreter "apksigner : signature invalide.`n$out" }
    $empreinte = [regex]::Match($out, 'certificate SHA-256 digest:\s*([0-9a-fA-F]+)').Groups[1].Value
    $sujet = [regex]::Match($out, 'certificate DN:\s*(.+)').Groups[1].Value.Trim()
}
if (-not $empreinte) {
    $kt = @((Get-Command keytool -ErrorAction SilentlyContinue | ForEach-Object Source), "$env:JAVA_HOME\bin\keytool.exe", "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe", $(if ($java) { Join-Path (Split-Path $java) 'keytool.exe' })) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
    if (-not $kt) { Arreter "Ni apksigner ni keytool trouvés : impossible de vérifier la signature, publication annulée. Relancez avec : powershell -ExecutionPolicy Bypass -File .\publier-5.10.ps1 -Racine '$Racine' après avoir ouvert Android Studio une fois." }
    $out = & $kt -printcert -jarfile $Apk 2>&1 | Out-String
    $empreinte = [regex]::Match($out, 'SHA256:\s*([0-9A-Fa-f:]+)').Groups[1].Value
    $sujet = [regex]::Match($out, 'Owner:\s*(.+)').Groups[1].Value.Trim()
}
$empreinte = ($empreinte -replace ':', '').ToUpper()
if ($empreinte -ne $CertAttendu) {
    Arreter "L'APK n'est PAS signé par le même certificat que la 5.03.`n  attendu : $CertAttendu (CN=Astra, O=Auralis, C=FR)`n  obtenu  : $empreinte $sujet`nLe téléphone refuserait la mise à jour. Rien n'a été publié."
}
Ok "Signé par le même certificat que la 5.03 : $sujet"
Ok "SHA-256 du certificat : $empreinte"

# ---------------------------------------------------------------- 5. Test
if (-not $SansTest) {
    Etape "Test avant publication"
    $adb = @((Get-Command adb -ErrorAction SilentlyContinue | ForEach-Object Source), "$env:ANDROID_HOME\platform-tools\adb.exe", "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe") | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
    $tel = $false
    if ($adb) { $tel = [bool]((& $adb devices) | Select-String "`tdevice$") }
    if ($tel) {
        Write-Host "  Téléphone détecté : installation de l'APK..."
        & $adb install -r $Apk
        $n = Read-Host "  Nettoyer et optimiser le téléphone maintenant (caches de toutes les applis + optimisation Android) ? (O/N)"
        if ($n -match '^[oOyY]') {
            Write-Host "  Vidage des caches des applis..."
            & $adb shell pm trim-caches 999G
            Write-Host "  Optimisation des applis (peut prendre quelques minutes)..."
            & $adb shell cmd package bg-dexopt-job
            Ok "Téléphone nettoyé et optimisé"
        }
    } else {
        Write-Host "  Pas de téléphone branché (USB + débogage) : ouverture de l'appli dans le navigateur."
        Start-Process (Join-Path $App 'index.html')
    }
    Write-Host "  Vérifiez sur le téléphone : accueil clair or et graphite, compact, Astra dorée dans le dock ; glisser en bas n'ouvre plus les applis." -ForegroundColor Yellow
    $r = Read-Host "  Tout est bon, je publie ? (O/N)"
    if ($r -notmatch '^[oOyY]') { Arreter "Publication annulée à votre demande. L'APK est prêt : $Apk" }
}

# ---------------------------------------------------------------- 6. Publication
Etape "Publication de la release $Tag"
$api = "https://api.github.com/repos/$Depot/releases/tags/$Tag"
$existe = $null
try { $existe = Invoke-RestMethod $api -UseBasicParsing } catch { }
$Lien = "https://github.com/$Depot/releases/tag/$Tag"
if ($existe) {
    Ok "La release $Tag est déjà en ligne (publiée par compiler-apk.ps1) : $Lien"
    $existe.assets | ForEach-Object { Write-Host "    - $($_.name) ($($_.size) octets)" }
} else {
    $Pub = Join-Path $Tmp 'publication'; New-Item -ItemType Directory $Pub | Out-Null
    Copy-Item $Apk (Join-Path $Pub 'Astra.apk')
    $vjs = Lire "$F\version.json" | ConvertFrom-Json
    $info = [ordered]@{
        versionCode = $vCode
        versionName = $Version
        version     = $Version
        notes       = ($vjs.notes -join ' | ')
        apk         = "https://github.com/$Depot/releases/download/$Tag/Astra.apk"
        taille      = (Get-Item $Apk).Length
        sha256      = (Get-FileHash $Apk -Algorithm SHA256).Hash.ToLower()
        date        = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
    }
    Ecrire (Join-Path $Pub 'mise-a-jour.json') ($info | ConvertTo-Json)
    $notes = (Lire "$Maj\NOTES-DE-VERSION-5.10.md") -split "`r?`n" | Where-Object { $_ -notmatch '^APK\s*:' }
    Ecrire (Join-Path $Pub 'notes.md') (($notes -join "`n").Trim() + "`n")
    Ok "mise-a-jour.json prêt (taille $($info.taille), sha256 $($info.sha256))"

    $gh = Get-Command gh -ErrorAction SilentlyContinue
    $connecte = $false
    if ($gh) { & gh auth status *> $null; $connecte = ($LASTEXITCODE -eq 0) }
    if ($connecte) {
        & gh release create $Tag (Join-Path $Pub 'Astra.apk') (Join-Path $Pub 'mise-a-jour.json') --repo $Depot --target main --title "Astra $Version" --notes-file (Join-Path $Pub 'notes.md') --latest
        if ($LASTEXITCODE -ne 0) { Arreter "gh release create a échoué. Les fichiers sont dans $Pub." }
        # GitHub met parfois quelques secondes à afficher la nouvelle release : on réessaie au lieu d'échouer
        $rel = $null
        foreach ($essai in 1..10) { Start-Sleep 3; try { $rel = Invoke-RestMethod $api -UseBasicParsing; break } catch { } }
        if ($rel) {
            Ok "Release en ligne : $($rel.html_url)"
            $rel.assets | ForEach-Object { Write-Host "    - $($_.name) ($($_.size) octets)" }
        } else { Ok "Release créée par gh ; GitHub ne l'affiche pas encore. Vérifiez : $Lien" }
    } else {
        Write-Host "  gh n'est pas installé ou pas connecté. Publication manuelle :" -ForegroundColor Yellow
        Write-Host "   1. La page « nouvelle release » s'ouvre : Tag = $Tag, titre = Astra $Version"
        Write-Host "   2. Collez le texte de $Pub\notes.md"
        Write-Host "   3. Glissez Astra.apk et mise-a-jour.json depuis $Pub"
        Write-Host "   4. Cochez « Set as the latest release » puis « Publish release »"
        Start-Process "https://github.com/$Depot/releases/new?tag=$Tag&target=main&title=Astra%20$Version"
        Start-Process explorer.exe $Pub
        Write-Host "  (ou installez gh : winget install GitHub.cli ; gh auth login ; puis relancez ce script)"
    }
}

# ---------------------------------------------------------------- 7. Résumé
Etape "Résumé"
Write-Host "  APK              : $Apk"
Write-Host "  versionCode      : $vCode (versionName $Version)"
Write-Host "  Certificat       : $sujet"
Write-Host "  Empreinte SHA-256: $empreinte"
Write-Host "  Release          : $Lien"
Write-Host "  Sauvegarde       : $Sauv"
Write-Host "  Reste à vérifier sur le téléphone : vraies notifications et conversations, micro (plus de bip), appels, GPS, Ne pas déranger." -ForegroundColor Yellow
