---
title: A hashtable key named Count hides the Count property, and strict mode throws on a missing key
short-title: "`$values.Count` returns the column value when a list column is called `Count`"
summary: "Dot access on a hashtable looks at keys first: with a `Count` column in `-Values`, `$values.Count -eq 0` tests the column value, not emptiness; under `Set-StrictMode` a missing key read with a dot throws, an index does not"
tags: [powershell, pnp-powershell, list-items, strict-mode]
applies-to: PowerShell 7 (measured on 7.6), any script building `-Values` hashtables for list items
last-reviewed: 2026-12-23
---

# A hashtable key named `Count` hides the `Count` property

> **Bottom line.** `$h.Count` returns the value of the key `Count` when the hashtable has one. In code that builds `-Values` for a list with a `Count` column, the check `if ($values.Count -eq 0) { continue }` silently skips every item whose new value is 0. Use `$values.Keys.Count`. And under `Set-StrictMode`, read optional keys with an index (`$h['Fields']`), not with a dot.
>
> **Ve zkratce.** `$h.Count` vrátí hodnotu klíče `Count`, pokud ho tabulka má. Při skládání `-Values` pro seznam se sloupcem `Count` proto podmínka `if ($values.Count -eq 0) { continue }` tiše přeskočí každou položku, jejíž nová hodnota je 0. Použij `$values.Keys.Count`. A v `Set-StrictMode` čti nepovinné klíče indexem (`$h['Fields']`), ne tečkou.

## Symptom

- Numbers in the list update correctly, except that nobody ever drops to zero.
- A config loaded with `ConvertFrom-Json -AsHashtable` fails with *The property 'Fields' cannot be found on this object* as soon as an optional key is left out.

## Cause

PowerShell resolves dot access on a dictionary against its keys first and falls back to .NET properties. If neither exists, strict mode turns the result into an error.

```powershell
$values = @{ User = 5; Count = 0 }
$values.Count        # 0  - the column value
$values.Keys.Count   # 2  - the number of keys

Set-StrictMode -Version 3.0
$cfg = @{ List = 'Invoices' }
$cfg['Fields']       # $null
$cfg.Fields          # throws
```

## Fix

- Emptiness: `$h.Keys.Count -eq 0`.
- Optional keys: `$h['Name']` or `$h.ContainsKey('Name')`.
- The same shadowing applies to `Keys`, `Values` and `Item`. If a key itself can be called `Keys`, use `$h.psbase.Keys.Count`. If a column can have one of those names, test with real column names, not with neutral ones like `TaskCount`.
