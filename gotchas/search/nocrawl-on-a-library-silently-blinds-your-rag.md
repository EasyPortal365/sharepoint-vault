---
title: A library with NoCrawl returns nothing from Search — and silently blinds anything built on Search
short-title: "`NoCrawl` on a library silently blinds your RAG"
summary: Excluded containers return 0 with HTTP 200 and no log, so Search-backed AI never sees them; provisioning that excludes *data* lists must not inherit that onto *content* libraries; reindex can't be forced over REST (`SP.PropertyValues` won't MERGE); indexing is not a permission change — Search trims per user; and `Hidden` is a separate axis from `NoCrawl`, so hiding a library does not take it out of the index (measured before/after), and un-hiding a library created hidden does not bring it in without a reindex; switching `NoCrawl` on drops an indexed file from results in minutes (measured 6–11 min)
tags: [search, crawl, indexing, rag, ai, provisioning, governance, hidden]
applies-to: SharePoint Online
last-reviewed: 2026-12-04
---

# A library with `NoCrawl` returns nothing from Search — and silently blinds anything built on Search

> **Bottom line.** `NoCrawl: true` on a list or library removes it from the search index with no error and no log — and because RAG/Copilot-style features query Search, the content becomes permanently invisible to them no matter how the AI side is configured. Provisioning code that sets `NoCrawl` on *data* lists must not inherit that default onto *content* libraries.
>
> **Ve zkratce.** `NoCrawl: true` na seznamu nebo knihovně ho vyřadí z indexu bez chyby a bez logu – a protože RAG funkce se ptají Search, obsah je pro ně navždy neviditelný bez ohledu na nastavení AI. Kdo nastavuje `NoCrawl` na *datové* seznamy, nesmí ten default zdědit na knihovny s *obsahem*.

## Symptom

A document library holds real content — Markdown, PDFs, HTML, images. It opens fine, REST reads it fine, your app works over it. But:

```
GET /_api/search/query?querytext='* Path:"https://contoso.sharepoint.com/sites/team/MyLibrary"'
→ TotalRows: 0
```

HTTP 200. Empty result. No error anywhere. Users report "the AI assistant doesn't know about our documents" or "I can't find these files in search", and the AI configuration screen looks perfectly correct.

## Cause

The list has `NoCrawl: true`. That flag ("Allow items from this list to appear in search results" = No, in *Advanced settings*) excludes the whole container from the crawler.

The reason it hides for so long is that **the failure mode is silence**. A missing managed property behaves the same way (see [unknown-managed-properties-fail-silently](unknown-managed-properties-fail-silently.md)) — Search's contract is "return what matches", and nothing matching is a legitimate answer. Neither the crawler nor the query API has any way to say "this container is deliberately excluded".

Where the flag usually comes from:

* **Provisioning code.** Setting `NoCrawl: true` on application data lists (settings, logs, conversation history, lookup tables) is *correct* — that plumbing has no business in tenant-wide search. The bug is inheriting the same default onto document libraries, which exist to hold content.
* **Site templates / governance scripts** applying a blanket "keep our stuff out of search" rule.
* **A site-level `NoCrawl`** on `_api/web` — check that too; it excludes everything beneath it.

## Fix

Check both levels before assuming anything:

```javascript
// Site level
GET /_api/web?$select=Title,NoCrawl

// List / library level
GET /_api/web/GetList('/sites/team/MyLibrary')?$select=Title,NoCrawl,ItemCount
// (address by URL, not Title: ../rest-api/get-list-by-url-not-by-title.md)
```

Then flip it. From a browser console (raw `fetch`), the `_api` endpoint defaults to **OData v3** semantics, so the body needs `__metadata` — sending `@odata.type` returns `400 '@odata.type' is an invalid instance annotation name.` (Inside SPFx, `SPHttpClient` forces `odata-version: 4.0` and you need exactly the opposite shape — see [metadata-body-requires-verbose](../rest-api/metadata-body-requires-verbose.md).)

```javascript
const digest = (await (await fetch(web + '/_api/contextinfo', {
  method: 'POST', headers: { Accept: 'application/json;odata=nometadata' }, credentials: 'include'
})).json()).FormDigestValue;

await fetch(web + "/_api/web/GetList('/sites/team/MyLibrary')", {
  method: 'POST', credentials: 'include',
  headers: {
    'Accept': 'application/json;odata=verbose',
    'Content-Type': 'application/json;odata=verbose',
    'X-RequestDigest': digest, 'IF-MATCH': '*', 'X-HTTP-Method': 'MERGE'
  },
  body: JSON.stringify({ __metadata: { type: 'SP.List' }, NoCrawl: false })
});
```

**Then verify by reading the property back.** A `204` means the request was accepted, not that the state is what you wanted.

### Getting the content indexed now

Clearing the flag does not re-crawl immediately, and content the crawler previously skipped will not necessarily be picked up on the next incremental pass. You cannot force a reindex over REST — the relevant property (`vti_x005f_searchversion`) lives in the root folder's property bag, and:

```
POST .../RootFolder/Properties  (X-HTTP-Method: MERGE)
→ 400 The type SP.PropertyValues does not support HTTP PATCH method.
```

So either wait for the continuous crawl, or click it: **Library settings → Advanced settings → Reindex Document Library**, reachable directly at `/_layouts/15/advsetng.aspx?List={list-guid}`. (PnP PowerShell's `Request-PnPReIndexList` does the same thing via CSOM.)

### If you fix the default in shared provisioning code

Check *when* your code writes the flag. A common pattern is that list provisioning re-applies settings on every run while library provisioning only sets them at creation — meaning a corrected default reaches **new** deployments only, and every existing tenant stays excluded forever. That needs a separate reconciliation step which reads the actual state and patches only the difference.

Do not hang that reconciliation on a schema-version bump: patching list settings requires `ManageLists`, so if the first run happens under a regular member it returns 403, and if the version got saved anyway the repair would never be retried. Gate it on the **real state you just read**, and record "done" only after a proven success.

## Is un-hiding it a security problem?

No — and this is worth saying out loud, because "let's keep it out of the index so nobody finds it" is a common instinct.

SharePoint Search is **security-trimmed at query time**: results are filtered to what the asking user already has permission to read. Indexing a library with broken inheritance does not expose it to people outside those permissions. `NoCrawl` is a *discoverability* setting, not an access control — anyone with read access could always reach the content by direct URL.

The corollary matters too: if content genuinely must not be seen, `NoCrawl` was never protecting it. Fix the permissions.

## `Hidden` and `NoCrawl` are independent axes

These two get conflated constantly, in both directions:

- *"We cannot hide the library, it has to stay in the index."* — false.
- *"We hid the library, so it is out of the index."* — also false.

`Hidden` is a UI property: it removes the list or library from **Site contents**
and navigation. `NoCrawl` is what the crawler reads. A hidden library with
`NoCrawl: false` keeps feeding the index exactly as before.

Measured on a live tenant, same query before and after (only `Hidden` changed):

```
PATCH /_api/web/lists/getbytitle('<library>')   { "Hidden": true }   → 204

GET  /_api/search/query?querytext='<word> IsDocument:1 Path:<library-url>*'
  before: TotalRows 1
  after : TotalRows 1        ← unchanged, immediately
```

Two caveats worth stating with it:

- **Hiding is not an access boundary.** Anyone with read permission still reaches
  the files by direct URL or over `/_api`. Hiding tidies Site contents; it does
  not restrict anything. (Same point as the section above, from the other side.)
- **Hiding does cost something real:** a hidden library cannot be opened from Site
  contents and cannot be synced to OneDrive. Hide the ones only your app touches;
  leave the ones people work in directly.

### What a library created hidden looks like (and why that is still not exclusion)

A second measurement, one unique word per file, queried every 5 minutes:

| Setup | In the index |
|---|---|
| new **visible** library, file uploaded | within 5 min |
| new **hidden** library, file uploaded at the same moment | not after 20 min |
| libraries created hidden by an app (`NoCrawl: false`), files uploaded | not after 1 h 40 min |

So a library that is hidden *from creation* may never show up in practice. That is an
observation, not documented behaviour, and the table above already shows the other
half: a library that *is* in the index stays there when you hide it. If content must
stay out of Search, set `NoCrawl: true` explicitly. Do not rely on `Hidden`.

**Un-hiding alone does not bring it in.** A clean A/B on an app library created hidden
(28 files, `NoCrawl: false`), one change at a time:

| Change | In the index |
|---|---|
| only `Hidden: false` | still 0 hits after 36 h (a neighbouring visible library: found) |
| then only `Request-PnPReIndexList` | 27 of 28 files found at the next check, under 4 h later |

So to repair a library that was created hidden: make it visible **and** request a reindex.
For new installs, create the library visible from the start.

### How fast `NoCrawl: true` takes effect

On a visible library whose file was already in the results: `NoCrawl` switched on at
10:04, file still returned at 10:10, gone at 10:15. That is **minutes, not hours**.
A file uploaded right after the switch never appeared. And when you A/B this yourself,
change one variable at a time. "Unhide and re-upload" in one step proves nothing about
either change.

From the browser, remember the OData shape: a raw `fetch` against `_api` rejects
`@odata.type` (`400 '@odata.type' is an invalid instance annotation name`) — send
the bare property. From SPFx `SPHttpClient`, send `@odata.type` as usual.

## Rule of thumb

Ask **what the container holds**, not what type it is:

| Content | Index? |
|---|---|
| App state, settings, logs, conversation history, lookup tables | No — noise in tenant search |
| Documents, knowledge articles, attachments, published `.md` | **Yes** — that's what search and AI are for |

And when you verify, always include a **control query** that must return something (e.g. the site itself). Without it, `0` only tells you "either the content is missing or my query is wrong", and you cannot tell which.
