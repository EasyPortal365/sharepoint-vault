---
title: A document open in Word blocks updates to its list item with 423 — check LockedByUser before you write
short-title: File open in Word blocks item updates (423)
summary: "PATCH and ValidateUpdateListItem both fail with `423 -2147018894` while Word holds the file; `File/LockedByUser` tells you who, before anything is written"
tags: [rest-api, document-library, file-lock, co-authoring, workflow]
applies-to: "SharePoint Online REST, document library list items, Word co-authoring (shared) lock – measured with Word for the web"
last-reviewed: 2026-12-09
---

# A document open in Word blocks updates to its list item with 423

> **Bottom line.** While someone has a document open in Word for the web (measured; desktop Word takes the same kind of shared lock, not measured here), SharePoint refuses changes to the **columns of its list item**: `PATCH …/items(id)` and `…/items(id)/ValidateUpdateListItem` (even with `bNewDocumentUpdate: true`) both return `423` with code `-2147018894` ("The file … is locked for shared use by …"). This also happens when the user who clicks has the file open themselves. There is no REST way around the lock. If your process writes something else first (an audit or history row, a task), that write stays behind for a change that never happened. Read `GET …/items(id)/File/LockedByUser` before the first write: it returns the lock holder, or `{"odata.null":true}` when the file is free.
>
> **Ve zkratce.** Dokud má někdo dokument otevřený ve Wordu pro web (naměřeno; desktopový Word bere stejný sdílený zámek, ten jsme neměřili), SharePoint odmítne změnu **sloupců jeho položky**: `PATCH …/items(id)` i `…/items(id)/ValidateUpdateListItem` (i s `bNewDocumentUpdate: true`) vrátí `423` s kódem `-2147018894`. Platí to i pro toho, kdo má soubor otevřený sám. Přes REST se zámek obejít nedá. Když proces předtím zapsal něco jiného (záznam do historie, úkol), zůstane po změně, která se nestala. Před prvním zápisem přečtěte `GET …/items(id)/File/LockedByUser`: vrátí držitele zámku, nebo `{"odata.null":true}`, když je soubor volný.

## Symptom

A document workflow app logs "QT check passed" to a history list, then sets the step on the document's list item. The history showed the same "passed" entry four times within six minutes, while the document stayed in the QT step. The reviewer had the document open in Word and clicked again each time nothing seemed to happen.

## What the API does (measured)

Document open in Word for the web by the same account that calls the API:

```http
PATCH /_api/web/GetList('/sites/x/Drafts')/items(183)        → 423
POST  /_api/web/GetList('/sites/x/Drafts')/items(183)/ValidateUpdateListItem
      { "formValues": [...], "bNewDocumentUpdate": true }    → 423
```

Both bodies are the same:

```json
{"odata.error":{"code":"-2147018894, Microsoft.SharePoint.SPException",
 "message":{"value":"The file \"https://…/Drafts/doc.docx\" is locked for shared use by user@contoso.onmicrosoft."}}}
```

The account name in the message can come back cut off (note the trailing `onmicrosoft.`), so don't rely on parsing it.

```http
GET /_api/web/GetList('/sites/x/Drafts')/items(183)/File/LockedByUser?$select=Title,Email
  locked → {"Title":"Jana Novak","Email":"jana@contoso.com"}
  free   → {"odata.null":true}
```

## Fix

1. Before the first write of a multi-step action, read `File/LockedByUser`. If it returns a user, stop and say who holds the document: "Jana Novak has the document open in Word – close it and try again."
2. Also map a `423` from the item update to that sentence. The file can be opened between the check and the write.
3. Don't fix this only by reordering writes ("item first, history second"). That opens the opposite hole: if the history write fails after the item was updated, a retry is refused because the transition already happened, and the history entry is lost for good.
4. Guard the button with a ref (`if (running.current) return`) and not only `disabled={busy}`: the second click can arrive before React re-renders.
