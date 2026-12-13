---
title: A HEAD on a file you cannot read answers 200 – fetch follows the redirect to AccessDenied.aspx
short-title: HEAD on a denied file answers 200
summary: In the browser, `fetch(fileUrl, {method:'HEAD'})` on a SharePoint document the user has no access to ends with HTTP 200, because fetch follows the redirect to `_layouts/15/AccessDenied.aspx`; check `response.url` / `redirected`, or ask REST `GetFileByServerRelativePath`, which answers 404 for the same file
tags: [permissions, rest-api, fetch, access-check, documents]
applies-to: SharePoint Online – any client-side check "can this user open this document?" done with fetch from a SharePoint page
last-reviewed: 2026-12-13
---

# A HEAD on a file you cannot read answers 200 – fetch follows the redirect to AccessDenied.aspx

> **Bottom line.** `fetch(url, {method: 'HEAD'})` on a document the signed-in user cannot read does not fail. SharePoint redirects to `/_layouts/15/AccessDenied.aspx`, fetch follows the redirect by default, and the final response is **200**. A check that looks only at `response.ok` reports every file as readable. Look at `response.url` (or `response.redirected`), or ask REST `GetFileByServerRelativePath(decodedurl=…)`, which answered **404** for the same denied file.
>
> **Ve zkratce.** `fetch(url, {method: 'HEAD'})` na dokument, který přihlášený uživatel nesmí číst, neselže. SharePoint přesměruje na `/_layouts/15/AccessDenied.aspx`, fetch přesměrování ve výchozím stavu následuje a výsledná odpověď je **200**. Kontrola jen přes `response.ok` tak prohlásí každý soubor za čitelný. Dívej se na `response.url` (nebo `response.redirected`), nebo se zeptej REST `GetFileByServerRelativePath(decodedurl=…)`, který na stejný soubor vrátil **404**.

> **The same applies to GET.** Reading the *content* of a denied file (`fetch(fileUrl)` to extract text for search, AI grounding or a preview) also ends with 200 and the HTML of the AccessDenied page. A text extractor happily reads that page as the document body. Treat `response.redirected` with a final path of `/_layouts/15/AccessDenied.aspx` as 403 before you parse anything. A deleted file, by contrast, answers a real 404.

## Symptom

You want to know which of a list of document URLs the current user can open – for example to tell whether two users saw the same sources, or to filter a list of links. A quick check from the page:

```js
const r = await fetch(fileUrl, { method: 'HEAD' });
const canRead = r.ok;   // true for EVERY file – even the denied ones
```

Every file comes back as readable, including documents in a site where the same user gets 403 on `/_api/web`.

## Cause

For a document URL without read access, SharePoint does not answer 401/403 to a browser request. It redirects to the access-denied page of that site. `fetch` uses `redirect: 'follow'` by default, so you get the response of `AccessDenied.aspx` – a normal page, HTTP 200.

Measured (SharePoint Online, December 2026), signed in as a guest with no access to a document library:

| Check | Result for the denied file |
|---|---|
| `fetch(fileUrl, {method:'HEAD'})` | `200`, `response.url` = `…/_layouts/15/AccessDenied.aspx` |
| `GET /_api/web/GetFileByServerRelativePath(decodedurl='…')` | `404` |
| `GET /_api/web` on the same site | `403` |

## Fix

Check where the request ended up, not only the status:

```js
const r = await fetch(fileUrl, { method: 'HEAD' });
const canRead = r.ok && !/\/_layouts\/15\/AccessDenied\.aspx/i.test(r.url);
```

Or ask REST for the file itself on the site that holds it:

```js
const u = new URL(fileUrl);
const path = decodeURIComponent(u.pathname);              // /sites/X/Library/folder/file.docx
const site = path.match(/^\/sites\/[^/]+/)[0];
const r = await fetch(
  `${site}/_api/web/GetFileByServerRelativePath(decodedurl='${encodeURIComponent(path.replace(/'/g, "''"))}')?$select=Name`,
  { headers: { Accept: 'application/json;odata=nometadata' } });
const canRead = r.status === 200;   // 404 (or 403) = the user cannot read it
```

Notes:

- A 404 from REST does not tell "denied" apart from "deleted or moved". If that matters, compare with an account that has access.
- `redirect: 'manual'` gives an opaque response in the browser (status 0), so it shows that a redirect happened but not where it went.

## Related

- [A count over a ReadSecurity 2 list is only the reader's share](a-count-over-a-readsecurity-2-list-is-the-readers-share.md) – another place where SharePoint quietly answers with less than the full picture.
