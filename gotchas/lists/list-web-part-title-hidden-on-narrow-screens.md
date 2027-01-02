---
title: The List web part hides its title on narrow screens — and `calc()` cannot bring it back
short-title: List web part title disappears on phones
summary: On narrow screens list titles vanish; add a caption in row 0. `calc()` with `vw` in a formatter blanks the row
tags: [lists, view-formatting, pages, mobile]
applies-to: SharePoint Online
last-reviewed: 2027-01-02
---

# The List web part hides its title on narrow screens — and `calc()` cannot bring it back

> **Bottom line.** On a modern page opened at phone width, the List web part does not render its title, so two or three lists stacked under each other become anonymous rows. Put a one-line caption into the first row of the view (`@rowIndex == 0`). Do not try to show it only on phones with `calc(… - 100vw)`: the formatter rejects the value and the whole row renders empty.
>
> **Ve zkratce.** Na telefonu část se seznamem nevykreslí svůj název, takže několik seznamů pod sebou nejde rozeznat. Do prvního řádku pohledu dej krátký popisek (`@rowIndex == 0`). Nezkoušej ho ukázat jen na telefonu přes `calc(… - 100vw)`: formátování hodnotu odmítne a celý řádek zůstane prázdný.

## Symptom

- A page with several List web parts looks right on a desktop. At 390 px the rows are there, the list titles are not. They are missing from the DOM, not just clipped.
- After adding a "phone only" caption through a clever `max-height`, the **first item of every list disappears**, on desktop as well. No error is shown.

## Cause

The narrow layout of the web part omits the title. Related dead ends, all tried on a live page:

| Attempt | Result |
|---|---|
| Empty web part title plus a Text web part above | the empty title falls back to the **list name**, so desktop shows two headings |
| Non-breaking space as the title | no second heading, but a large blank gap above the rows |
| `"max-height": "calc((640px - 100vw) * 999)"`, `"calc(640px - 100vw)"`, the same idea in `height` | the element fails and takes the **entire row** with it |
| Fabric classes such as `ms-hiddenLgUp` | no effect on the page |

## Fix

Keep the web part title for desktop and add a caption that reads well in both places. It complements the title on a desktop and stands in for it on a phone. This is the `rowFormatter` value:

```json
{
  "elmType": "div",
  "style": { "display": "flex", "flex-direction": "column", "width": "100%" },
  "children": [
    {
      "elmType": "div",
      "txtContent": "Tasks with a due date, nearest first.",
      "attributes": { "class": "ms-fontColor-neutralSecondary" },
      "style": {
        "display": "=if(@rowIndex == 0, 'block', 'none')",
        "width": "100%",
        "box-sizing": "border-box",
        "text-align": "left",
        "font-size": "14px",
        "padding": "0 4px 6px 4px",
        "white-space": "normal"
      }
    },
    { "elmType": "div", "txtContent": "[$Title]" }
  ]
}
```

Without `width: 100%` and `text-align: left` the caption ends up centred.

An empty list has no row 0, so it has no caption either.

## How to check

Resize the window to 390 px **and reload**, then scroll to the list. Compare the number of rows with the desktop view: a formatter that fails on one row leaves an empty row behind, not an error.
