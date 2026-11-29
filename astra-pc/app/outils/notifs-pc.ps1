# Astra PC : lit les notifications de Windows (Snapchat web, WhatsApp, Messenger, Instagram, Discord, Telegram…)
# dans la base locale de Windows (wpndatabase.db, en lecture seule) et les donne à Astra (donnees\notifs.js).
# Tourne tant qu'Astra PC est ouvert, puis s'arrête tout seul. Rien ne quitte le PC.
$ErrorActionPreference = 'SilentlyContinue'
$Racine  = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$Donnees = Join-Path $Racine 'donnees'; New-Item -ItemType Directory $Donnees -Force | Out-Null
$Sortie  = Join-Path $Donnees 'notifs.js'
$Verrou  = Join-Path $Donnees 'notifs.pid'
if (Test-Path $Verrou) { $ancien = [int](Get-Content $Verrou); if ($ancien -and (Get-Process -Id $ancien -ErrorAction SilentlyContinue)) { exit } }
Set-Content $Verrou $PID
$Base = Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\Notifications\wpndatabase.db'
$utf8 = New-Object System.Text.UTF8Encoding($false)

Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Collections.Generic;
public static class AstraSql {
  [DllImport("winsqlite3.dll")] static extern int sqlite3_open_v2(byte[] f, out IntPtr db, int flags, IntPtr vfs);
  [DllImport("winsqlite3.dll")] static extern int sqlite3_prepare16_v2(IntPtr db, [MarshalAs(UnmanagedType.LPWStr)] string sql, int n, out IntPtr st, IntPtr tail);
  [DllImport("winsqlite3.dll")] static extern int sqlite3_step(IntPtr st);
  [DllImport("winsqlite3.dll")] static extern long sqlite3_column_int64(IntPtr st, int i);
  [DllImport("winsqlite3.dll")] static extern IntPtr sqlite3_column_text16(IntPtr st, int i);
  [DllImport("winsqlite3.dll")] static extern IntPtr sqlite3_column_blob(IntPtr st, int i);
  [DllImport("winsqlite3.dll")] static extern int sqlite3_column_bytes(IntPtr st, int i);
  [DllImport("winsqlite3.dll")] static extern int sqlite3_finalize(IntPtr st);
  [DllImport("winsqlite3.dll")] static extern int sqlite3_close(IntPtr db);
  [DllImport("winsqlite3.dll")] static extern int sqlite3_busy_timeout(IntPtr db, int ms);
  public static List<object[]> Lire(string chemin, string sql) {
    var res = new List<object[]>(); IntPtr db;
    byte[] f = System.Text.Encoding.UTF8.GetBytes(chemin + "\0");
    if (sqlite3_open_v2(f, out db, 1, IntPtr.Zero) != 0) { sqlite3_close(db); throw new Exception("ouverture impossible"); }
    sqlite3_busy_timeout(db, 2000);
    IntPtr st;
    if (sqlite3_prepare16_v2(db, sql, -1, out st, IntPtr.Zero) != 0) { sqlite3_close(db); throw new Exception("requête impossible"); }
    while (sqlite3_step(st) == 100) {
      int n = sqlite3_column_bytes(st, 3); IntPtr p = sqlite3_column_blob(st, 3); byte[] b = new byte[n]; if (n > 0) Marshal.Copy(p, b, 0, n);
      res.Add(new object[] { sqlite3_column_int64(st, 0), Marshal.PtrToStringUni(sqlite3_column_text16(st, 1)), sqlite3_column_int64(st, 2), System.Text.Encoding.UTF8.GetString(b) });
    }
    sqlite3_finalize(st); sqlite3_close(db); return res;
  }
}
'@

$Requete = "SELECT n.Id, h.PrimaryId, n.ArrivalTime, n.Payload FROM Notification n JOIN NotificationHandler h ON h.RecordId = n.HandlerId WHERE n.Type = 'toast' ORDER BY n.ArrivalTime DESC LIMIT 80"
function Lire {
    # copie de la base (la vraie reste intacte et utilisée par Windows)
    $tmp = Join-Path $env:TEMP 'astra-pc-notifs'; New-Item -ItemType Directory $tmp -Force | Out-Null
    foreach ($s in '', '-wal', '-shm') { if (Test-Path "$Base$s") { Copy-Item "$Base$s" (Join-Path $tmp "wpn.db$s") -Force } elseif (Test-Path (Join-Path $tmp "wpn.db$s")) { Remove-Item (Join-Path $tmp "wpn.db$s") -Force } }
    $f = Join-Path $tmp 'wpn.db'; if (-not (Test-Path $f)) { $f = $Base }
    try { return [AstraSql]::Lire($f, $Requete) } catch { try { return [AstraSql]::Lire($Base, $Requete) } catch { return $null } }
}
function Appli($id, $site, $titre) {
    $x = ("$id $site $titre").ToLower()
    foreach ($c in @(@('snapchat', 'Snapchat'), @('whatsapp', 'WhatsApp'), @('messenger', 'Messenger'), @('facebook', 'Facebook'), @('instagram', 'Instagram'), @('discord', 'Discord'),
                     @('telegram', 'Telegram'), @('signal', 'Signal'), @('teams', 'Teams'), @('outlook', 'Outlook'), @('mail.google', 'Gmail'), @('gmail', 'Gmail'), @('x.com', 'X'), @('twitter', 'X'), @('tiktok', 'TikTok'), @('slack', 'Slack'), @('phonelink', 'Lien avec Windows'), @('yourphone', 'Lien avec Windows'))) {
        if ($x.Contains($c[0])) { return $c[1] }
    }
    if ($site) { return $site }
    return (($id -split '[!_.]')[0])
}
$dernier = ''; $vuEdge = Get-Date
while ($true) {
    $lignes = Lire
    if ($lignes) {
        $liste = foreach ($l in $lignes) {
            $xml = $null; try { $xml = [xml]$l[3] } catch { continue }
            $textes = @($xml.SelectNodes('//text') | Where-Object { -not $_.placement -or $_.placement -ne 'attribution' } | ForEach-Object { $_.InnerText })
            $site = ($xml.SelectNodes('//text') | Where-Object { $_.placement -eq 'attribution' } | Select-Object -First 1).InnerText
            if (-not $textes.Count) { continue }
            $titre = $textes[0]; $texte = ($textes | Select-Object -Skip 1) -join ' '
            if ("$titre $site" -match 'Astra PC') { continue }
            [ordered]@{ id = [string]$l[0]; app = (Appli $l[1] $site $titre); appId = $l[1]; site = $site; titre = $titre; texte = $texte
                        t = [DateTime]::FromFileTimeUtc([int64]$l[2]).ToString('o') }
        }
        $json = ConvertTo-Json @($liste) -Depth 4 -Compress
        if ($json -ne $dernier) {
            $dernier = $json
            [IO.File]::WriteAllText($Sortie, "window.ASTRA_NOTIFS = { maj: '" + (Get-Date).ToString('o') + "', liste: " + $(if ($liste) { $json } else { '[]' }) + " };", $utf8)
        }
    } elseif (-not (Test-Path $Sortie)) {
        [IO.File]::WriteAllText($Sortie, "window.ASTRA_NOTIFS = { maj: '" + (Get-Date).ToString('o') + "', erreur: 'lecture impossible', liste: [] };", $utf8)
    }
    Start-Sleep -Seconds 4
    # s'arrête quand la fenêtre d'Astra PC est fermée depuis 30 s
    if (((Get-Date) - $vuEdge).TotalSeconds -gt 20) {
        $ouvert = Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*$Racine\profil*" } | Select-Object -First 1
        if ($ouvert) { $vuEdge = Get-Date } elseif (((Get-Date) - $vuEdge).TotalSeconds -gt 50) { break }
    }
}
Remove-Item $Verrou -Force
