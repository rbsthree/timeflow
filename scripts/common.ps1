# Shared by install-windows.ps1 and launch-windows.ps1. Works in Windows PowerShell 5.1.
$TimeFlowRoot = Split-Path -Parent $PSScriptRoot

function Get-TimeFlowBrowser {
  # Edge first, matching Open-TimeFlow-Windows.bat: time data is stored per browser.
  foreach ($relative in 'Microsoft\Edge\Application\msedge.exe', 'Google\Chrome\Application\chrome.exe') {
    foreach ($base in ${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA) {
      if ($base) {
        $candidate = Join-Path $base $relative
        if (Test-Path -LiteralPath $candidate) { return $candidate }
      }
    }
  }
}

function Open-TimeFlow {
  $appFile = Join-Path $TimeFlowRoot 'TimeFlow.html'
  $browser = Get-TimeFlowBrowser
  if ($browser) {
    Start-Process -FilePath $browser -ArgumentList ('--app="{0}"' -f ([Uri]$appFile).AbsoluteUri)
  } else {
    Start-Process -FilePath $appFile
  }
}

function Get-TimeFlowGit {
  $command = Get-Command git -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($command) { return $command.Path }
  foreach ($pattern in "$env:ProgramFiles\Git\cmd\git.exe",
    "$env:LOCALAPPDATA\Programs\Git\cmd\git.exe",
    "$env:LOCALAPPDATA\GitHubDesktop\app-*\resources\app\git\cmd\git.exe") {
    $found = Get-Item -Path $pattern -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($found) { return $found.FullName }
  }
}

# Runs git without a console window. Code is git's exit code, or -1 if it ran out of time.
function Invoke-TimeFlowGit([string]$Git, [string]$Arguments, [int]$TimeoutSeconds) {
  $info = New-Object System.Diagnostics.ProcessStartInfo
  $info.FileName = $Git
  $info.Arguments = $Arguments
  $info.WorkingDirectory = $TimeFlowRoot
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  $info.RedirectStandardError = $true
  $process = [System.Diagnostics.Process]::Start($info)
  $stderr = $process.StandardError.ReadToEndAsync()
  if (-not $process.WaitForExit([Math]::Max(0, $TimeoutSeconds) * 1000)) {
    try { $process.Kill() } catch { }
    return @{ Code = -1; Message = '' }
  }
  $message = ''
  if ($stderr.Wait(1000)) {
    # Leave out any sign-in details saved in the GitHub address
    $message = ($stderr.Result.Trim() -replace '\s+', ' ') -replace '//[^/@ ]+@', '//'
  }
  return @{ Code = $process.ExitCode; Message = $message }
}

# Gets the newest version of the current branch. Only ever fast-forwards, so it cannot
# overwrite local edits or commits. Returns 'ok', or the reason it could not update.
function Update-TimeFlow([int]$TimeoutSeconds, [switch]$AllowSignIn) {
  if (-not (Test-Path -LiteralPath (Join-Path $TimeFlowRoot '.git'))) {
    return 'this folder was not cloned with Git'
  }
  $git = Get-TimeFlowGit
  if (-not $git) { return 'Git was not found on this PC' }
  $env:GIT_TERMINAL_PROMPT = '0'
  if ($AllowSignIn) { $env:GCM_INTERACTIVE = $null } else { $env:GCM_INTERACTIVE = 'never' }

  # Only the download can be cut short; applying it is local and quick.
  # Prefer Windows' own certificate list (schannel): antivirus and workplace filters add their
  # certificate there, and Git's separate list rejects it. Fall back to Git's own settings.
  $timer = [System.Diagnostics.Stopwatch]::StartNew()
  $failure = $null
  foreach ($option in '-c http.sslBackend=schannel ', '') {
    $left = $TimeoutSeconds - [int]$timer.Elapsed.TotalSeconds
    $fetch = Invoke-TimeFlowGit $git ($option + 'fetch --quiet') $left
    if ($fetch.Code -eq 0) { break }
    if ($fetch.Code -eq -1) { return 'GitHub took too long to answer' }
    if (-not $failure) { $failure = $fetch.Message }
  }
  if ($fetch.Code -ne 0) { return "Git could not download from GitHub ($failure)" }

  $merge = Invoke-TimeFlowGit $git 'merge --ff-only --quiet' 60
  if ($merge.Code -ne 0) { return "the update could not be applied ($($merge.Message))" }
  return 'ok'
}
