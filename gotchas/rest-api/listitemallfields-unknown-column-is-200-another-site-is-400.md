---
title: On a file's ListItemAllFields an unknown column answers 200 – and the 400 you get means "the file is in another site"
short-title: ListItemAllFields – unknown column is 200, another site is 400
summary: "`GetFileByServerRelativePath(...)/ListItemAllFields?$select=<column>` returns 200 without the property when the library has no such column (unlike `/items?$select=`, which returns 400); a 400 with System.ArgumentException means the file belongs to another site collection – ask `SP.Web.GetWebUrlFromPageUrl` for its web and read it there"
tags: [rest-api, files, columns, classification, error-handling]
applies-to: SharePoint Online REST – code that reads one custom column of a file by its path, for example a classification or approval flag
last-reviewed: 2026-12-24
---

# On a file's ListItemAllFields an unknown column answers 200 – and the 400 you get means "the file is in another site"

> **Bottom line.** For `/_api/web/GetFileByServerRelativePath(decodedurl='…')/ListItemAllFields?$select=MyFlag`, a library **without** the column answers **200** and simply leaves the property out. A **400** on the same call has a different meaning: `Server relative urls must start with SPWeb.ServerRelativeUrl` – the file lives in another site collection than the web you called. If you treat every 400 as "the column is missing, so the flag is not set", you silently skip the check for every file from another site.
>
> **Ve zkratce.** U `/_api/web/GetFileByServerRelativePath(decodedurl='…')/ListItemAllFields?$select=MyFlag` odpoví knihovna **bez** toho sloupce **200** a vlastnost v odpovědi jen chybí. **400** na stejném volání znamená něco jiného: `Server relative urls must start with SPWeb.ServerRelativeUrl` – soubor leží v jiné kolekci webů než web, na který voláš. Když každou 400 bereš jako „sloupec chybí, příznak není nastavený“, tiše přeskočíš kontrolu u všech souborů z jiného webu.

## Symptom

A check reads a flag column (classification, "do not share", approval) before a file is used. It follows the rule everybody knows from list items – "400 = the column does not exist, so the file cannot be flagged" – and passes. A flagged document picked from a different site goes through unchecked.

## What was measured

SharePoint Online, December 2026, read-only calls from a site page:

| Call | Answer |
|---|---|
| `/items?$select=MissingColumn` | `400` |
| file in this site, `ListItemAllFields?$select=MissingColumn` | `200`, property not in the body |
| file in **another site collection** | `400`, `-2147024809, System.ArgumentException`, "Server relative urls must start with SPWeb.ServerRelativeUrl" |
| the same file asked from the **root** site | `404` |
| file that does not exist (a file you cannot read [answers 404 too](../permissions/head-on-a-denied-file-returns-200-from-accessdenied.md)) | `404` |

## Fix

Keep three outcomes, not two: the value, "no flag", and **"not known"**.

```js
async function readFlag(webUrl, path, column) {
  const p = encodeURIComponent(path.replace(/'/g, "''"));
  const r = await fetch(`${webUrl}/_api/web/GetFileByServerRelativePath(decodedurl='${p}')/ListItemAllFields?$select=${column}`,
    { headers: { Accept: 'application/json;odata=nometadata' } });
  if (r.ok) return { known: true, value: (await r.json())[column] || '' }; // no column = no flag
  return { known: false, status: r.status };                               // 400/404 = wrong web, missing file or no access; anything else = the read failed
}

// Not known because of 400/404 → find the web the file really belongs to and ask there.
async function webOf(anyWebUrl, absoluteFileUrl) {
  const r = await fetch(`${anyWebUrl}/_api/SP.Web.GetWebUrlFromPageUrl(@v)?@v='${encodeURIComponent(absoluteFileUrl.replace(/'/g, "''"))}'`,
    { headers: { Accept: 'application/json;odata=nometadata' } });
  return r.ok ? (await r.json()).value : null;
}
```

If the answer is still "not known" after the second read, treat the file as **not usable** and say so. A flag that protects something must never be read as "not set" just because the read failed.

## Related

- [`fields/getbyinternalnameortitle` answers 400, not 404, for a missing column](getbyinternalnameortitle-400-not-404.md)
- [A missing lookup field returns 400, not 404](missing-field-lookup-returns-400-not-404.md)
