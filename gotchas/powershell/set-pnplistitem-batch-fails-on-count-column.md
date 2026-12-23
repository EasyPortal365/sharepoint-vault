---
title: Set-PnPListItem -Batch fails with "One of the identified items was in an invalid format" when the list has a Count column
short-title: "`Set-PnPListItem -Batch` crashes on a list with a column named `Count`"
summary: "PnP.Core maps the REST property `Count` to its own read-only integer `ListItem.Count`; a Number column comes back as `4.0`, `GetInt32()` throws. Adding in a batch works, updating existing items does not – update them one by one without `-Batch`"
tags: [powershell, pnp-powershell, pnp-core, batch, list-items]
applies-to: PnP.PowerShell 3.x (seen on 3.5.0; the property is also present in PnP.Core 1.15)
last-reviewed: 2026-12-23
---

# `Set-PnPListItem -Batch` crashes on a column named `Count`

> **Bottom line.** If a list has a Number column with the internal name `Count`, `Set-PnPListItem -Batch` fails for every existing item with *One of the identified items was in an invalid format.* `Add-PnPListItem -Batch` works, so a sync looks fine until the first update. Update the items without `-Batch`, or don't name a column `Count`.
>
> **Ve zkratce.** Má-li seznam číselný sloupec s interním názvem `Count`, `Set-PnPListItem -Batch` spadne u každé existující položky na *One of the identified items was in an invalid format.* `Add-PnPListItem -Batch` funguje, takže synchronizace vypadá v pořádku až do první úpravy. Položky upravuj bez `-Batch`, nebo sloupec `Count` nepojmenovávej.

## Symptom

- The first run (only new items) succeeds, and so does a second run with no changes.
- The first run that changes an existing item throws the message above, with no list, item or column in it.
- The exception comes while the batch is being built, so nothing from that batch is written.

## Cause

With `-Batch`, the cmdlet loads the item through PnP.Core first. PnP.Core matches the returned JSON properties to the properties of its `ListItem` class by name, ignoring case. That class inherits a read-only `int Count` (the number of values), so the column value lands there. SharePoint returns a Number as `4.0`, and `JsonElement.GetInt32()` rejects it:

```powershell
$json = [System.Text.Json.JsonDocument]::Parse('{"Count":4.0}')
$json.RootElement.GetProperty('Count').GetInt32()
# One of the identified items was in an invalid format.
```

This was traced in the source and confirmed by reflection and by the snippet above, after the failure on a live list.

## Fix

Keep the batch for new items and update existing ones individually. Without `-Batch` the cmdlet uses CSOM, which has no such mapping:

```powershell
foreach ($change in $changes) {
  Set-PnPListItem -List $list -Identity $change.Id -Values @{ Count = $change.New } -ErrorAction Stop | Out-Null
}
```

When you test a sync, always include a run that changes an existing item, not only the initial load.
