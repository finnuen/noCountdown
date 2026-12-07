<#
.SYNOPSIS
    Builds noCountdown into build\.

.DESCRIPTION
    Bumps the version in manifest.json, then writes

        build\noCountdown_v<version>.zip   unzip and Load unpacked

    and prints the path. Exits non-zero on any failure, so a half-built
    package is never mistaken for a good one.

    No .crx is produced: Chrome and Opera refuse extensions installed from
    outside the store on Windows, so the unpacked folder is the only way in.

.PARAMETER KeepVersion
    Build the version already in manifest.json.

.PARAMETER Version
    Set the version outright, for example -Version 2.0.

.EXAMPLE
    .\build.ps1 -KeepVersion
#>
param(
    [switch]$KeepVersion,
    [string]$Version
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = $PSScriptRoot
$manifestPath = Join-Path $root 'manifest.json'
$manifestRaw = Get-Content $manifestPath -Raw

if ($manifestRaw -notmatch '"version"\s*:\s*"([^"]+)"') {
    throw "manifest.json has no version field"
}
$current = $Matches[1]

if ($Version) {
    if ($Version -notmatch '^\d+(\.\d+){0,3}$') {
        throw "not a version Chrome will accept: $Version"
    }
    $next = $Version
} elseif ($KeepVersion) {
    $next = $current
} else {
    # A two-digit project moves its second digit: 1.0 becomes 1.1.
    $parts = $current.Split('.')
    if ($parts.Count -ge 2) { $parts[1] = [string]([int]$parts[1] + 1) } else { $parts += '1' }
    $next = $parts -join '.'
}

if ($next -ne $current) {
    $manifestRaw = [regex]::Replace($manifestRaw, '("version"\s*:\s*")[^"]+(")', ('${1}' + $next + '${2}'), 1)
    # Written without a BOM: JSON has no use for one and Chrome is not obliged
    # to ignore it. Set-Content -Encoding UTF8 adds one on PowerShell 5.1.
    [System.IO.File]::WriteAllText($manifestPath, $manifestRaw, (New-Object System.Text.UTF8Encoding($false)))
    Write-Output "version: $current -> $next"
} else {
    Write-Output "version: $next"
}

# Everything the extension runs, and nothing else: no README, no tools, no
# build output. A second copy of a fact is a copy that goes stale.
$payload = @()
$payload += Get-Item $manifestPath
foreach ($dir in 'src', 'icons') {
    $full = Join-Path $root $dir
    if (Test-Path $full) {
        $payload += Get-ChildItem $full -Recurse -File -Force
    }
}

$build = Join-Path $root 'build'
New-Item -ItemType Directory -Force -Path $build | Out-Null

$zipPath = Join-Path $build "noCountdown_v$next.zip"

# Written by hand rather than Compress-Archive: that one drops files carrying
# the Hidden attribute, and writes backslashes, which only Explorer tolerates.
# The stream truncates an existing archive, so nothing has to be deleted first.
$fileStream = [System.IO.File]::Open($zipPath, [System.IO.FileMode]::Create)
$archive = [System.IO.Compression.ZipArchive]::new(
    $fileStream, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in $payload) {
        $relative = $file.FullName.Substring($root.Length).TrimStart('\', '/') -replace '\\', '/'
        $entry = $archive.CreateEntry("noCountdown/$relative", [System.IO.Compression.CompressionLevel]::Optimal)
        $stream = $entry.Open()
        try {
            $input = [System.IO.File]::OpenRead($file.FullName)
            try { $input.CopyTo($stream) } finally { $input.Dispose() }
        } finally {
            $stream.Dispose()
        }
    }
} finally {
    $archive.Dispose()
    $fileStream.Dispose()
}

$check = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
$entries = @($check.Entries | Where-Object { $_.Name -ne '' })
$check.Dispose()
if ($entries.Count -ne $payload.Count) {
    throw "zip holds $($entries.Count) files, $($payload.Count) went in"
}
Write-Output "zip:  $zipPath ($($entries.Count) files)"
