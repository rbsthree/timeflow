# Creates (or refreshes) a per-user Start menu shortcut that opens TimeFlow in its own window.
# Safe to run repeatedly. No admin rights needed. Does not touch your time data.
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'common.ps1')

try {
  $root = $TimeFlowRoot
  $iconFile = Join-Path $root 'assets\timeflow.ico'
  $launcher = Join-Path $PSScriptRoot 'launch-windows.ps1'
  if (-not (Test-Path -LiteralPath (Join-Path $root 'TimeFlow.html'))) { throw "TimeFlow.html was not found in $root" }
  if (-not (Get-TimeFlowBrowser)) { throw 'Microsoft Edge or Google Chrome is required, but neither was found.' }

  $shortcutPath = Join-Path ([Environment]::GetFolderPath('Programs')) 'TimeFlow.lnk'
  $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcutPath)
  $shortcut.TargetPath = Join-Path $PSHOME 'powershell.exe'
  $shortcut.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}"' -f $launcher
  $shortcut.WindowStyle = 7 # start minimized so no console window appears
  $shortcut.WorkingDirectory = $root
  $shortcut.IconLocation = "$iconFile,0"
  $shortcut.Description = 'TimeFlow - Work Time Tracker'
  $shortcut.Save()

  # Make the taskbar treat the pinned icon and the open window as one app.
  $linked = $false
  try {
    Add-Type -TypeDefinition (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'TaskbarId.cs') -Raw)
    $appId = [TaskbarId]::FromWindow('TimeFlow')
    if (-not $appId) {
      Write-Host 'Opening TimeFlow to finish setup...'
      Open-TimeFlow
      for ($i = 0; $i -lt 40 -and -not $appId; $i++) {
        Start-Sleep -Milliseconds 500
        $appId = [TaskbarId]::FromWindow('TimeFlow')
      }
    }
    if (-not $appId) { throw 'the TimeFlow window was not found' }
    [TaskbarId]::SetOnShortcut($shortcutPath, $appId)
    $linked = $true
  } catch {
    Write-Host "Note: the pinned icon may still open a second icon ($($_.Exception.Message))." -ForegroundColor Yellow
  }

  Write-Host 'TimeFlow is now in your apps.' -ForegroundColor Green
  Write-Host 'To pin it: open Start, search "TimeFlow", right-click it, and choose "Pin to taskbar".'
  if ($linked) { Write-Host 'Already pinned? Unpin the old TimeFlow icon first, then pin it again from Start.' }

  Write-Host 'Checking that automatic updates work (GitHub may ask you to sign in)...'
  $update = Update-TimeFlow -TimeoutSeconds 120 -AllowSignIn
  if ($update -eq 'ok') {
    Write-Host 'Automatic updates are on: TimeFlow gets the latest version each time you open it.' -ForegroundColor Green
  } else {
    Write-Host "Automatic updates are not working: $update." -ForegroundColor Yellow
    Write-Host 'TimeFlow still opens normally, and you can keep updating it by pulling.'
  }
  Write-Host 'Run this again only if you move this folder.'
} catch {
  Write-Host "Could not install TimeFlow: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
