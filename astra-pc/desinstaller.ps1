# Astra PC : désinstallation (raccourcis + dossier, profil compris)
$Dest = Join-Path $env:LOCALAPPDATA 'Programs\Astra PC'
$r = Read-Host "Désinstaller Astra PC (vos données Astra PC sur ce PC seront effacées) ? (O/N)"
if ($r -notmatch '^[oOyY]') { return }
foreach ($l in @((Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Astra PC.lnk'),
                 (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Astra PC.lnk'),
                 (Join-Path ([Environment]::GetFolderPath('Startup')) 'Astra PC.lnk'))) { if (Test-Path $l) { Remove-Item $l -Force } }
Remove-Item 'HKCU:\Software\Classes\astrapc' -Recurse -Force -ErrorAction SilentlyContinue
Set-Location $env:TEMP
Remove-Item $Dest -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "Astra PC est désinstallé." -ForegroundColor Green
