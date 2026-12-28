---
title: An older app version deletes the JSON keys it does not know
short-title: Older version drops unknown JSON keys
summary: A MERGE leaves unsent columns alone, but a JSON column is always written whole; code that rebuilds the object from known keys erases everything a newer version added
tags: [spfx, lists, json, versioning, data-loss]
applies-to: SharePoint Online (apps that store JSON in a multi-line text column)
last-reviewed: 2026-12-28
---

# An older app version deletes the JSON keys it does not know

> **Bottom line.** Adding a new *column* is safe while two versions of your app are in use: the older one does not send it, and a `MERGE` leaves it alone. Adding a new *key* to a JSON value in an existing column is not. The older version reads the JSON, keeps the keys it knows, and writes the whole value back on the next save. The new data is gone, with no error. Carry unknown keys through every read and save, and put data you cannot afford to lose in its own column.
>
> **Ve zkratce.** Nový *sloupec* je bezpečný, i když běží dvě verze aplikace: starší ho neposílá a `MERGE` ho nechá být. Nový *klíč* v JSONu ve stávajícím sloupci bezpečný není. Starší verze JSON přečte, nechá si klíče, které zná, a při dalším uložení zapíše celou hodnotu zpátky. Nový údaj zmizí bez chyby. Neznámé klíče proto přenášejte přes každé čtení a uložení a důležitý údaj dejte do vlastního sloupce.

## Symptom

A value entered in the new version disappears later. Nobody deleted it, there is no failed request, and the item's version history shows an ordinary save of something else on the same record.

It happens when two versions of the app write to the same list: a browser tab left open since before the update, a site that has not been updated yet, or a rollback.

## Cause

[`MERGE` leaves every property you do not send unchanged](https://learn.microsoft.com/sharepoint/dev/sp-add-ins/get-to-know-the-sharepoint-rest-service), but it works per column. A JSON value is one column, so the whole text is replaced. Defensive parsing makes it worse, because it usually rebuilds each object from a fixed set of keys:

```ts
// Loses everything this version has never heard of
const rows = JSON.parse(raw).map(r => ({ amount: Number(r.amount) || 0, date: r.date || '' }));
```

The same happens with settings when a form saves a nested object as a whole and the merge is shallow:

```ts
const merged = { ...fresh, ...patch };   // patch.voice replaces fresh.voice completely
```

## Fix

Validate the keys you know and keep the rest:

```ts
const rows = JSON.parse(raw).map(r => ({ ...r, amount: Number(r.amount) || 0, date: r.date || '' }));

const merged = { ...fresh, ...patch };
if (patch.voice) merged.voice = { ...(fresh.voice || {}), ...patch.voice };
```

- This protects only from the version that contains the fix. Versions already in use keep dropping keys, so ship the tolerant reader **before** the first new key.
- If the value matters (money, dates, permissions), use a separate column instead of a new key.
- Add a test that parses JSON with an unknown key, saves it, and expects the key to survive.

## Related

- [An unparseable JSON column is not an empty column](unparseable-json-column-is-not-an-empty-column.md)
