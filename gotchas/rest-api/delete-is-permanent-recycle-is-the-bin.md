---
title: REST DELETE on a list item is permanent — recycle() is the bin
short-title: REST `DELETE` on an item is permanent
summary: The usual delete call skips BOTH recycle bins; `/items(id)/recycle()` is what a “restorable for 93 days” promise needs
tags: [rest-api, lists, data-loss, retention]
applies-to: SharePoint Online
last-reviewed: 2027-01-02
---

# REST `DELETE` on a list item is permanent — `recycle()` is the bin

> **Bottom line.** `X-HTTP-Method: DELETE` on `/items(id)` removes the item **for good**: it shows up in neither the site recycle bin nor the site-collection one. If your UI promises "it goes to the recycle bin, you can restore it", you must call `POST /items(id)/recycle()` instead.
>
> **Ve zkratce.** `X-HTTP-Method: DELETE` na `/items(id)` maže položku **natrvalo** – není pak ani v koši webu, ani v koši kolekce. Když UI slibuje „jde to do koše, dá se to obnovit“, musí se volat `POST /items(id)/recycle()`.

## Symptom

A cleanup/retention feature deletes rows with the usual REST call and the UI says the rows went to the recycle bin. The admin opens the recycle bin to restore one — and it is empty. The data is gone.

## What is actually going on

Two different operations that look the same from the caller's side:

```http
POST /_api/web/lists/getbytitle('X')/items(42)
IF-MATCH: *
X-HTTP-Method: DELETE
```

deletes the item **permanently** (HTTP 200/204, nothing in either bin), while

```http
POST /_api/web/lists/getbytitle('X')/items(42)/recycle()
Accept: application/json;odata=nometadata
```

moves it to the **site recycle bin** (HTTP 200, returns the new recycle-bin **GUID**) where it appears as `ItemType 3` and can be restored for the tenant's retention window (93 days by default in SharePoint Online).

Measured 2026-09-19 on SharePoint Online, modern list, item created and removed in the same session; `/_api/web/recyclebin` and `/_api/site/recyclebin` were both queried right after each call.

Note that the list UI behaves differently from the API here — deleting a row in the browser recycles it, which is why the API's behaviour surprises people.

## Fix

```js
// permanent — use only when you mean it
await fetch(`${list}/items(${id})`, {
  method: 'POST',
  headers: { 'IF-MATCH': '*', 'X-HTTP-Method': 'DELETE' }
});

// recoverable — what "it goes to the recycle bin" means
const res = await fetch(`${list}/items(${id})/recycle()`, {
  method: 'POST',
  headers: { Accept: 'application/json;odata=nometadata' }
});
// res.ok → body is the recycle-bin item GUID
```

Verify it rather than trusting the call name:

```http
GET /_api/web/recyclebin?$select=Title,ItemType,DeletedDate&$top=10&$orderby=DeletedDate desc
```

## Undoing your own recycle

Keep the GUID from the `recycle()` response. If a multi-item delete fails halfway, put back what is already in the bin:

```http
POST /_api/web/RecycleBin('<guid>')/restore()
```

Measured 2026-12-25 on a list item: the restored item keeps the same `Id`, `Modified` and editor, so lookups and "unchanged since" checks still hold. Before deleting several related items, read `GetList(...)/EffectiveBasePermissions` for every list involved (`DeleteListItems` = `Low & 0x8`) — an append-only list returns 403 to members but works fine for the admin who tests it.

## Microsoft Graph does the opposite

`DELETE /sites/{site-id}/lists/{list-id}/items/{item-id}` in Microsoft Graph **recycles** the item. Measured 2027-01-02 with an app-only identity that holds `Lists.SelectedOperations.Selected` and the `write` role on one list: right after the 204 the item was in the site-collection recycle bin, deleted by "SharePoint App". So a retention job that moves from SharePoint REST to Graph silently keeps the data for up to another 93 days, and the app itself cannot see the bin to notice.

If the data must not outlive the delete and the list has **no versioning**, blank the columns first and delete second:

```http
PATCH  /sites/{site-id}/lists/{list-id}/items/{item-id}/fields   { "Title": "deleted", "Data": null }
DELETE /sites/{site-id}/lists/{list-id}/items/{item-id}
```

Checked by restoring the item from the bin and reading it: the columns were empty. Keep the column your cleanup filters on, so a failed delete is picked up by the next run. With versioning on, the old values stay in the versions and this does not help.

## Why it bites

The wording in a UI is a promise about the data, and it is as binding as the feature itself. A retention or wipe screen that says "restorable for 93 days" over a permanent delete is worse than one that admits the delete is final — the admin makes different decisions based on it.

Two habits that catch this class of bug:

- After a destructive feature works, **open the recycle bin** and look. The delete returning 200 tells you nothing about where the item went.
- When you write a sentence about a data property (immutable, encrypted, restorable, retained for N days), find the line of code that makes it true. If there isn't one, change the sentence or write the code.

## See also

- [Get lists by URL, not by title](get-list-by-url-not-by-title.md) — the other half of a safe delete call is addressing the right list.
