---
title: "A list web part on a page ignores the view's `ColumnWidth` — use a `rowFormatter` for narrow columns"
short-title: "List web part ignores `ColumnWidth`"
summary: "Widths stored in the view apply on the list page but not in the List web part, so buttons get cut off; a rowFormatter adapts"
tags: [lists, view-formatting, pages]
applies-to: SharePoint Online
last-reviewed: 2026-12-22
---

# A list web part on a page ignores the view's `ColumnWidth` — use a `rowFormatter` for narrow columns

> **Bottom line.** Column widths saved in a view (`ColumnWidth`) were stored correctly, yet the List web part on a modern page rendered its own default widths. In a half-width section the last column — typically the action buttons — is cut off. For views meant for a page, format the whole row with `rowFormatter`.
>
> **Ve zkratce.** Šířky sloupců uložené v zobrazení (`ColumnWidth`) se uložily správně, ale webová část Seznam na moderní stránce vykreslila vlastní výchozí šířky. V sekci na půl šířky se pak poslední sloupec – typicky tlačítka – usekne. Zobrazení určené pro stránku proto formátuj po celých řádcích přes `rowFormatter`.

## Symptom

A view has a 200 px title column saved over REST:

```http
POST /_api/web/lists(guid'<listId>')/views(guid'<viewId>')
X-HTTP-Method: MERGE

{ "ColumnWidth": "<FieldRef Name=\"LinkTitle\" width=\"200\" />" }
```

Reading the view back returns the value. In the web part the title column came out about 300 px wide with a stored width of 200 and 230 in one list and 320 in another, and the columns after it slid out of sight in a narrow section.

## Fix

Create a separate view for the page and lay the row out yourself. A flex row fills whatever width the section has:

```jsonc
{
  "$schema": "https://developer.microsoft.com/json-schemas/sp/v2/view-formatting.schema.json",
  "hideColumnHeader": true,
  "hideSelection": true,
  "rowFormatter": {
    "elmType": "div",
    "style": { "display": "flex", "align-items": "center", "width": "100%", "padding": "10px 4px" },
    "children": [
      { "elmType": "button", "customRowAction": { "action": "defaultClick" }, "txtContent": "[$Title]",
        "style": { "flex-grow": "1", "min-width": "0", "white-space": "normal", "text-align": "left", "border": "none", "background-color": "transparent" } },
      { "elmType": "div", "style": { "flex-shrink": "0" }, "txtContent": "[$Status]" }
    ]
  }
}
```

Every column the row reads must still be in the view's `ViewFields`.

## Notes

- Observed in one tenant, on two lists, with widths read off screenshots. Both views also carried a small view formatter (`hideSelection`), so a plain view was not tested separately. Re-check in your tenant.
- The JSON above is a shortened version of the row that was used.
- The row formatter goes through the view's schema XML, so `&` and `<` need care — see [View formatting JSON can't contain `<` or `&`](view-formatter-rejects-angle-bracket-and-ampersand.md).
