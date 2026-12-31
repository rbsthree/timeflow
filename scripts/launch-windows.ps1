# What the TimeFlow shortcut runs: get the latest version, then open the app.
# Being offline or unable to update must never stop the app from opening.
. (Join-Path $PSScriptRoot 'common.ps1')
try { $null = Update-TimeFlow -TimeoutSeconds 6 } catch { }
Open-TimeFlow
