---
title: A link users paste is not a file path – let the shares endpoint resolve it
short-title: Resolve pasted links with shares
summary: "“Copy link” (`/:b:/r/…?d=…`) and library-view (`AllItems.aspx?id=…`) URLs are not the file's path, so a Path filter built from them finds nothing. One GET to `/_api/v2.0/shares/{token}/driveItem` resolves them under the user's rights; a missing file answers 403, not 404."
tags: [rest-api, sharing, links, files]
applies-to: SharePoint Online
last-reviewed: 2026-12-27
---

# A link users paste is not a file path – let the shares endpoint resolve it

> **Bottom line.** Do not use a pasted SharePoint URL as a path. Encode it as a sharing token and call `/_api/v2.0/shares/{token}/driveItem` on the same host: it returns the real URL, list ID and item ID with the caller's permissions. Treat 403 as "no access **or** not there".
>
> **Ve zkratce.** Vloženou adresu ze SharePointu neber jako cestu k souboru. Zakóduj ji jako token a zavolej `/_api/v2.0/shares/{token}/driveItem`: vrátí skutečnou adresu, seznam i položku podle práv uživatele. Odpověď 403 znamená „nemá přístup, **nebo** tam soubor není“.

## Symptom

A user pastes a link to a document they have open. Code that turns the URL into a KQL filter (`Path:"<url>/*"`) or a server-relative path finds nothing and reports that the document does not exist.

## Why

The same file has several URLs, and only one of them is its path:

| Where the link comes from | Shape |
|---|---|
| Copy link | `https://contoso.sharepoint.com/:b:/r/sites/hr/Docs/Policy.pdf?d=…&csf=1&web=1&e=…` |
| Address bar over a library | `https://contoso.sharepoint.com/sites/hr/Docs/Forms/AllItems.aspx?id=%2Fsites%2Fhr%2FDocs%2FPolicy.pdf&parent=…` |
| The path | `https://contoso.sharepoint.com/sites/hr/Docs/Policy.pdf` |

## What to do

```js
// Unicode-safe base64url with the "u!" prefix
const shareToken = url => 'u!' + btoa(encodeURIComponent(url)
  .replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))))
  .replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');

const origin = new URL(pastedUrl).origin;
const r = await fetch(`${origin}/_api/v2.0/shares/${shareToken(pastedUrl)}/driveItem`
  + '?$select=name,webUrl,webDavUrl,lastModifiedDateTime,file,sharepointIds',
  { headers: { Accept: 'application/json' } });
```

- `webDavUrl` is the plain file URL; `sharepointIds` carries `siteUrl`, `listId` and `listItemId`.
- `file` is missing when the link points to a folder.
- `d=` in a copied link is `w` plus the file's UniqueId without dashes, and it **wins over the path**: a link with one file's path and another file's `d` returned the other file. A made-up `d` answered 400 `invalidRequest`. When a link with parameters fails, try once more with the path alone.
- A file that is not there answered **403** `accessDenied` ("The system cannot find the file specified"), not 404. Tell the user both possibilities; "the document does not exist" may be false.
- The call bypasses search, so any scope or exclusion rule your app normally puts into the query has to be checked in code on the resolved URL.

Measured on 27 December 2026 with a PDF in a site library, signed in as an administrator: the plain URL (with and without `?web=1`), the `/:b:/r/` form, the library-view form and a `Doc.aspx?sourcedoc=` URL all resolved to the same item; a folder URL returned an item without `file`. Tokenised links (`/:b:/s/<site>/<token>`) were not part of that measurement.

## See also

- [Sharing links: rename yes, re-upload no](sharing-links-survive-rename-not-reupload.md)
