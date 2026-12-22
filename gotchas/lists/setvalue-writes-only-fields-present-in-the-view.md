---
title: "`setValue` writes only the fields that are in the current view — the rest is skipped with a success toast"
short-title: "`setValue` skips fields missing from the view"
summary: "A formatter button updates the visible fields, silently ignores the others and still says \"Updated\"; add them to every view"
tags: [lists, column-formatting, view-formatting]
applies-to: SharePoint Online
last-reviewed: 2026-12-22
---

# `setValue` writes only the fields that are in the current view — the rest is skipped with a success toast

> **Bottom line.** A `customRowAction: setValue` button that writes several columns updates only those present in the current view; the missing ones are skipped without an error, and the toast still reports success. Every column the button writes must be a view field in every view where the button appears.
>
> **Ve zkratce.** Tlačítko s `customRowAction: setValue`, které zapisuje víc sloupců, uloží jen ty, které jsou v aktuálním pohledu; ostatní bez chyby přeskočí a hláška přesto oznámí úspěch. Každý sloupec, který tlačítko zapisuje, musí být v každém pohledu, kde se tlačítko ukazuje.

## Symptom

An approval button sets a status, the approver and the date in one go:

```jsonc
"customRowAction": {
  "action": "setValue",
  "actionInput": { "Status": "Approved", "ApprovedBy": "@me", "ApprovedOn": "@now" }
}
```

The click works, the toast says the item was updated and `Status` changes. `ApprovedBy` and `ApprovedOn` stay empty. It looks as if `@me` or `@now` were not supported — they are.

## Cause

Observed live: with the same item and the same JSON, only `Status` was saved while the view contained just that column. After adding `ApprovedBy` and `ApprovedOn` to the view, all three were saved. The likely reason is that the formatter works with the row data of the view, so a column that is not part of it is dropped from the update.

## Fix

Add every column the button writes to `ViewFields` of each view that shows the button column. Do the same for columns used only in a visibility condition such as `[$Owner.email] == @me`; that part is a precaution, not something measured here.

```http
POST /_api/web/lists(guid'<listId>')/views(guid'<viewId>')/viewfields/addviewfield('ApprovedOn')
```

## Notes

- Verify by reading the item back, not by the toast.
- Hiding the button from other people is a convenience, not a permission: anyone who can edit the item can set the same status in the form.
