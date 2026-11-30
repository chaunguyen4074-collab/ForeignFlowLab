$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$pythonPath = Join-Path $projectRoot '.venv\Scripts\pythonw.exe'
if (-not (Test-Path -LiteralPath $pythonPath)) {
    throw 'Project .venv is missing. Follow README setup first.'
}
# Task Scheduler uses the Windows time zone. Convert Vietnam wall time so
# the schedule remains correct even when Windows uses another time zone.
$vietnamZone = [TimeZoneInfo]::FindSystemTimeZoneById('SE Asia Standard Time')
$vietnamNow = [TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, $vietnamZone)
$triggers = foreach ($hour in @(18, 20)) {
    $vietnamTime = [DateTime]::SpecifyKind($vietnamNow.Date.AddHours($hour).AddMinutes(30), [DateTimeKind]::Unspecified)
    $localTime = [TimeZoneInfo]::ConvertTime($vietnamTime, $vietnamZone, [TimeZoneInfo]::Local)
    New-ScheduledTaskTrigger -Daily -At $localTime
}
$action = New-ScheduledTaskAction -Execute $pythonPath -Argument ('"{0}"' -f (Join-Path $projectRoot 'collector\daily.py')) -WorkingDirectory $projectRoot
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 15) -WakeToRun
$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$taskName = 'ForeignFlowLab-Daily-' + (Split-Path $projectRoot -Leaf)
$dailyTask = @{ TaskName = $taskName; Action = $action; Trigger = $triggers; Settings = $settings; Principal = $principal }
if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
    Set-ScheduledTask @dailyTask | Select-Object TaskName, State
} else {
    Register-ScheduledTask @dailyTask -Description 'Refresh SSI data at 18:30 and 20:30 Vietnam time and publish it to Cloudflare Pages when configured.' | Select-Object TaskName, State
}

$catchUpAction = New-ScheduledTaskAction -Execute $pythonPath -Argument ('{0} --catch-up' -f $action.Arguments) -WorkingDirectory $projectRoot
$catchUpTrigger = New-ScheduledTaskTrigger -AtLogOn -User $identity
$catchUpName = 'ForeignFlowLab-CatchUp-' + (Split-Path $projectRoot -Leaf)
Register-ScheduledTask -TaskName $catchUpName -Action $catchUpAction -Trigger $catchUpTrigger -Settings $settings -Principal $principal -Description 'Check for a missed SSI refresh at Windows sign-in and publish the updated data.' -Force | Select-Object TaskName, State
