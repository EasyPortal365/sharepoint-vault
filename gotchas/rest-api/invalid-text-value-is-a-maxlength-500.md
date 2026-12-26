---
title: "\"Invalid text value\" (HTTP 500) means a Text column hit its 255-character limit"
short-title: “Invalid text value” is a MaxLength 500
summary: Generic 500 naming no field; a `Text` column capped at 255 – a percent-encoded file URL gets there quickly, six characters per accented letter
tags: [rest-api, lists, fields, diagnostics]
applies-to: SharePoint Online
last-reviewed: 2026-12-26
---

# "Invalid text value" (HTTP 500) means a Text column hit its 255-character limit

> **Bottom line.** Writing a string longer than a `Text` column's `MaxLength` fails with a generic HTTP 500 — `Invalid text value. A text field contains invalid data.` The response names **no field**, so in a multi-field write you cannot tell which one broke. Check `TypeAsString`/`MaxLength` before writing, and split the body to find the culprit. A stored file URL grows six-fold per accented letter once it is percent-encoded.
>
> **Ve zkratce.** Zápis řetězce delšího než `MaxLength` u pole typu `Text` skončí obecnou chybou HTTP 500, která **neřekne, které pole** je vinné. Před zápisem ověř typ a limit pole; při chybě rozděl tělo a zapisuj po polích. Uložená adresa souboru naroste po zakódování na šest znaků za každé písmeno s diakritikou.

## Symptom

A MERGE that had worked for months starts failing after you lengthen one value:

```http
POST /_api/web/lists/getbytitle('Products')/items(1)
X-HTTP-Method: MERGE
IF-MATCH: *
Content-Type: application/json;odata=nometadata

{ "PriceFrom": 1900, "PriceNote": "…450 characters…", "Variants": "[…]", "Specs": "[…]" }
```

```json
{"odata.error":{"code":"-2130575336, Microsoft.SharePoint.SPException",
 "message":{"lang":"en-US","value":"Invalid text value.\n\nA text field contains invalid data. Please check the value and try again."}}}
```

Four fields in the body, one at fault, no hint which. The same payload with a shorter value succeeds.

## Cause

The column was provisioned as **single line of text** (`Text`, `MaxLength` 255), not **multiple lines of text** (`Note`). In the list UI and in an item's JSON the two look identical — the limit only shows up on write, and SharePoint reports it with this catch-all message rather than a field-level validation error.

`Note` fields have no practical `MaxLength` (the property comes back empty), so anything long belongs there.

## Rule

**Check the schema before writing long values:**

```http
GET /_api/web/lists/getbytitle('Products')/fields
    ?$select=InternalName,TypeAsString,MaxLength&$filter=startswith(InternalName,'Price')
```

```json
[{"InternalName":"PriceNote","TypeAsString":"Text","MaxLength":255},
 {"InternalName":"Specs","TypeAsString":"Note","MaxLength":null}]
```

**When the 500 hits in a batched write, bisect.** Send the fields one at a time (or in halves) — the failing one is identified in a couple of requests, versus guessing at four candidates. Worth automating in any provisioning or sync script that writes user-supplied text.

## The value that is longer than it looks: an encoded URL

A column that stores a **file URL** is the usual way to hit the limit later, without any code change. In a percent-encoded URL every accented letter takes **six** characters (`ř` → `%C5%99`), CJK letters nine, and `/` inside a query parameter three. A thumbnail address such as

```text
https://contoso.sharepoint.com/_layouts/15/getpreview.ashx?path=https%3A%2F%2Fcontoso.sharepoint.com%2Fsites%2F…%2FV%C3%A1no%C4%8Dn%C3%AD.jpg&resolution=2
```

spends about 200 of the 255 characters before the file name even starts. It works for `photo1.jpg` and fails for the first file somebody names in Czech, German or Vietnamese.

- Store the **decoded** server-relative path and build the preview or link when you render it, or
- store the URL with only `%`, `#`, `&`, `?`, `+` and spaces encoded; browsers encode the letters themselves on request.
- If you generate the file name, cap the length of the **whole address** (host and folder included), and keep the extension when you cut.

Related trap: the same generic 500 appears for a `Choice` column when the value contains characters the field rejects — so "Invalid text value" is a *length or content* problem in **some** text-ish column, never a transport problem. Don't retry it; the second attempt fails identically.
