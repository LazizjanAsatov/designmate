# Tests for setup.ps1. Uses a fake node; never runs the real setup core.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo = (Resolve-Path (Join-Path $here '..\..')).Path
$realNode = (Get-Command node).Source
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('dm-ps1-test-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
$shim = Join-Path $tmp 'node-shim.cmd'
$fake = Join-Path $here 'fake-node.mjs'
Set-Content -Path $shim -Encoding ASCII -Value ('@echo off' + "`r`n" + '"' + $realNode + '" "' + $fake + '" %*')
$logFile = Join-Path $tmp 'log.txt'
$envLog = Join-Path $tmp "env.txt"
$script:fails = 0

function Invoke-Wrapper($version, $exitCode, $nodePath, $wrapperArgs, $extraEnv = @{}) {
    foreach ($n in "HTTPS_PROXY","https_proxy","HTTP_PROXY","http_proxy","NODE_USE_ENV_PROXY") { Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
    foreach ($k in $extraEnv.Keys) { Set-Item "Env:$k" $extraEnv[$k] }
    Set-Content -Path $envLog -Value "" -Encoding ASCII
    $env:FAKE_NODE_ENV_LOG = $envLog
    Set-Content -Path $logFile -Value '' -Encoding ASCII
    $env:FAKE_NODE_VERSION = $version
    $env:FAKE_NODE_EXIT = [string]$exitCode
    $env:FAKE_NODE_LOG = $logFile
    $env:DESIGNMATE_NODE = $nodePath
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = 'powershell.exe'
    $psi.Arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $repo 'setup.ps1') + '" ' + $wrapperArgs
    $psi.UseShellExecute = $false
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $p = [System.Diagnostics.Process]::Start($psi)
    $p.StandardInput.Close()
    $out = $p.StandardOutput.ReadToEnd() + $p.StandardError.ReadToEnd()
    $p.WaitForExit()
    $lines = @(Get-Content -Path $logFile | Where-Object { $_ -ne '' } | ForEach-Object { $_.Replace('\', '/') })
    $seen = @(Get-Content -Path $envLog | Where-Object { $_ -ne "" }) -join "`n"
    return @{ Seen = $seen; Code = $p.ExitCode; Out = $out; Log = ($lines -join "`n") }
}

function Report($name, $ok, $detail) {
    if ($ok) { Write-Host "PASS $name" } else { Write-Host "FAIL $name :: $detail"; $script:fails++ }
}

try {
$core = ($repo.Replace('\', '/')) + '/scripts/setup.mjs'
# The supported range, word for word as README.md says it ("- Node 20.19 or later ...").
$readmeNode = @(Get-Content -Path (Join-Path $repo 'README.md') | Where-Object { $_ -like '- Node 20.19 *' })
Report 'README states the Node range' ($readmeNode.Count -eq 1) "found $($readmeNode.Count) lines"
$needs = '(no Node range found in README.md)'
if ($readmeNode.Count -ge 1) { $needs = 'Designmate needs ' + $readmeNode[0].Substring(2) }

foreach ($v in 'v18.20.4', 'v20.18.1', 'v21.7.3', 'v22.11.0') {
    $r = Invoke-Wrapper $v 0 $shim ''
    $ok = ($r.Code -eq 1) -and ($r.Log -eq '') -and $r.Out.Contains("[wrong] Node $($v.Substring(1)) is not supported.") -and $r.Out.Contains($needs) -and -not $r.Out.Contains('or newer')
    Report "rejects $v" $ok "code=$($r.Code) log=[$($r.Log)] out=[$($r.Out)]"
}
foreach ($v in 'v20.19.0', 'v22.12.0', 'v23.1.0', 'v24.15.0') {
    $r = Invoke-Wrapper $v 0 $shim ''
    Report "accepts $v" (($r.Code -eq 0) -and ($r.Log -ieq "$core install")) "code=$($r.Code) log=[$($r.Log)] want=[$core install]"
}
$r = Invoke-Wrapper 'v24.15.0' 0 $shim '-Check'
Report '-Check' ($r.Log -ieq "$core check") "log=[$($r.Log)]"
$r = Invoke-Wrapper 'v24.15.0' 0 $shim '-Uninstall -Force -Yes'
Report '-Uninstall -Force -Yes' ($r.Log -ieq "$core uninstall --force") "log=[$($r.Log)]"
$r = Invoke-Wrapper 'v24.15.0' 0 (Join-Path $tmp 'does-not-exist.exe') ''
Report 'node missing' (($r.Code -eq 1) -and $r.Out.Contains('nodejs.org') -and $r.Out.Contains($needs)) "code=$($r.Code) out=[$($r.Out)]"
$r = Invoke-Wrapper 'v24.15.0' 2 $shim ''
Report 'exit code passed through' ($r.Code -eq 2) "code=$($r.Code)"

$r = Invoke-Wrapper 'v24.15.0' 0 $shim '' @{ HTTPS_PROXY = 'http://proxy.invalid:8080' }
Report 'proxy set -> 1' ($r.Seen -eq 'NODE_USE_ENV_PROXY=1') "seen=[$($r.Seen)]"
$r = Invoke-Wrapper 'v24.15.0' 0 $shim '' @{ http_proxy = 'http://proxy.invalid:8080' }
Report 'lowercase proxy -> 1' ($r.Seen -eq 'NODE_USE_ENV_PROXY=1') "seen=[$($r.Seen)]"
$r = Invoke-Wrapper 'v24.15.0' 0 $shim ''
Report 'no proxy -> unset' ($r.Seen -eq 'NODE_USE_ENV_PROXY=unset') "seen=[$($r.Seen)]"
$r = Invoke-Wrapper 'v24.15.0' 0 $shim '' @{ HTTPS_PROXY = 'http://proxy.invalid:8080'; NODE_USE_ENV_PROXY = '0' }
Report 'user value 0 kept' ($r.Seen -eq 'NODE_USE_ENV_PROXY=0') "seen=[$($r.Seen)]"

# the flag must not leak into the caller's session
$env:HTTPS_PROXY = 'http://proxy.invalid:8080'
Remove-Item Env:NODE_USE_ENV_PROXY -ErrorAction SilentlyContinue
$env:FAKE_NODE_VERSION = 'v24.15.0'; $env:FAKE_NODE_EXIT = '0'; $env:FAKE_NODE_LOG = $logFile; $env:FAKE_NODE_ENV_LOG = $envLog; $env:DESIGNMATE_NODE = $shim
$leak = & powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "& '$repo\setup.ps1' | Out-Null; 'flag=[' + `$env:NODE_USE_ENV_PROXY + ']'"
Remove-Item Env:HTTPS_PROXY -ErrorAction SilentlyContinue
Report 'no leak into session' (($leak | Select-Object -Last 1) -eq 'flag=[]') "got=[$leak]"

# ASCII only
$bytes = [IO.File]::ReadAllBytes((Join-Path $repo 'setup.ps1'))
$bad = @($bytes | Where-Object { $_ -gt 127 }).Count
Report 'setup.ps1 is ASCII' ($bad -eq 0) "$bad non-ASCII bytes"


} finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
if ($script:fails -ne 0) { Write-Host "$($script:fails) failed"; exit 1 }
Write-Host 'all passed'
