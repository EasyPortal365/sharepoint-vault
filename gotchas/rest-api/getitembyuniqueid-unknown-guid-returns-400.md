---
title: GetItemByUniqueId on an unknown GUID returns 400 ArgumentException, not 404
short-title: GetItemByUniqueId on an unknown GUID returns 400
summary: "`GetList(…)/GetItemByUniqueId('<guid>')` answers a GUID that no item has with HTTP 400 and `-2147024809, System.ArgumentException` (\"Value does not fall within the expected range.\"), so code that treats only 404 as \"gone\" reports a generic failure"
tags: [rest-api, files, uniqueid, error-handling]
applies-to: SharePoint Online REST – list items addressed by UniqueId
last-reviewed: 2026-12-27
---

# GetItemByUniqueId on an unknown GUID returns 400, not 404

> **Bottom line.** For a GUID that no item in the list has, `GetItemByUniqueId` returns **400** with code `-2147024809, System.ArgumentException`, not 404. If your code remembers a file's `UniqueId`, treat this answer as "the file is gone" – match the code, not the message text. A file that was recycled and uploaded again has a [new `UniqueId`](sharing-links-survive-rename-not-reupload.md), so the old one is unknown.
>
> **Ve zkratce.** Na `UniqueId`, které v seznamu žádná položka nemá, odpoví `GetItemByUniqueId` chybou **400** s kódem `-2147024809`, ne 404. Kdo za „soubor už není“ bere jen 404, ukáže uživateli obecnou chybu.

## Symptom

A screen keeps the `UniqueId` of each file and checks it again before moving or updating the file. Unit tests with a fake server that answers 404 for a missing file pass, but the real service answers 400, so a check that treats only 404 as "gone" falls through to the generic "the request failed" branch.

## Measured

SharePoint Online, December 2026, with a GUID that no item has:

```
GET <web>/_api/web/GetList('<server-relative library>')/GetItemByUniqueId('00000000-0000-0000-0000-000000000001')?$select=Id,FileRef,Modified

400
{"odata.error":{"code":"-2147024809, System.ArgumentException",
  "message":{"lang":"…","value":"Value does not fall within the expected range."}}}
```

## Rule

```ts
try {
  item = await get(list + "/GetItemByUniqueId('" + guid + "')?$select=Id,FileRef,Modified");
} catch (e) {
  const msg = String(e);
  if (msg.indexOf('-2147024809') !== -1 || msg.indexOf('HTTP 404') !== -1) throw documentChanged();
  throw e;
}
```

Make the fake SharePoint in your tests answer the same way, otherwise the test proves a behaviour the server does not have.

## Related

- [A long file name fails with 400 "maxUrlLength"](request-path-over-400-characters-needs-alias-parameters.md) – another 400 that is easy to mistake for something else.
