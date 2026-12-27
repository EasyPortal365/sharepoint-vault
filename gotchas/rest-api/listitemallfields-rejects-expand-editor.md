---
title: "`ListItemAllFields?$expand=Editor` on a file returns 400 – read `ModifiedBy` from the file instead"
short-title: "`ListItemAllFields` rejects `$expand=Editor`"
summary: "`GetFileByServerRelativePath(...)/ListItemAllFields?$expand=Editor` fails with HTTP 400 for every file, although the same expand works on list items; use `?$select=TimeLastModified,ModifiedBy/Id,ModifiedBy/Title&$expand=ModifiedBy` on the file"
tags: [rest-api, files, odata]
applies-to: SharePoint Online
last-reviewed: 2026-12-27
---

# `ListItemAllFields?$expand=Editor` on a file returns 400 – read `ModifiedBy` from the file instead

> **Bottom line.** You cannot expand the `Editor` person field through a file's `ListItemAllFields`. Take the last editor from the file itself with `$expand=ModifiedBy`. You also get `TimeLastModified` in UTC.
>
> **Ve zkratce.** Přes `ListItemAllFields` souboru pole `Editor` rozbalit nejde. Posledního autora čti přímo ze souboru přes `$expand=ModifiedBy`. Navíc dostaneš `TimeLastModified` v UTC.

## Symptom

```
GET /_api/web/GetFileByServerRelativePath(decodedurl='/sites/team/SiteAssets/page.html')
    /ListItemAllFields?$select=EditorId,Editor/Id,Editor/Title&$expand=Editor
→ 400  "The query $expand to field Editor is not valid." (wording is localized)
```

It fails for a file in Site Assets and for a site page alike, with `nometadata` and `verbose`. The same `$expand=Editor` on `/items(1)` works, so the query looks correct in a review.

## Fix

```
GET /_api/web/GetFileByServerRelativePath(decodedurl='/sites/team/SiteAssets/page.html')
    ?$select=TimeLastModified,ModifiedBy/Id,ModifiedBy/Title&$expand=ModifiedBy
→ 200  { "TimeLastModified": "2026-12-27T12:47:24Z", "ModifiedBy": { "Id": 15, "Title": "..." } }
```

If the id is enough, `ListItemAllFields?$select=EditorId` without the expand also works.

A unit test that asserts the URL text does not catch this: it confirms the wrong query. Make the fake HTTP layer return 400 for this shape and test what the screen shows.

## Related

- [ListItemAllFields dates are web-local without Z](listitemallfields-dates-are-web-local-without-z.md)
- [A folder's Files collection rejects a two-level expand](folder-files-reject-a-two-level-expand.md)
