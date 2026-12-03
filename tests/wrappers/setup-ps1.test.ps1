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
$script:fails = 0

function Invoke-Wrapper($version, $exitCode, $nodePath, $wrapperArgs) {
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
    return @{ Code = $p.ExitCode; Out = $out; Log = ($lines -join "`n") }
}

function Report($name, $ok, $detail) {
    if ($ok) { Write-Host "PASS $name" } else { Write-Host "FAIL $name :: $detail"; $script:fails++ }
}

$core = ($repo.Replace('\', '/')) + '/scripts/setup.mjs'

foreach ($v in 'v18.20.4', 'v20.18.1', 'v21.7.3') {
    $r = Invoke-Wrapper $v 0 $shim ''
    $ok = ($r.Code -eq 1) -and ($r.Log -eq '') -and $r.Out.Contains('20.19') -and $r.Out.Contains('22.12')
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
Report 'node missing' (($r.Code -eq 1) -and $r.Out.Contains('nodejs.org')) "code=$($r.Code) out=[$($r.Out)]"
$r = Invoke-Wrapper 'v24.15.0' 2 $shim ''
Report 'exit code passed through' ($r.Code -eq 2) "code=$($r.Code)"

# ASCII only
$bytes = [IO.File]::ReadAllBytes((Join-Path $repo 'setup.ps1'))
$bad = @($bytes | Where-Object { $_ -gt 127 }).Count
Report 'setup.ps1 is ASCII' ($bad -eq 0) "$bad non-ASCII bytes"

Remove-Item -Recurse -Force $tmp
if ($script:fails -ne 0) { Write-Host "$($script:fails) failed"; exit 1 }
Write-Host 'all passed'
