---
title: "List form headers: setValue buttons do nothing, lookups come as ID;#Title, hidden fields are empty"
short-title: "Form header JSON behaves differently from view JSON"
summary: JSON copied from a view into a list form header renders, but setValue buttons are dead, lookupValue is empty, rich text shows raw HTML, and a field hidden from the edit form has no value
tags: [formatting, forms, lists]
applies-to: SharePoint Online
last-reviewed: 2026-12-22
---

# List form header JSON behaves differently from view JSON

> **Bottom line.** A form header takes much of the same JSON as a view, so copied parts *look* right. But `setValue` buttons do nothing when clicked, `[$Lookup.lookupValue]` is empty, rich text prints its HTML tags, and a field hidden from the edit form has no value. Use the header to show information and links, not to change data.
>
> **Ve zkratce.** Záhlaví formuláře bere z velké části stejný JSON jako pohled, takže zkopírované části *vypadají* správně. Tlačítka `setValue` ale po kliknutí nic neudělají, `[$Lookup.lookupValue]` je prázdné, formátovaný text se vypíše i se značkami HTML a pole skryté z formuláře pro úpravy nemá hodnotu. Záhlaví používej na informace a odkazy, ne na změnu dat.

## Symptom

You put a header on the display form (*Configure layout*, stored in the content type's `ClientFormCustomFormatter`) and reuse pieces of your view or column formatting. It renders without an error, yet parts of it do not work.

## What differs

Observed on the full-page display form (`DispForm.aspx`) of one tenant in December 2026. The `setValue` row comes from one button, which set a choice and a person field; the same button worked in the list view:

| In a view | In the form header | What to do |
|---|---|---|
| `customRowAction` with `setValue` updates the item | The button renders, the click does nothing, the item stays unchanged | Leave the buttons in the list view; in the form people change the field in the body |
| `[$Lookup.lookupValue]` | Empty; `[$Lookup.displayValue]` is `12;#Title` | Cut the text after `;#` (below) |
| Rich-text column | HTML tags appear as text | Use a plain-text multi-line column if it belongs in the header |
| Field with `ShowInEditForm="FALSE"` | Has no value, even with `ShowInDisplayForm="TRUE"` | Show it in the edit form and mark it read-only with `fieldsettings` in the body JSON |

```json
"txtContent": "=if([$Lookup] == '', '–', substring([$Lookup.displayValue], indexOf([$Lookup.displayValue], ';#') + 2, 500))"
```

```json
{ "sections": [ ], "fieldsettings": [ { "name": "InternalName", "readonly": true } ] }
```

## How to check

Click every button in the finished form and read the item back. The dead `setValue` button we tested showed no message.

## Reference

- [Configure the list form](https://learn.microsoft.com/en-us/sharepoint/dev/declarative-customization/list-form-configuration)
