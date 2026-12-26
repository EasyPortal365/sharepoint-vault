---
title: Duplicate trimming hides exactly the file copies you are searching for
short-title: Duplicate trimming hides the file copies you search for
summary: The Search REST API collapses identical content by default, so a copy-finder returns "no copies" exactly when perfect copies exist; `trimduplicates=false` on duplicate-hunting queries and on library or folder lookups, and `TotalRowsIncludingDuplicates` shows that something was hidden
tags: [search, kql, rest-api, duplicates, trimduplicates, libraries]
applies-to: SharePoint Online (Search REST /_api/search/query, KQL)
last-reviewed: 2026-12-26
---

# Duplicate trimming hides exactly the file copies you are searching for

> **Bottom line.** The SharePoint Search REST API collapses results with identical content into a single representative by default (duplicate trimming). If your query's *purpose* is to find copies of a file — `FileName:"report.docx"` across the tenant — the perfect copies are precisely what gets trimmed away: you get one hit and `HTTP 200`, which reads as "no copies exist" when several do. Add `&trimduplicates=false` to any query whose point is finding duplicated content. Leave it on everywhere else, or template copies will flood normal results. This is about the API: the search page in the browser can show more copies than your script gets.
>
> **Ve zkratce.** SharePoint Search REST API standardně slučuje výsledky s identickým obsahem do jednoho zástupce (duplicate trimming). Když je smyslem dotazu najít kopie souboru – `FileName:"report.docx"` napříč tenantem – ořezává přesně ty dokonalé kopie, které hledáte: vrátí jeden zásah a `HTTP 200`, což vypadá jako „žádné kopie nejsou“, i když existují. Dotazy, jejichž smyslem je hledat duplicity, potřebují `&trimduplicates=false`. Všude jinde trimming nechte zapnutý, jinak výsledky zaplaví kopie šablon. Platí to pro API: stránka hledání v prohlížeči může ukázat víc kopií, než dostane váš skript.

## Symptom

You build a "find copies of this file" feature: exact file name, tenant-wide scope, expecting every occurrence back.

```
/_api/search/query?querytext='FileName:"report.docx"'
  &selectproperties='Path,SiteTitle,LastModifiedTime'&rowlimit=50
→ HTTP 200, one row — the file itself
```

Yet you *know* a byte-identical copy sits in another library (you put it there). The copy is missing from the results — not because of permissions, not because of a stale index, but because Search decided the two documents are duplicates and showed you only one.

The trap inverts the feature's logic: **the more perfect the copy, the more likely it is hidden.** A copy whose content has clearly diverged shows up fine; the untouched duplicate — the one worth flagging — does not.

## Cause

Duplicate trimming is a relevance feature: near-identical documents are collapsed so ten copies of the same template don't fill page one. The similarity is computed from content, not file name, and it is **on by default** in the Search REST API ([`TrimDuplicates`](https://learn.microsoft.com/sharepoint/dev/general-development/sharepoint-search-rest-api-overview) defaults to `true`). There is no error and no warning — the duplicates simply aren't among the rows.

The response does carry one trace: `TotalRowsIncludingDuplicates` in `PrimaryQueryResult.RelevantResults`. When it is higher than the number of rows you got after reading all pages, something was probably collapsed.

## The search page can disagree with your script

We checked one pair of identical files, stored on two sites, as a regular user (December 2026):

| Where | Result |
|---|---|
| Organization-wide search page in the browser (`/_layouts/15/search.aspx/`) | both files |
| `/_api/search/query`, default settings | 1 row, `TotalRowsIncludingDuplicates` = 2 |
| `/_api/search/query` with `trimduplicates=false` | both files |

This is one pair in one tenant, not a rule about how the page treats duplicates. The practical point: seeing both copies on the search page does not prove that your query returns both, so test the query itself.

## It hides libraries and folders too

Trimming is not limited to files. Library pages look alike to the index, so a query that lists or looks up **libraries** loses most of the default ones. Measured in one tenant as a regular user (December 2026), `contentclass:STS_List_DocumentLibrary` with `rowlimit=500`:

| | Rows | Of them default libraries (`Shared Documents`) |
|---|---|---|
| `trimduplicates=true` | 42 | 2 |
| `trimduplicates=false` | 165 | 32 |

The nasty part is that a narrow query works. Searching for one site's distinctive name returned five rows and nothing was collapsed; adding a word shared by many site names returned 25 of 106 rows, and the library in question was gone. So a lookup by name can succeed once and fail on the next, slightly longer wording. If your code already knows the library's URL, look it up by `Path:"<library URL>"` instead of repeating the name search.

## Fix

Disable trimming for queries whose purpose is finding duplicated content:

```
/_api/search/query?querytext='FileName:"report.docx"'
  &selectproperties='Path,SiteTitle,LastModifiedTime'
  &rowlimit=50
  &trimduplicates=false
```

(SPFx `SPHttpClient` callers: keep the `odata-version: 3.0` header, or the whole Search call fails with HTTP 500 — a separate gotcha.)

Practical notes for a copy-finder feature:

- If you have to keep trimming on, compare `TotalRowsIncludingDuplicates` with the rows you received and say "similar files may be hidden" instead of "no copies". Search totals are estimates, so use the difference as a signal, not as a count.
- Exclude the source document itself by comparing `Path` (decode-normalize both sides before comparing).
- Be honest about the boundaries in the UI: the match is by **file name**, so renamed copies are invisible; security trimming still applies, so users only see copies they can access. Say both — an empty result with these caveats reads very differently from "no copies anywhere".
- `TotalRows` versus returned rows tells you whether the list was cut by `rowlimit` — surface "there were more" instead of pretending completeness.

## Rule

A query that *hunts duplicates* or *looks up containers* (sites, libraries, folders) must send `trimduplicates=false`; a query that *serves relevance* must not. Decide per call site — there is no correct global default for both.

## See also

- [Search ignores unknown managed properties — silently](unknown-managed-properties-fail-silently.md) — the same class of silent liar: HTTP 200 with quietly missing data.
- [Compare SharePoint paths decode-first](compare-sharepoint-paths-decode-first.md) — needed when excluding the source document from results.
