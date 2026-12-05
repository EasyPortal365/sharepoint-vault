---
title: "Library ItemCount is not the number of files the user sees"
summary: ItemCount counts folders and items the current user does not get back from the list; read the items with the user's token and drop FSObjType 1 for a real "documents" count
tags: [rest-api, lists, libraries, permissions, counting]
applies-to: SharePoint Online REST
last-reviewed: 2026-12-05
---

# Library ItemCount is not the number of files the user sees

> **Bottom line.** `GetList(...)?$select=ItemCount` is the number of all list items – folders included, and items the caller does not get back from the list (measured: 33 against 30 files + 1 folder returned to the same user). Matching "Site contents" proves nothing: it shows the same number. To tell a user how many documents a library holds, read the items with their token and count only `FSObjType = 0`.
>
> **Ve zkratce.** `ItemCount` knihovny jsou všechny položky seznamu – i složky a položky, které čtenáři seznam nevrátí (naměřeno 33 proti 30 souborům + 1 složce vráceným témuž uživateli). Že sedí s Obsahem webu, nic nedokazuje, ukazuje totéž číslo. Počet dokumentů pro uživatele = položky čtené jeho tokenem s `FSObjType = 0`.

## Symptom

An assistant answers "the library has 33 documents". The user opens the library and sees 30 files and one folder. Asked "how many Word files?", there is no way to answer from `ItemCount` at all.

## Why

- Folders are list items, so they are in `ItemCount`.
- `ItemCount` is a property of the list, not a query result, so do not assume it is limited to what the caller may read. In our measurement two items were counted that the user's own `/items` read did not return; likely causes are unique permissions or files that were never checked in (not determined).

## Fix

```http
GET {web}/_api/web/GetList(@a1)/items?@a1='{server-relative library url}'&$select=FSObjType,FileLeafRef&$top=5000
```

- Count rows with `FSObjType === 0` as files, `1` as folders. The response is already trimmed to the caller.
- Group `FileLeafRef` by extension for a "by type" breakdown at no extra cost.
- Above 5,000 items, or if the read fails, fall back to `ItemCount` and say "items (folders included)", never "documents". A search `TotalRows` is an estimate and must be labelled as one.

## Related

- [A page-size cap reported as a finding](page-size-cap-reported-as-a-result.md) – a capped read is not a total either.
