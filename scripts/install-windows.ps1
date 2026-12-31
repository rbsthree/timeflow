# Creates (or refreshes) a per-user Start menu shortcut that opens TimeFlow in its own window.
# Safe to run repeatedly. No admin rights needed. Does not touch your time data.
$ErrorActionPreference = 'Stop'

try {
  $root = Split-Path -Parent $PSScriptRoot
  $appFile = Join-Path $root 'TimeFlow.html'
  $iconFile = Join-Path $root 'assets\timeflow.ico'
  if (-not (Test-Path -LiteralPath $appFile)) { throw "TimeFlow.html was not found in $root" }

  # Edge first, matching Open-TimeFlow-Windows.bat: time data is stored per browser.
  $browser = $null
  foreach ($relative in 'Microsoft\Edge\Application\msedge.exe', 'Google\Chrome\Application\chrome.exe') {
    foreach ($base in ${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA) {
      if (-not $browser -and $base) {
        $candidate = Join-Path $base $relative
        if (Test-Path -LiteralPath $candidate) { $browser = $candidate }
      }
    }
  }
  if (-not $browser) { throw 'Microsoft Edge or Google Chrome is required, but neither was found.' }

  $shortcutPath = Join-Path ([Environment]::GetFolderPath('Programs')) 'TimeFlow.lnk'
  $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcutPath)
  $shortcut.TargetPath = $browser
  $shortcut.Arguments = '--app="{0}"' -f ([Uri]$appFile).AbsoluteUri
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
      Start-Process -FilePath $browser -ArgumentList $shortcut.Arguments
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
  Write-Host 'Future git pulls update the app automatically. Run this again only if you move this folder.'
} catch {
  Write-Host "Could not install TimeFlow: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
