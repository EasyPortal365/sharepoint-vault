---
title: Clearing a list column leaves the old value in the item's version history
short-title: Clearing a list column leaves the old value in item versions
summary: "A moved or blanked value stays readable in `/versions`; `versions/recycleAll` moves old item versions to the recycle bin, `deleteAll` is not implemented; measured, on lists where nobody had asked for versioning"
tags: [lists, versioning, rest-api, privacy, permissions, recycle-bin, cleanup]
applies-to: SharePoint Online
last-reviewed: 2027-01-02
---

# Clearing a list column leaves the old value in the item's version history

> **Bottom line.** If you move personal or confidential data out of a list column — blank it, mask it, or split it into a restricted list — the previous value is still there, in the item's version history, for everyone whose permission level includes *View Versions* (the built-in Read level does). After the update, call `POST …/items(<id>)/versions/recycleAll`. The obvious-looking `versions/deleteAll` returns `500 NotImplementedException`.
>
> **Ve zkratce.** Když ze sloupce seznamu odeberete osobní nebo důvěrný údaj, předchozí hodnota zůstane v historii verzí položky a přečte ji každý, kdo smí zobrazovat verze (úroveň Čtení to smí). Po zápisu proto zavolejte `POST …/items(<id>)/versions/recycleAll`. Metoda `versions/deleteAll` vrací `500 NotImplementedException`.

## Symptom

You rewrote a column so that readers no longer see the sensitive part, checked the item, and the value is gone. A reader opens the version history — or asks for `/versions` — and gets the whole original back.

It is easy to miss because nobody turned versioning on. Lists an app creates over REST can have it anyway; on the tenant measured here, all five lists checked reported `EnableVersioning: true` and `MajorVersionLimit: 50`, although the code that created them never mentioned versioning. Check it, do not assume it:

```http
GET /_api/web/GetList('/sites/team/Lists/Requests')?$select=EnableVersioning,MajorVersionLimit
GET /_api/web/GetList('/sites/team/Lists/Requests')/items(12)/versions?$select=VersionId,VersionLabel,IsCurrentVersion
```

## The calls, measured (2027-01-02, SharePoint Online)

A generic list with versioning on, an item with versions `1.0`–`4.0`:

| Call | Result | Versions left | Recoverable |
|---|---|---|---|
| `POST …/items(<id>)/versions/recycleAll` | `200` | `4.0` | yes, site recycle bin, `ItemType 8` |
| `POST …/items(<id>)/versions(512)` + `X-HTTP-Method: DELETE` | `200` | `4.0, 3.0, 2.0` | no |
| `POST …/items(<id>)/versions(1024)/deleteObject` | `200` | `4.0, 3.0, 1.0` | not found in the recycle bin |
| `POST …/items(<id>)/versions/deleteAll` | `500` `System.NotImplementedException` | unchanged | – |

`recycleAll` keeps the current version and its content. The number in `versions(…)` is `major * 512`. All calls need a request digest.

One trap while testing: `DELETE` on a version that no longer exists also returns `200`. Re-read `/versions` instead of trusting the status.

## Order of work

1. Write the sensitive part to the restricted place.
2. **Read it back** and compare.
3. Only then overwrite the original column.
4. `versions/recycleAll` on the same item, and treat a failure as "not done", not as a warning.

The recycled versions stay in the site recycle bin for up to 93 days. Site collection administrators can read and restore them there. Who else sees them was not measured here, so check the recycle bin under a reader account, and delete those entries from the bin if the value must be gone for good.

## Related

- [Read includes old versions, and Contribute includes delete](../permissions/read-includes-old-versions-and-contribute-includes-delete.md)
- [A version is a full copy, not a delta](a-version-is-a-full-copy-not-a-delta.md)
- [`RecycleByID` sends a file version to the recycle bin](../rest-api/recycle-file-versions-instead-of-deleting-them.md)
