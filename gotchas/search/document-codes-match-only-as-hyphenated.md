---
title: Search finds the document code "AB-1200" only when it is typed with the hyphen
short-title: Document codes need the hyphen
summary: "For a file named `AB-1200_version 3_….pdf`, the queries `AB1200`, `AB1200*` and the phrase `\"AB 1200\"` returned nothing; `AB-1200` found it. Expand a typed code into all its spellings with OR before you search."
tags: [search, kql, document-codes]
applies-to: SharePoint Online
last-reviewed: 2026-12-27
---

# Search finds the document code "AB-1200" only when it is typed with the hyphen

> **Bottom line.** People type document codes as `AB1200`, `AB-1200` or `AB 1200`, but SharePoint Search does not treat them as the same thing. Detect the code and send every spelling: `(AB1200 OR "AB-1200" OR "AB 1200")`.
>
> **Ve zkratce.** Kód dokumentu píší lidé dohromady, s pomlčkou i s mezerou, hledání v SharePointu je ale za totéž nebere. Kód v dotazu poznej a pošli všechny zápisy naráz: `(AB1200 OR "AB-1200" OR "AB 1200")`.

## Symptom

A policy is stored as `AB-1200_version 3_Travel.pdf`. A colleague searches for `AB1200` and gets no result, so they conclude the document is missing.

## Measured

23 PDF and Word files in one library, queried through `/_api/search/query` on 27 December 2026. The code appeared in the file name with a hyphen:

| Query | Hits |
|---|---:|
| `AB-1200` | 1 |
| `"AB-1200"` | 1 |
| `1200` | 1 |
| `Filename:AB-1200*` | 1 |
| `AB1200` | **0** |
| `AB1200*` | **0** |
| `"AB 1200"` | **0** |

The phrase with a space is the surprising one: the number alone matches, yet letters and number as a phrase do not.

## What to do

```js
// Two to six letters followed by a number, optionally joined by a hyphen or underscore
const codeKql = word => {
  const m = /^([A-Za-z]{2,6})[-_]?(\d{2,}[A-Za-z]?)$/.exec(word);
  return m ? `(${m[1]}${m[2]} OR "${m[1]}-${m[2]}" OR "${m[1]} ${m[2]}")` : word;
};
```

- Join "AB 1200" typed as two words before you test the pattern, but leave years alone: "Audit 2026" is a topic and a year, not a code.
- When you compare titles in code, put a space between letters and digits on both sides (`ab 1200`), so all spellings are equal.

## See also

- [Inflected languages need prefix wildcards](sp-search-inflected-languages-need-prefix-wildcards.md)
