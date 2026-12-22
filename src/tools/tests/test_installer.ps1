# Run with Windows PowerShell 5.1. All writes are under a new temporary root.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot '..\installer\settings.ps1') -Action ReadAuto

function Check($Condition, $Name) {
    if (!$Condition) { throw "Failed: $Name" }
    $script:passed++
}
function Reject([scriptblock]$Attempt, $Name) {
    $failed = $false
    try { & $Attempt | Out-Null } catch { $failed = $true }
    Check $failed $Name
}

$script:passed = 0
$root = Join-Path ([IO.Path]::GetTempPath()) ('steambe-' + [Guid]::NewGuid().ToString('N'))
$base = Join-Path $root ("test ' & [space] " + [char]0x045e)
$cfg = Join-Path $base 'config\config.json'
$pref = Join-Path $base 'SteamBE\settings.txt'
$bak = $cfg + '.bak-steam-be'
$id = 'by.dzedahey.steam-be'
$emptyList = '{"plugins":{"enabledPlugins":[]}}'
$new = '{"plugins":{"enabledPlugins":["' + $id + '"]}}'
try {
    Enable-Plugin $base
    Check ((Read-SettingsFile $cfg) -ceq $new) 'first install'
    Enable-Plugin $base
    Check (![IO.File]::Exists($bak)) 'idempotent'
    Check ((Add-Plugin '{"plugins":{}}') -ceq $new) 'empty plugins'
    Check ((Add-Plugin $emptyList) -ceq $new) 'empty list'
    Check ((Add-Plugin '{"x":42}') -ceq ('{"plugins":{"enabledPlugins":["' + $id + '"]},"x":42}')) 'missing plugins'

    $prefix = [string][char]0xfeff + '{ "other":{"enabledPlugins":["' + $id +
        '"]}, "plugins":{"other":[true,false,null,-1.234e+10,{"n":"\u0123\"[]"}], "enabledPlugins":['
    $suffix = '"z","a","other"]}, "x":"'+[char]0x045e+'"}' + [Environment]::NewLine
    $original = $prefix + $suffix
    [IO.File]::WriteAllText($cfg, $original, $utf8)
    [IO.File]::WriteAllText($cfg + '.tmp-steam-be', 'mine')
    Enable-Plugin $base
    Check ((Read-SettingsFile $cfg).Equals($prefix + '"' + $id + '",' + $suffix)) 'only change target array'
    Check ((Read-SettingsFile $bak).Equals($original)) 'exact backup'
    [IO.File]::WriteAllText($cfg, $emptyList)
    Enable-Plugin $base
    Check ((Read-SettingsFile $bak).Equals($original)) 'keep first backup'
    $extra = @([IO.Directory]::GetFiles([IO.Path]::GetDirectoryName($cfg)) | Where-Object { $_.StartsWith($bak + '.') })
    Check ($extra.Length -eq 1 -and (Read-SettingsFile $extra[0]).Equals($emptyList)) 'new backup'
    Check ((Read-SettingsFile ($cfg + '.tmp-steam-be')) -ceq 'mine') 'keep existing temp'

    foreach ($bad in @('', '[1]', '{', '{"plugins":null}', '{"plugins":{"enabledPlugins":{}}}',
        '{"plugins":{"enabledPlugins":[1]}}','{"plugins":{"enabledPlugins":["a",]}}',
        '{"plugins":{},"plugins":{}}', '{"pl\u0075gins":{}}', '{"Plugins":{}}',
        '{"plugins":{"EnabledPlugins":[]}}', '{"plugins":{"enabledPlugins":[],"enabledPlugins":[]}}',
        '{}{}', '{"p":1.}', '{"p":012}', '{"p":"\a"}', '{"x":true,}', ('{"a":' + ('[' * 55) + (']' * 55) + '}'))) {
        [IO.File]::WriteAllText($cfg, $bad, $utf8)
        Reject { Enable-Plugin $base } "malformed JSON $bad"
        Check ((Read-SettingsFile $cfg).Equals($bad)) 'unchanged invalid JSON'
    }
    [IO.File]::WriteAllBytes($cfg, [byte[]]@(0xff,0x00))
    Reject { Enable-Plugin $base } 'invalid UTF-8'
    [IO.File]::WriteAllText($cfg, ('x' * (1MB + 1)))
    Reject { Enable-Plugin $base } 'size limit'
    [IO.File]::WriteAllText($cfg, $emptyList)
    Reject { Save-SettingsFile $cfg '{}' $new $true } 'changed since read'
    Reject { Save-SettingsFile $cfg $null $new $false } 'created since read'
    $count = [IO.Directory]::GetFiles([IO.Path]::GetDirectoryName($cfg)).Length
    $lock = [IO.File]::OpenRead($cfg)
    try { Reject { Save-SettingsFile $cfg $emptyList $new $false } 'locked during replace' }
    finally { $lock.Dispose() }
    Check ((Read-SettingsFile $cfg).Equals($emptyList)) 'original survived'
    Check ([IO.Directory]::GetFiles([IO.Path]::GetDirectoryName($cfg)).Length -eq $count) 'no leftover staging files'

    Check ((Set-Preference $base '') -eq 12) 'absent preference'
    Check ((Set-Preference $base '0') -eq 0) 'disable'
    Check ((Set-Preference $base '') -eq 10) 'read disabled'
    Check ((Set-Preference $base '1') -eq 0) 'enable'
    Check ((Set-Preference $base '') -eq 11) 'read enabled'
    [IO.File]::WriteAllText($pref, 'autoupdate=0'+[char]10)
    Check ((Set-Preference $base '') -eq 10) 'plugin LF format'
    [IO.File]::WriteAllText($pref, 'autoupdate=0 extra')
    Reject { Set-Preference $base '1' } 'unknown preference'
    Check ((Read-SettingsFile $pref) -ceq 'autoupdate=0 extra') 'keep unknown preference'
    Reject { Assert-LocalPath '\\server\share\foo' } 'network'
    Reject { Assert-LocalPath ($base + '\..\foo') } 'relative segment'
    Reject { Assert-LocalPath ($cfg + ':other') } 'alternate stream'

    $link = Join-Path $root 'junction'
    $target = Join-Path $root 'other'
    [void][IO.Directory]::CreateDirectory($target)
    [void](New-Item -ItemType Junction -Path $link -Target $target)
    try { Reject { Enable-Plugin $link } 'junction' }
    finally { [IO.Directory]::Delete($link) }
    Check (![IO.Directory]::GetFileSystemEntries($target).Length) 'junction target untouched'
    Write-Output "Passed $script:passed Windows installer settings checks"
} finally {
    if ([IO.Directory]::Exists($root) -and [IO.Path]::GetDirectoryName($root) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and
        [IO.Path]::GetFileName($root) -match '^steambe-[0-9a-f]{32}$' -and ![IO.Directory]::Exists((Join-Path $root 'junction'))) {
        [IO.Directory]::Delete($root, $true)
    }
}
