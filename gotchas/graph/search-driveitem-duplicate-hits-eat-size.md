---
title: Microsoft Search returns the same driveItem more than once — dedupe at the source and over-fetch, or "latest 5" gives you 2
short-title: Duplicate driveItem hits eat the search size
summary: "`/search/query` can return one file as several hits; dedupe before trimming to `size` and request a reserve"
tags: [graph, microsoft-search, onedrive, driveitem, search-query, deduplication]
applies-to: Microsoft Graph `/search/query` (entityTypes driveItem), OneDrive for Business
last-reviewed: 2026-12-07
---

# Microsoft Search returns the same driveItem more than once

> **Bottom line.** A `POST /search/query` for `driveItem` can return the same file as more than one hit. If you ask for `size: 5` and dedupe *later* — when building the answer — the repeats are gone, but so are the slots they took: "show my latest 5 files" ends up with 2 or 3. Dedupe while converting hits, request a reserve (for example `size × 2`), and trim to the wanted count only after deduping.
>
> **Ve zkratce.** `POST /search/query` pro `driveItem` umí vrátit tentýž soubor jako víc výsledků. Když se žádá `size: 5` a duplicity se slučují až později, opakování zmizí, ale s ním i místa, která zabralo – „posledních 5 souborů“ dá 2 nebo 3. Slučujte už při převodu výsledků, žádejte rezervu (třeba `size × 2`) a na požadovaný počet ořízněte až po sloučení.

## Symptom

A "latest files" listing over the user's OneDrive:

```json
{ "requests": [{
  "entityTypes": ["driveItem"],
  "query": { "queryString": "path:\"https://contoso-my.sharepoint.com/personal/jan_contoso_com/Documents\"" },
  "sortProperties": [{ "name": "lastModifiedDateTime", "isDescending": true }],
  "from": 0, "size": 5
}] }
```

returned hits where every file appeared twice (observed on a real tenant: 6 hits, 3 files). We did not inspect what distinguished the duplicate hits, so the dedupe key below covers both a normalized URL and name + modification time. An AI answer built on that material cites each file twice and counts "6 files" where there are 3. Removing duplicates when assembling the answer fixes the repeats, but the user who asked for 5 now gets 2.

## Cause

The duplicates were counted inside `size`. Deduping after the request can only remove items — it cannot bring back the slots the duplicates used.

## Fix

```ts
function uniqueHits(raw: SearchHit[]): SearchHit[] {
  const seen = new Set<string>();
  const out: SearchHit[] = [];
  for (const h of raw) {
    const r = h.resource || {};
    if (!r.name || !r.webUrl) continue;
    const urlKey = 'u|' + r.webUrl.split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase();
    const nameKey = 'n|' + r.name.toLowerCase() + '|' + (r.lastModifiedDateTime || '');
    if (seen.has(urlKey) || (r.lastModifiedDateTime && seen.has(nameKey))) continue;
    seen.add(urlKey);
    if (r.lastModifiedDateTime) seen.add(nameKey);
    out.push(h);
  }
  return out;
}

const want = 5;
const res = await graph.api('/search/query').post({ requests: [{ ...request, size: Math.min(25, want * 2) }] });
const hits = uniqueHits(res.value[0].hitsContainers[0].hits || []).slice(0, want);
```

Keep a second dedupe at the point where results from several sources are merged. If you merge calendar events too, keep the start time in the key so that separate occurrences of a meeting are not collapsed into one.

## Check

Test the count of **unique** items in the result, not just that the repeats disappeared: feed six hits with two duplicates, ask for 3, and expect three different files and a request with `size: 6`.
