# VIZUALIZE - stays running and pauses / plays the followed music app through the Windows media controls.
# Reads one command per line: "pause <app id>", "play <app id>", "next <app id>" or "previous <app id>".
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
function Await($op, [Type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$mgr = Await ($mgrType::RequestAsync()) $mgrType
[Console]::Out.WriteLine('ready'); [Console]::Out.Flush()
while ($true) {
    $line = [Console]::In.ReadLine()
    if ($line -eq $null) { break }
    $parts = $line.Trim().Split(' ', 2)
    $action = $parts[0]; $appId = ''
    if ($parts.Count -gt 1) { $appId = $parts[1] }
    $session = $null
    foreach ($s in $mgr.GetSessions()) { if ($appId -and $s.SourceAppUserModelId -eq $appId) { $session = $s } }
    if (-not $session) { $session = $mgr.GetCurrentSession() }
    if (-not $session) { continue }
    if ($action -eq 'play') { $null = $session.TryPlayAsync() }
    elseif ($action -eq 'next') { $null = $session.TrySkipNextAsync() }
    elseif ($action -eq 'previous') { $null = $session.TrySkipPreviousAsync() }
    else { $null = $session.TryPauseAsync() }
}
