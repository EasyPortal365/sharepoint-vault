---
title: Two KQL restrictions on the same property separated by a space are OR-ed — a range needs AND
short-title: "`Size>=a Size<=b` returns everything — same-property restrictions are OR-ed"
summary: KQL joins restrictions on the SAME managed property with OR when only a space separates them (even when each is parenthesized), so a size or date range matches every item and two Path scopes widen instead of narrow; join scope parts with explicit AND
tags: [search, kql, paging, range, scope]
applies-to: SharePoint Search REST (/_api/search/query), Query API, KQL
last-reviewed: 2026-12-04
---

# Two KQL restrictions on the same property separated by a space are OR-ed — a range needs AND

> **Bottom line.** In KQL, restrictions on *different* properties separated by a space are AND-ed, but restrictions on the *same* property are OR-ed — `Size>=1048576 Size<=2000000` matches every file, not the range. Write ranges as `(Size>=a AND Size<=b)` or `Size:a..b`.
>
> **Ve zkratce.** V KQL se podmínky na *různé* vlastnosti oddělené mezerou spojí přes AND, ale na *stejnou* vlastnost přes OR – `Size>=1048576 Size<=2000000` vrátí všechny soubory, ne rozmezí. Rozmezí piš jako `(Size>=a AND Size<=b)` nebo `Size:a..b`.

## Symptom

You page through a large result set by value instead of by `startrow` — "files at least
1 MB, largest first, next batch is everything up to the smallest size we've seen" — and
build each query by appending a restriction:

```text
IsDocument:1 Size>=1048576 Size<=2000000
```

The query returns far more rows than expected: every file of 1 MB or more **plus** every
file up to 2 MB. Your continuation never shrinks, and nothing errors. A unit test that only
compares the query string passes, and a live test in a mode without the lower bound
(`IsDocument:1 Size<=2000000`) behaves correctly, so the bug hides until both bounds meet.

## Cause

KQL's implicit operator between restrictions depends on the property:

| Query | Meaning | Rows (measured, 147 docs in scope) |
|---|---|---|
| `Size<=25 Size>=25` | `Size<=25 OR Size>=25` | 147 (everything) |
| `Size>=25 AND Size<=25` | range | 43 |
| `(Size>=25 AND Size<=25)` | range | 43 |
| `Size:25..25` | range | 43 |

Restrictions on different properties (`IsDocument:1 FileExtension:pdf`) are AND-ed, which is
why the habit of "just append another restriction" usually works.

## Fix

- Build the restriction on one property in **one place** and join the bounds with `AND`
  (or use the `a..b` range form):

```js
function sizeClause(min, max) {
  if (max === undefined) return 'Size>=' + min;
  return min === max ? 'Size=' + min : '(Size>=' + min + ' AND Size<=' + max + ')';
}
```

- The same rule (documented in the KQL syntax reference for repeated property restrictions) applies to dates: `LastModifiedTime>=2026-01-01 LastModifiedTime<=2026-06-30`
  is an OR; write `LastModifiedTime:2026-01-01..2026-06-30` or use `AND`.
- Test the query **live in every mode that composes it** and compare row counts, not just
  the string.

## The same trap widens a Path scope

Scopes are usually composed from parts: an admin scope, a "this site" narrowing, a library,
a source boundary. Appending them with a space looks like narrowing, but two `Path`
restrictions are OR-ed — **parentheses around each part do not help**:

| Query (measured 2026-12-04, one site, its default library has 141 documents) | Rows |
|---|---|
| `Path:"https://t/sites/w/*" Path:"https://t/sites/w/Shared Documents" IsDocument:1` | 3128 (the whole site) |
| `(Path:"…/w/*") (Path:"…/w/Shared Documents") IsDocument:1` | 3128 |
| `Path:"…/w/*" AND Path:"…/w/Shared Documents" IsDocument:1` | 141 |
| `(Path:"…/w/*") AND (Path:"…/w/Shared Documents") IsDocument:1` | 141 |
| `(Path:"…/a/*" OR Path:"…/b/*") Path:"…/c/*"` (group next to a single restriction) | intersection |

The last row is why the bug hides: a multi-path allow-list `(A OR B)` next to an admin scope
behaves, but the same allow-list with **one** path is a bare `Path:"…"` and silently unions
with the admin scope — a restriction meant to narrow now widens. Compose every scope through
one helper that joins non-empty parts as `(p1) AND (p2) AND …`, and keep a test that fails
when two scope parts are concatenated with a space.

### Exclusions are safe inside the AND helper

A helper that wraps every part in parentheses also wraps exclusions such as "everything except
OneDrive". Measured 2026-12-04 (497 documents in the tenant, a site with 29):

| Query | Rows |
|---|---|
| `IsDocument:1 -Path:"https://t-my.sharepoint.com"` | 480 |
| `(IsDocument:1) AND (-Path:"https://t-my.sharepoint.com")` | 480 |
| `(IsDocument:1) AND (Path:"…/w/*") AND (-Path:"https://t-my.sharepoint.com")` | 29 |
| `Path:"…/w/*" -Path:"https://t-my.sharepoint.com" IsDocument:1` | 29 |

So a parenthesized exclusion AND-ed with the rest behaves as expected, and an exclusion next
to a positive `Path` is not unioned. Only positive restrictions on the same property add up.

## Related trap: a value cursor must handle a value larger than one batch

If you continue with `Size<=smallestSeen` and an entire batch has the same size (more files
of one size than the batch cap), moving the cursor below that size silently skips the rest
of them. Read that one size separately (`Size=X`, paged with `startrow`) before continuing
from `X-1`. A secondary sort on `[DocId]` / `DocId` is rejected by Search REST
("We didn't understand your search terms"), so it can't serve as a tie-breaker.

## See also

- Microsoft: [KQL syntax reference – multiple property restrictions](https://learn.microsoft.com/sharepoint/dev/general-development/keyword-query-language-kql-syntax-reference#property-restriction-queries-in-keyql) (union for the same property, intersection for different ones; the date-range example there uses `AND`)
- [An unparenthesized `OR` escapes a scope filter joined with `AND`](kql-or-escapes-your-scope-filter.md)
- [Search queries that actually work](../../guides/search-queries-that-actually-work.md)
