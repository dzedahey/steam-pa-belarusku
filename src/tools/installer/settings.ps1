# Embedded by Inno Setup. Windows PowerShell 5.1, no external dependencies.
param(
    [Parameter(Mandatory)][ValidateSet('Enable','ReadAuto','WriteAuto')][string]$Action,
    [string]$Mill,
    [ValidateSet('0','1')][string]$Value
)
$ErrorActionPreference = 'Stop'
$pluginId = 'by.dzedahey.steam-be'
$utf8 = [Text.UTF8Encoding]::new($false, $true)

function Assert-LocalPath([string]$Path) {
    if ($Path -notmatch '^[a-z]:\\' -or $Path.Substring(2).Contains(':') -or
        [IO.Path]::GetFullPath($Path) -cne $Path -or
        [IO.DriveInfo]::new($Path.Substring(0,3)).DriveType -ne 'Fixed') {
        throw 'Expected an absolute local path'
    }
    for ($p = $Path; $p; $p = [IO.Path]::GetDirectoryName($p)) {
        try { $attributes = [IO.File]::GetAttributes($p) }
        catch [IO.FileNotFoundException], [IO.DirectoryNotFoundException] { continue }
        if ($attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Redirected path' }
    }
}

function Read-SettingsFile([string]$Path) {
    Assert-LocalPath $Path
    try { $file = [IO.File]::OpenRead($Path) }
    catch [IO.FileNotFoundException], [IO.DirectoryNotFoundException] { return $null }
    try {
        if ($file.Length -gt 1MB) { throw 'Oversized settings' }
        $bytes = [byte[]]::new($file.Length)
        if ($file.Read($bytes, 0, $bytes.Length) -ne $bytes.Length) { throw 'Short read' }
        return $utf8.GetString($bytes)
    } finally { $file.Dispose() }
}

# Preserve exact bytes outside the edit (including BOM, numbers, whitespace and
# other plugins' data). Parse the entire JSON before accepting an insertion.
function Add-Plugin([string]$Text) {
    $token = [regex]::new('\G[ \t\r\n]*(?<v>"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|[{}\[\]:,]|true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?)',
        [Text.RegularExpressions.RegexOptions]::ECMAScript, [TimeSpan]::FromSeconds(1))
    $state = @{ pos = [int]$Text.StartsWith([string][char]0xfeff, [StringComparison]::Ordinal); insert = -1; found = $false; count = 0 }
    function Next-Token {
        if ((++$state.count) -gt 50000) { throw 'Settings too complex' }
        $match = $token.Match($Text, $state.pos)
        if (!$match.Success) { throw 'Invalid JSON token' }
        $state.pos += $match.Length
        $state.current = $match.Groups['v'].Value
    }
    function Read-Value($level, $section) {
        if ($level -gt 48) { throw 'Too deeply nested' }
        $v = $state.current
        if (($section -in 'root','plugins') -and $v -ne '{') { throw 'Expected object' }
        if ($section -eq 'enabled' -and $v -ne '[') { throw 'Expected plugin list' }
        if ($v -ne '{' -and $v -ne '[') {
            if ($v -in '}',']',',',':') { throw 'Expected value' }
            return
        }
        $object = $v -eq '{'
        if ($object) { $end = '}'; $keys = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase) }
        else { $end = ']' }
        $start = $state.pos
        Next-Token
        if ($section) {
            $state.insert = $start
            $state.extra = switch ($section) {
                'root'    { '"plugins":{"enabledPlugins":["' + $pluginId + '"]}' }
                'plugins' { '"enabledPlugins":["' + $pluginId + '"]' }
                'enabled' { '"' + $pluginId + '"' }
            }
            if ($state.current -ne $end) { $state.extra += ',' }
        }
        if ($state.current -eq $end) { return }
        while ($true) {
            $child = ''
            if ($object) {
                $key = $state.current
                if (!$key.StartsWith('"') -or $key.Contains('\') -or !$keys.Add($key)) { throw 'Ambiguous property' }
                if ($section -eq 'root' -and $key -eq '"plugins"') {
                    if ($key -cne '"plugins"') { throw 'Ambiguous plugins key' }
                    $child = 'plugins'
                }
                if ($section -eq 'plugins' -and $key -eq '"enabledPlugins"') {
                    if ($key -cne '"enabledPlugins"') { throw 'Ambiguous enabledPlugins key' }
                    $child = 'enabled'
                }
                Next-Token
                if ($state.current -ne ':') { throw 'Expected colon' }
                Next-Token
            } elseif ($section -eq 'enabled') {
                if (!$state.current.StartsWith('"') -or $state.current.Contains('\')) { throw 'Invalid plugin ID' }
                if ($state.current -ceq ('"' + $pluginId + '"')) { $state.found = $true }
            }
            Read-Value ($level + 1) $child
            Next-Token
            if ($state.current -eq $end) { return }
            if ($state.current -ne ',') { throw 'Expected comma' }
            Next-Token
        }
    }
    Next-Token
    Read-Value 0 'root'
    if ($Text.Substring($state.pos) -notmatch '\A[ \t\r\n]*\z') { throw 'Trailing JSON' }
    if ($state.found) { return $Text }
    return $Text.Insert($state.insert, $state.extra)
}

function Save-SettingsFile([string]$Path, $Before, [string]$After, [bool]$Backup) {
    Assert-LocalPath $Path
    $dir = [IO.Path]::GetDirectoryName($Path)
    [void][IO.Directory]::CreateDirectory($dir)
    $tmp = [IO.Path]::Combine($dir, [IO.Path]::GetRandomFileName())
    $stream = [IO.File]::Open($tmp, 'CreateNew', 'Write', 'None')
    try {
        try {
            $bytes = $utf8.GetBytes($After)
            $stream.Write($bytes, 0, $bytes.Length)
            $stream.Flush($true)
        } finally { $stream.Dispose() }
        if (![string]::Equals((Read-SettingsFile $tmp), $After, [StringComparison]::Ordinal)) { throw 'Short write' }
        $current = Read-SettingsFile $Path
        if ($null -eq $Before) {
            [IO.File]::Move($tmp, $Path) # never overwrite a file created after our read
        } else {
            if ($null -eq $current -or !$Before.Equals($current)) { throw 'Settings changed' }
            if ($Backup) {
                $bak = $Path + '.bak-steam-be'
                if ([IO.File]::Exists($bak)) { $bak += '.' + [Guid]::NewGuid().ToString('N') }
                Assert-LocalPath $bak
                [IO.File]::Copy($Path, $bak, $false)
                if (!$Before.Equals((Read-SettingsFile $bak))) { throw 'Backup differs' }
            }
            [IO.File]::Replace($tmp, $Path, [NullString]::Value)
        }
        $tmp = $null
    } finally { if ($tmp) { [IO.File]::Delete($tmp) } }
}

function Enable-Plugin([string]$Base) {
    $path = [IO.Path]::Combine($Base, 'config\config.json')
    $before = Read-SettingsFile $path
    $text = if ($null -eq $before) { '{}' } else { $before }
    $after = Add-Plugin $text
    if (!$text.Equals($after)) { Save-SettingsFile $path $before $after $true }
}

function Set-Preference([string]$Base, [string]$Choice) {
    $path = [IO.Path]::Combine($Base, 'SteamBE\settings.txt')
    $before = Read-SettingsFile $path
    if ($null -ne $before -and $before -cnotmatch '\Aautoupdate=([01])(?:\r?\n)?\z') { throw 'Unknown preference format' }
    if (!$Choice) {
        if ($null -eq $before) { return 12 }
        return (10 + [int]$Matches[1])
    }
    if ($null -eq $before -or $Matches[1] -ne $Choice) {
        Save-SettingsFile $path $before ('autoupdate=' + $Choice + [Environment]::NewLine) $false
    }
    return 0
}

# Tests dot-source the functions and supply a temporary directory.
if ($MyInvocation.InvocationName -eq '.') { return }
try {
    if ($Action -eq 'Enable') {
        Enable-Plugin $Mill
        exit 0
    }
    # ExecAsOriginalUser may still be elevated, e.g. after "Run as administrator".
    $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 1 }
    $base = [Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
    if (!$base) { exit 1 }
    if ($Action -eq 'ReadAuto') { exit (Set-Preference $base '') }
    if (!$Value) { exit 1 }
    exit (Set-Preference $base $Value)
} catch { exit 1 }
