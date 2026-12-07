---
title: A Hyperlink (URL) column cannot be used in REST `$filter` — SharePoint answers 400, so a duplicate check on a link needs a text twin
short-title: A Hyperlink (URL) column cannot be used in `$filter`
summary: "`$filter=MyLink eq '…'` on a Hyperlink column returns HTTP 400 \"field of type URL cannot be used in the query filter expression\" (measured); for a duplicate check store a normalized copy in a single-line text column (indexable), or read with `$select` and compare in code on small lists"
tags: [rest-api, odata, filter, fields, hyperlink]
applies-to: SharePoint Online (REST `/_api/web/lists/.../items`, SPFx SPHttpClient included)
last-reviewed: 2026-12-07
---

# A Hyperlink (URL) column cannot be used in REST `$filter` — SharePoint answers 400, so a duplicate check on a link needs a text twin

> **Bottom line.** A column of type Hyperlink (`FieldUrl`, `TypeAsString: "URL"`) is not filterable over REST. A `$filter` that names it comes back as **HTTP 400**, not as an empty result (measured with `eq`; the error text refuses the field itself, not the operator). If you need to look records up by a link (for example "is this profile URL already in the list?"), keep a normalized copy of the link in a single-line text column and filter on that; on a small list you can also read the column with `$select` and compare in code.
>
> **Ve zkratce.** Sloupec typu Hypertextový odkaz (`FieldUrl`) přes REST filtrovat nejde. `$filter`, který ho jmenuje, vrátí **HTTP 400**, ne prázdný výsledek (změřeno s `eq`; chyba odmítá samotné pole, ne operátor). Potřebuješ-li hledat záznam podle odkazu (třeba „je tenhle profil už v seznamu?“), drž normalizovanou kopii odkazu v jednořádkovém textovém sloupci a filtruj na ni; u malého seznamu jde i načíst sloupec přes `$select` a porovnat v kódu.

## Symptom

A duplicate check "does a contact with this profile link already exist" fails on every call:

```
GET /_api/web/lists/GetByTitle('Contacts')/items?$filter=ProfileLink eq 'https://www.example.com/in/jane-doe/'
→ 400
"The field 'ProfileLink' of type 'URL' cannot be used in the query filter expression."
```

(Measured on a Czech-language site; the message above is a translation of the localized text. The exact English wording may differ.)

Measured live on a list of about fifty items, eleven of them with the link filled in. The column itself reads fine with `$select=ProfileLink` – it comes back as `{ Url, Description }` – only filtering is refused.

## Why

The Hyperlink field stores two values (URL and description) in one column – that is why it reads back as an object. Microsoft does not document why the filter translator refuses it; the 400 above is the observed behaviour.

## Fix

Pick by list size and how often you look up:

1. **Text twin (recommended when you look up by link).** Add a single-line text column (for example `ProfileKey`) and write a **normalized** form of the link there whenever the Hyperlink column is saved – lower-case host, no query string, no tracking parameters, one trailing slash. Filter on the twin: `$filter=ProfileKey eq '<normalized>'`. Index it if the list can exceed the 5,000-item threshold.
2. **Read and compare in code (small lists only).** `$select=Id,ProfileLink&$top=5000`, then normalize and compare in JavaScript. Fine for hundreds of items; does not scale past the list view threshold.

Normalize the same way on both sides – users paste regional hosts (`cz.example.com`), mobile hosts and links with `?trk=` parameters, and an exact-string compare misses all of them.

Not measured here: other operators (`substringof`, `startswith`), Picture columns, and CAML `<Eq>` on a URL field via `GetItems`. Test them before relying on them.

## Related

- [An unencoded `#` in a `$filter` value cuts the URL](unencoded-hash-in-a-filter-value-cuts-the-url.md) – encode the value you filter the twin with.
