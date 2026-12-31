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

# Writes the root certificates Windows trusts to a file Git can read, and returns its path.
function Export-TimeFlowCertificates {
  $blocked = @{}
  $trusted = @{}
  foreach ($name in 'Disallowed', 'Root') {
    foreach ($location in 'LocalMachine', 'CurrentUser') {
      $store = New-Object System.Security.Cryptography.X509Certificates.X509Store($name, $location)
      try {
        $store.Open('ReadOnly, OpenExistingOnly')
        foreach ($cert in $store.Certificates) {
          if ($name -eq 'Disallowed') { $blocked[$cert.Thumbprint] = $true }
          elseif (-not $blocked[$cert.Thumbprint] -and $cert.NotAfter -gt (Get-Date)) {
            $trusted[$cert.Thumbprint] = [Convert]::ToBase64String($cert.RawData, 'InsertLineBreaks')
          }
        }
      } catch {
        # This store does not exist here
      } finally { $store.Close() }
    }
  }
  if ($trusted.Count -eq 0) { return }
  $folder = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'TimeFlow'
  $null = New-Item -ItemType Directory -Path $folder -Force
  $path = Join-Path $folder 'windows-certificates.pem'
  $pem = foreach ($body in $trusted.Values) { "-----BEGIN CERTIFICATE-----`n$body`n-----END CERTIFICATE-----`n" }
  [System.IO.File]::WriteAllText($path, ($pem -join ''))
  return $path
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
  # Antivirus and workplace filters add their certificate to Windows' list, which Git's separate
  # list lacks. So use Windows' list: directly (schannel) or, for Git builds without schannel,
  # as an exported file. Git's own settings are the last resort. Checks are never turned off.
  $timer = [System.Diagnostics.Stopwatch]::StartNew()
  $failure = $null
  $originalCaInfo = $env:GIT_SSL_CAINFO
  try {
    foreach ($attempt in 'schannel', 'exported', 'default') {
      $arguments = 'fetch --quiet'
      if ($attempt -eq 'schannel') { $arguments = '-c http.sslBackend=schannel fetch --quiet' }
      if ($attempt -eq 'exported') {
        $certificates = try { Export-TimeFlowCertificates } catch { }
        if (-not $certificates) { continue }
        $env:GIT_SSL_CAINFO = $certificates
      } else { $env:GIT_SSL_CAINFO = $originalCaInfo }

      $left = $TimeoutSeconds - [int]$timer.Elapsed.TotalSeconds
      $fetch = Invoke-TimeFlowGit $git $arguments $left
      if ($fetch.Code -eq 0) { break }
      if ($fetch.Code -eq -1) { return 'GitHub took too long to answer' }
      if (-not $failure -and $fetch.Message -notmatch 'Unsupported SSL backend') { $failure = $fetch.Message }
    }
  } finally { $env:GIT_SSL_CAINFO = $originalCaInfo }
  if ($fetch.Code -ne 0) { return "Git could not download from GitHub ($failure)" }

  $merge = Invoke-TimeFlowGit $git 'merge --ff-only --quiet' 60
  if ($merge.Code -ne 0) { return "the update could not be applied ($($merge.Message))" }
  return 'ok'
}
