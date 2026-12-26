---
title: A long file name fails with 400 "maxUrlLength" although the file path is legal – the limit is on the request path, and alias parameters avoid it
short-title: Request path over 400 characters needs alias parameters
summary: "SharePoint Online rejects a REST call whose decoded path (web + /_api/… without the query string) is longer than 400 characters – uploads of long names fail with HTTP 400, and `MoveToUsingPath` with two paths in the URL fails already at names of about 90 characters; pass the paths as `@s`/`@d` in the query string"
tags: [rest-api, files, url-length, upload, move, resourcepath]
applies-to: SharePoint Online REST – uploads, moves and copies that address files by path
last-reviewed: 2026-12-26
---

# A long file name fails with 400 "maxUrlLength" although the file path is legal

> **Bottom line.** A file path may be 400 characters long, but so may the **path of the REST request** that carries it – and the request also contains the web, the folder and the method names. `…/AddUsingPath(DecodedUrl='<long name>')` therefore fails long before the file path does, and `…(decodedurl='<source>')/MoveToUsingPath(DecodedUrl='<target>')` carries two full paths. Put the values into **alias parameters in the query string**; that part is not counted.
>
> **Ve zkratce.** Cesta k souboru smí mít 400 znaků, jenže stejný limit platí i pro **cestu REST požadavku**, který ji nese – a v něm je navíc web, složka a názvy metod. Nahrání dlouhého jména proto spadne dřív a přesun, který má v adrese dvě celé cesty, už u jmen kolem 90 znaků. Hodnoty dej do **parametrů v dotazu** (`@s`, `@d`), ten se nepočítá.

## Symptom

An upload works for months, then one user drops a file with a very long name and gets HTTP 400. Or: moving a file between two libraries fails for some files only, and always for the same ones. The body says:

```text
The length of the URL for this request exceeds the configured maxUrlLength value.
```

## What was measured

SharePoint Online, December 2026. Web path 27 characters, folder path 46 characters, `POST …/GetFolderByServerRelativePath(decodedurl=…)/Files/AddUsingPath(DecodedUrl=…)`:

| Name length | Letters | Paths written | Decoded request path | Encoded request path | Answer |
|---|---|---|---|---|---|
| 200 | `a` | in the path | 376 | 384 | 200 |
| 200 | `ř` | in the path | 376 | 1274 | 200 |
| 250 | `a` | in the path | 426 | 434 | **400** |
| 250 | `ř` | in the path | 426 | 1574 | **400** |
| 250 | `a` and `ř` | as `@f`, `@n` in the query string | – | – | 200 |

Two conclusions: the limit applies to the **decoded** path (percent-encoding does not make it worse), and the query string is not part of it.

Moving a file with a 150-character name to another folder: 400 with both paths in the URL, 200 with alias parameters. Calculated for the same site, two paths fit only for names up to 89 characters; a longer web or folder path lowers that further.

## Fix

```http
POST /sites/team/_api/web/GetFileByServerRelativePath(decodedurl=@s)/MoveToUsingPath(DecodedUrl=@d,moveOperations=1)
     ?@s='%2Fsites%2Fteam%2FDocs%2Fvery-long-name.pdf'&@d='%2Fsites%2Fteam%2FArchive%2Fvery-long-name.pdf'
```

- Double the apostrophes in the value first, then `encodeURIComponent` it.
- Every method segment stays in the path, **before** the `?` ([actions must precede the alias query string](actions-must-precede-the-alias-query-string.md)).
- `$select` and `$expand` go into the same query string.

If your code generates the stored name itself, shorten it so that later calls that put the path into the URL (metadata, delete, versions) still fit. Budget for an upload: `web + folder + name + about 105 characters of method text ≤ 400`; the folder path itself starts with the web path, so the web counts twice. Keep the extension; cut the end of the name.

## Related

- [Actions go before the alias query string](actions-must-precede-the-alias-query-string.md)
- Microsoft: [SharePoint limits – file path length](https://learn.microsoft.com/en-us/office365/servicedescriptions/sharepoint-online-service-description/sharepoint-online-limits)
