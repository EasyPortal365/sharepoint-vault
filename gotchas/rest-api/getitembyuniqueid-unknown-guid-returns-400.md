---
title: GetItemByUniqueId for a file that no longer exists returns 400 ArgumentException, not 404
short-title: GetItemByUniqueId on an unknown GUID returns 400
summary: "`GetList(…)/GetItemByUniqueId('<guid>')` answers an unknown GUID with HTTP 400 and `-2147024809, System.ArgumentException` (\"Value does not fall within the expected range.\"), so code that treats only 404 as \"gone\" reports a generic failure for a deleted or re-uploaded file"
tags: [rest-api, files, uniqueid, error-handling]
applies-to: SharePoint Online REST – list items addressed by UniqueId
last-reviewed: 2026-12-27
---

# GetItemByUniqueId on an unknown GUID returns 400, not 404

> **Bottom line.** When the GUID does not exist in the list – the file was deleted, or deleted and uploaded again under the same name, which gives it a new `UniqueId` – `GetItemByUniqueId` returns **400** with code `-2147024809, System.ArgumentException`, not 404. Match the code (the message text follows the site language) and treat it as "the item is gone".
>
> **Ve zkratce.** Na neznámé `UniqueId` (soubor někdo smazal, nebo smazal a nahrál znovu pod stejným jménem) odpoví `GetItemByUniqueId` chybou **400** s kódem `-2147024809`, ne 404. Kdo za „soubor už není“ bere jen 404, ukáže uživateli obecnou chybu.

## Symptom

A screen keeps the `UniqueId` of each file and checks it again before moving or updating the file. Unit tests with a fake server that answers 404 pass, but on a real site a replaced document produces a generic "the request failed" message.

## Measured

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
