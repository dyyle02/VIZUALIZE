# STORM - once a second, reports every app that is playing media on this PC
# (Spotify, browsers, Apple Music, ...) as one JSON line.
# Source: Windows media controls. Fallback for Spotify: its window title ("Artist - Song").

$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

$useSmtc = $false
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $script:asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]

    function Await($op, [Type]$type) {
        $task = $script:asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
        $task.Wait(-1) | Out-Null
        $task.Result
    }

    $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
    $mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
    $propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
    $null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
    $streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType]
    $mgr = Await ($mgrType::RequestAsync()) $mgrType
    if ($mgr) { $useSmtc = $true }
} catch {
    $useSmtc = $false
}

# the album cover the app itself shows (Spotify's own artwork), read once per song
$thumbDone = @{}
$thumbTries = @{}
function Get-Thumb($props) {
    try {
        if (-not $props.Thumbnail) { return $null }
        $s = Await ($props.Thumbnail.OpenReadAsync()) $streamType
        $size = [uint32]$s.Size
        if ($size -le 0) { return $null }
        $reader = New-Object Windows.Storage.Streams.DataReader($s.GetInputStreamAt(0))
        $null = Await ($reader.LoadAsync($size)) ([uint32])
        $bytes = New-Object byte[] $size
        $reader.ReadBytes($bytes)
        $type = $s.ContentType
        if (-not $type) { $type = 'image/jpeg' }
        return 'data:' + $type + ';base64,' + [Convert]::ToBase64String($bytes)
    } catch { return $null }
}

function Send($obj) {
    [Console]::Out.WriteLine((ConvertTo-Json -InputObject $obj -Depth 5 -Compress))
    [Console]::Out.Flush()
}

while ($true) {
    $list = New-Object System.Collections.ArrayList

    if ($useSmtc) {
        try {
            foreach ($s in $mgr.GetSessions()) {
                try {
                    $p = Await ($s.TryGetMediaPropertiesAsync()) $propsType
                    $tl = $s.GetTimelineProperties()
                    $playing = ($s.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing')
                    $pos = $tl.Position.TotalSeconds
                    if ($playing) { $pos += ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds }
                    $dur = $tl.EndTime.TotalSeconds
                    if ($dur -gt 0 -and $pos -gt $dur) { $pos = $dur }
                    if ($pos -lt 0) { $pos = 0 }
                    $entry = @{
                        app      = [string]$s.SourceAppUserModelId
                        title    = [string]$p.Title
                        artist   = [string]$p.Artist
                        album    = [string]$p.AlbumTitle
                        playing  = $playing
                        position = [math]::Round($pos, 2)
                        duration = [math]::Round($dur, 2)
                    }
                    $key = $entry.app + '|' + $entry.artist + '|' + $entry.title
                    if ($p.Title -and $thumbDone[$entry.app] -ne $key) {
                        $tries = [int]$thumbTries[$key]
                        if ($tries -lt 6) {
                            $thumbTries[$key] = $tries + 1
                            $img = Get-Thumb $p
                            if ($img) { $entry.thumb = $img; $thumbDone[$entry.app] = $key }
                        }
                    }
                    [void]$list.Add($entry)
                } catch { }
            }
        } catch { }
    }

    $hasSpotify = $false
    foreach ($x in $list) { if ($x.app -match 'Spotify') { $hasSpotify = $true } }
    if (-not $hasSpotify) {
        $proc = Get-Process -Name Spotify | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
        if ($proc) {
            $t = $proc.MainWindowTitle
            if ($t -notmatch '^Spotify' -and $t -match '^(.+?) - (.+)$') {
                [void]$list.Add(@{ app = 'Spotify.exe'; artist = $matches[1]; title = $matches[2]; album = ''; playing = $true; position = $null; duration = $null })
            } else {
                [void]$list.Add(@{ app = 'Spotify.exe'; artist = ''; title = ''; album = ''; playing = $false; position = $null; duration = $null })
            }
        }
    }

    Send @{ sessions = @($list) }
    Start-Sleep -Milliseconds 1000
}
