# Designmate setup for Windows. Checks Node, then runs the setup core.
# Usage: .\setup.ps1 [-Check] [-Uninstall] [-Force] [-Yes]
param(
    [switch]$Check,
    [switch]$Uninstall,
    [switch]$Force,
    [switch]$Yes
)

$root = $PSScriptRoot
$nodeBin = $env:DESIGNMATE_NODE
if (-not $nodeBin) { $nodeBin = 'node' }
$nodeUrl = 'https://nodejs.org/en/download'
$nodeNeeds = 'Designmate needs Node 20.19 or later in the 20 line, or Node 22.12 or later. Node 21 and Node 22.0 to 22.11 are not supported.'

$mode = 'install'
if ($Check) { $mode = 'check' }
if ($Uninstall) { $mode = 'uninstall' }

# Says which Node versions work, and offers to install Node with winget, only when a person is at
# the keyboard. Always stops: a newly installed Node needs a new terminal.
function Offer-NodeInstall {
    Write-Host $nodeNeeds
    $interactive = -not [Console]::IsInputRedirected
    if ($interactive -and (Get-Command winget -ErrorAction SilentlyContinue)) {
        $answer = 'n'
        if ($Yes) {
            $answer = 'y'
        } else {
            $answer = Read-Host 'Install Node now with winget? [y/N]'
        }
        if ($answer -match '^(y|yes)$') {
            Write-Host 'Running: winget install --id OpenJS.NodeJS.LTS -e --source winget'
            & winget install --id OpenJS.NodeJS.LTS -e --source winget
            if ($LASTEXITCODE -eq 0) {
                Write-Host '[done] Node is installed. Open a new terminal and run setup.ps1 again.'
                exit 1
            }
            Write-Host '[error] winget could not install Node.'
            Write-Host 'If you do not have admin rights, ask IT to install Node.js LTS.'
        }
    }
    Write-Host "Install the Node.js LTS version from $nodeUrl"
    Write-Host 'Then open a new terminal and run setup.ps1 again.'
    exit 1
}

if (-not (Get-Command $nodeBin -ErrorAction SilentlyContinue)) {
    Write-Host '[missing] Node is not installed.'
    Offer-NodeInstall
}

$version = ''
try { $version = (& $nodeBin --version | Select-Object -First 1) } catch { $version = '' }
$major = 0
$minor = 0
if ("$version" -match '^v?(\d+)\.(\d+)') {
    $major = [int]$Matches[1]
    $minor = [int]$Matches[2]
}

$ok = $false
if ($major -eq 20 -and $minor -ge 19) { $ok = $true }
if ($major -eq 22 -and $minor -ge 12) { $ok = $true }
if ($major -gt 22) { $ok = $true }

if (-not $ok) {
    $shown = "$version".Trim() -replace '^v', ''
    if (-not $shown) { $shown = 'unknown' }
    Write-Host "[wrong] Node $shown is not supported."
    Offer-NodeInstall
}

$coreArgs = @((Join-Path $root 'scripts\setup.mjs'), $mode)
if ($Force -and $mode -ne 'check') { $coreArgs += '--force' }

Write-Host ('Running: node scripts/setup.mjs ' + (($coreArgs | Select-Object -Skip 1) -join ' '))
# Node's fetch ignores proxy variables unless this is set. Never override the user's value.
$setProxyFlag = $false
$hasProxy = $env:HTTPS_PROXY -or $env:https_proxy -or $env:HTTP_PROXY -or $env:http_proxy
if ($hasProxy -and -not (Test-Path Env:NODE_USE_ENV_PROXY)) {
    $env:NODE_USE_ENV_PROXY = '1'
    $setProxyFlag = $true
}
$code = 0
try {
    & $nodeBin @coreArgs
    $code = $LASTEXITCODE
} finally {
    # Do not leak into the user's session.
    if ($setProxyFlag) { Remove-Item Env:NODE_USE_ENV_PROXY -ErrorAction SilentlyContinue }
}
exit $code
