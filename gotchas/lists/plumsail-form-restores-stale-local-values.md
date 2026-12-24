---
title: A Plumsail form can restore stale values from the browser over the saved item
short-title: Plumsail form restores stale local values
summary: An edit form kept field values in localStorage per item and restored them over the server data; a disabled rich text field is only covered, so the editor under it stays editable
tags: [lists, plumsail, forms, localstorage, data-loss, rich-text]
applies-to: SharePoint Online, Plumsail Forms (SharePoint forms)
last-reviewed: 2026-12-24
---

# A Plumsail form can restore stale values from the browser over the saved item

> **Bottom line.** An edit form that keeps a local copy of its fields shows you the browser's values, not the item's. If the item changed since, saving can write the old values back. For items in a final state, delete the local copy in `spBeforeRender`. And a disabled rich text field is only covered by an overlay: the editor underneath stays editable.
>
> **Ve zkratce.** Editační formulář, který si drží místní kopii polí, ukazuje hodnoty z prohlížeče, ne z položky. Pokud se položka mezitím změnila, uložení může vrátit staré hodnoty. U položek v konečném stavu smažte místní kopii v `spBeforeRender`. Zamčené pole s formátovaným textem je navíc jen překryté: editor pod ním zůstává upravitelný.

## Symptom

A list item has a Yes/No column set to Yes. REST returns `true`, the form context carries `"1"`, yet the form reads `false`:

```js
fd.spFormCtx.ListData.boolSubmitted   // "1"
fd.field("boolSubmitted").value       // false
```

Another item in the same list reads correctly. Any logic that depends on the value (locking a submitted form, for example) silently takes the wrong branch, and only for people who opened that item earlier in the same browser.

## Cause

The form stores each field in `localStorage` under a key built from the list URL, the item ID and the field name:

```
fd_sites/<site>/Lists/<list>_<itemId>_<fieldName>
```

The keys were there after merely opening the form, without a save. On the next open the stored value won over the server value; after the keys were removed, the same item read correctly. We did not save the form in that state, so writing the old values back is the expected consequence, not a measured one.

## Fix

Drop the local copy before the fields render, for items that nobody should be continuing as a draft:

```js
fd.spBeforeRender((ctx) => {
  const data = (ctx && ctx.ListData) || (fd.spFormCtx && fd.spFormCtx.ListData) || {};
  if (String(data.boolSubmitted) !== "1") return;
  const id = new URLSearchParams(location.search).get("item");
  if (!id) return;
  Object.keys(localStorage)
    .filter((key) => key.startsWith("fd_") && key.includes("/<list>_" + id + "_"))
    .forEach((key) => localStorage.removeItem(key));
});
```

Drafts of unsubmitted items are left alone, because the handler returns early for them.

## Second trap: a disabled rich text field

`fd.field("Notes").disabled = true` on an enhanced rich text field draws a `.fd-editor-overlay` over the editor. The mouse is blocked, but the body of the iframe still reports `isContentEditable === true` and the iframe keeps `tabIndex` 0. The overlay sits on top of the whole editor, so expect a long answer to be hard to scroll as well (inferred from the layout, not measured).

Switch the editor itself to read-only, and only then hide the overlay:

```js
const el = field.$el;
const body = el.querySelector("iframe.k-content").contentDocument.body;
body.contentEditable = "false";
el.classList.add("read-only-answer"); // CSS: .read-only-answer .fd-editor-overlay { display: none }
```

The editors initialise late, so repeat the check for several seconds after `spRendered`.

## Not a security boundary

All of this protects people from accidents in the form. Someone with edit permission on the item can still change every column through the list or REST. Keep version history on.
