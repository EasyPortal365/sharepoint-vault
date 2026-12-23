---
title: A scheduled script crawls on a busy machine because Task Scheduler runs it below normal priority
short-title: "Scheduled task default priority 7 = below normal: a one-minute script never finishes"
summary: "Task Scheduler starts actions at priority 7 (BELOW_NORMAL) unless told otherwise, and child processes inherit it; on a machine at 100% CPU a script waited 108 seconds for its first child process – register the task with `-Priority 5`"
tags: [powershell, task-scheduler, windows, automation, performance]
applies-to: Windows Task Scheduler, ScheduledTasks module (New-ScheduledTaskSettingsSet), Windows 11 and Windows Server
last-reviewed: 2026-12-23
---

# A scheduled script crawls because Task Scheduler runs it below normal priority

> **Bottom line.** A task you register without saying otherwise gets priority **7**, and Task Scheduler starts it in the `BELOW_NORMAL` priority class. Processes the script starts inherit that class. On an idle server you never notice; on a machine with a busy CPU the script waits behind everything else. Register the task with `New-ScheduledTaskSettingsSet -Priority 5` if it has to finish on time.
>
> **Ve zkratce.** Úloha založená bez dalšího nastavení dostane prioritu **7** a Plánovač ji spustí ve třídě `BELOW_NORMAL`. Procesy, které skript spustí, ji zdědí. Na nevytíženém serveru si toho nevšimneš; na stroji s vytíženým procesorem skript čeká za vším ostatním. Když má úloha doběhnout včas, založ ji s `New-ScheduledTaskSettingsSet -Priority 5`.

## Symptom

A script takes under a minute from a terminal. The same script, same account, started by Task Scheduler:

- stays in the `Running` state for many minutes and writes nothing to its log,
- the process tree shows it barely using any CPU, with long gaps between a process and its child,
- a second trigger that fires meanwhile is refused, and `LastTaskResult` shows `2147946720` (`0x800710E0`) even though the first instance is still working. That is `-MultipleInstances IgnoreNew` doing its job, not a failure of your script.

Measured on a Windows 11 workstation at 100% CPU, with a task that starts PowerShell, then Node, then another PowerShell:

| | Priority 7 (default) | Priority 5 |
| --- | --- | --- |
| Task start → first child process | 108 s | not measured separately |
| Whole job | not finished after 9 minutes, stopped by hand | finished in 48 s, result `0` |

The two runs followed each other within minutes, so the load was similar but not identical. Starting PowerShell from a normal-priority terminal in the same period took 2 to 6 seconds.

## Cause

[Microsoft's documentation](https://learn.microsoft.com/en-us/windows/win32/taskschd/tasksettings-priority) lists the default as 7 and maps the numbers to process priority classes:

| Task priority | Priority class |
| --- | --- |
| 4, 5, 6 | `NORMAL_PRIORITY_CLASS` |
| 7, 8 | `BELOW_NORMAL_PRIORITY_CLASS` |
| 9, 10 | `IDLE_PRIORITY_CLASS` |

Priority 7 also means [low I/O priority and low memory priority](https://learn.microsoft.com/en-us/windows/win32/taskschd/taskschedulerschema-priority-settingstype-element#remarks); 5 brings normal I/O and a memory priority one step below normal. A new process inherits a below-normal class from the process that starts it, so a script that shells out to `git`, `node` or another PowerShell pays the price at every step.

## Fix

```powershell
$settings = New-ScheduledTaskSettingsSet -Priority 5 -StartWhenAvailable -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'Nightly report' -Action $action -Trigger $trigger -Settings $settings
```

For a task that already exists:

```powershell
$task = Get-ScheduledTask -TaskName 'Nightly report'
$task.Settings.Priority = 5
Set-ScheduledTask -InputObject $task
```

Registering a task with priority 5 under your own account worked from a session that was not elevated. Priority does not change what the script may do.

## Check it

```powershell
(Get-ScheduledTask -TaskName 'Nightly report').Settings.Priority

# While it runs: which class did the processes really get?
Get-Process powershell, node -ErrorAction SilentlyContinue | Select-Object Id, Name, PriorityClass, StartTime
```

## Notes

- Leave the default for work that may take as long as it likes, such as a cleanup at night. That is what 7 is for.
- Avoid 0 to 3. A script does not need to outrank the desktop, and 0 maps to the real-time class.
- `-ExecutionTimeLimit` is measured in wall-clock time. A starved task can hit the limit and be stopped halfway, so make the script safe to run again.
