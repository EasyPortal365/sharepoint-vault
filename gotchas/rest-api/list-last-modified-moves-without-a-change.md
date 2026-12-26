---
title: "`LastItemModifiedDate` can move although nothing was written; ask the change log"
summary: Comparing `LastItemModifiedDate` before and after a test run gives false alarms; `GetChanges` with a `ChangeTokenStart` says whether items, fields, views or role assignments really changed
tags: [rest-api, lists, diagnostics, testing]
applies-to: SharePoint Online
last-reviewed: 2026-12-26
---

# `LastItemModifiedDate` can move although nothing was written; ask the change log

> **Bottom line.** Do not use a list's `LastItemModifiedDate` as proof that a script or an app wrote something. We saw it jump on six lists during a session with REST writes blocked, while item `Modified` values, `LastItemUserModifiedDate` and the list's change log stayed the same. `GetChanges` is the evidence.
>
> **Ve zkratce.** `LastItemModifiedDate` seznamu není důkaz, že skript nebo aplikace něco zapsaly. Na šesti seznamech poskočil při běhu se zablokovanými zápisy přes REST, přestože `Modified` položek, `LastItemUserModifiedDate` ani protokol změn se nezměnily. Důkaz dá `GetChanges`.

## Symptom

You snapshot the lists of a site, run something that must not write (a read-only test, an older app version with writes intercepted) and compare. Several lists report a newer `LastItemModifiedDate`, some of them empty for months. It looks like a write slipped through.

## What we measured

| Signal | Result |
|---|---|
| `LastItemModifiedDate` | moved on 6 of 39 lists |
| `ItemCount`, `Modified` of the newest items | same |
| `LastItemUserModifiedDate` | days to months old |
| `GetChanges` since before the run | 0 changes on all 6 lists |
| `GetChanges` on a list that really was written to | 12 item changes (control) |

A second run, with CSOM blocked too, sent no write to these lists and did not move the value again.

Microsoft confirms the general behaviour: the property [may also be updated by system events](https://learn.microsoft.com/troubleshoot/sharepoint/lists-and-libraries/modified-date-site-contents-not-accurate), and `LastItemUserModifiedDate` was added to track user changes. Which system event moved it in our case, we do not know.

## How to check

`GetChanges` is a `POST`, but it only reads. Build the start token from the list id and .NET ticks:

```js
const ticks = iso => String(BigInt(new Date(iso).getTime()) * 10000n + 621355968000000000n);
const start = `1;3;${listId};${ticks('2026-01-31T17:00:00Z')};-1`;   // 3 = list scope

const res = await fetch(`${webUrl}/_api/web/lists(guid'${listId}')/getchanges`, {
  method: 'POST',
  headers: {
    Accept: 'application/json;odata=verbose',
    'Content-Type': 'application/json;odata=verbose',
    'X-RequestDigest': digest            // not needed with a bearer token
  },
  body: JSON.stringify({ query: {
    __metadata: { type: 'SP.ChangeQuery' },
    Add: true, Update: true, SystemUpdate: true, DeleteObject: true, Rename: true,
    RoleAssignmentAdd: true, RoleAssignmentDelete: true,
    Item: true, List: true, View: true, Field: true, SecurityPolicy: true,
    ChangeTokenStart: { __metadata: { type: 'SP.ChangeToken' }, StringValue: start }
  } })
});
const changes = (await res.json()).d.results;   // Time, ChangeType, ItemId, __metadata.type
```

- Always query one list you know has changed as well. Zero everywhere may only mean a wrong token.
- Keep `SystemUpdate` on, so that silent updates are included.
- Check soon after the run. Older documentation gives the change log 60 days, and an expired token [reportedly returns no error](https://learn.microsoft.com/answers/a/12219144), only fewer changes.

## Related trap: intercepting `fetch` by `/_api/`

A guard that blocks non-`GET` calls whose URL contains `/_api/` lets CSOM through. `/_vti_bin/client.svc/ProcessQuery` can write too, so block it as well.
