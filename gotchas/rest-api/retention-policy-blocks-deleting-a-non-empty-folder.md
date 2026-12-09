---
title: A retention policy stops a folder with files from being deleted — recycle the files first, then the folders
short-title: Retention blocks deleting a non-empty folder
summary: "`folder/recycle()` returns `500 -2130575223` on sites under a Purview retention policy; recycle files one by one, then empty folders bottom-up"
tags: [rest-api, retention, purview, folders, cleanup]
applies-to: "SharePoint Online REST, sites covered by a Microsoft Purview retention policy (Preservation Hold Library present)"
last-reviewed: 2026-12-09
---

# A retention policy stops a folder with files from being deleted

> **Bottom line.** On a site covered by a Microsoft Purview retention policy, `POST …/GetFolderByServerRelativePath(decodedurl='…')/recycle()` on a folder that still holds files fails with `500` and code `-2130575223` ("you must first delete all the items in this folder"). Recycling the **files** one by one works; retention keeps its own copy in the Preservation Hold Library. So delete files first, then empty subfolders from the bottom up, then the folder. And don't let a cleanup step stop a process whose result is already done.
>
> **Ve zkratce.** Na webu pod retenční politikou Microsoft Purview vrátí `POST …/GetFolderByServerRelativePath(decodedurl='…')/recycle()` u složky se soubory chybu `500` s kódem `-2130575223`. **Soubory** jednotlivě do koše jdou, kopii si nechá Knihovna pro uchovávání. Mažte proto nejdřív soubory, pak prázdné podsložky odspodu a nakonec složku. A úklid nesmí zastavit proces, jehož výsledek je už hotový.

## Symptom

A publishing process copies a document into a working folder, converts it, uploads the result and then recycles the working folder. On one customer's site the last step always failed:

```
POST …/GetFolderByServerRelativePath(decodedurl='/sites/x/Drafts/_work/doc-key')/recycle()
→ 500 {"odata.error":{"code":"-2130575223, Microsoft.SharePoint.SPException", …}}
```

The document was already in the target library, but the process reported "interrupted", and every retry failed the same way. The vendor's own test tenant has no retention policy, so it never happened there.

## Cause

Microsoft documents this in [Unable to delete items in SharePoint and OneDrive](https://learn.microsoft.com/troubleshoot/sharepoint/administration/unable-to-delete-files): a retention policy can prevent folder deletion, and the files inside must be moved or deleted first. Deleting a file under a retention policy is allowed – SharePoint copies the original into the site's Preservation Hold library, which it creates when first needed ([Learn about retention for SharePoint and OneDrive](https://learn.microsoft.com/purview/retention-policies-sharepoint)). The error code `-2130575223` is what we saw on the affected site.

## Fix

```ts
async function recycleFolder(path: string): Promise<void> {
  for (const f of await folderFiles(path)) await recycleFile(f.serverRelativeUrl);
  for (const sub of await subfolders(path)) await recycleFolder(path + '/' + sub);
  await post(`/_api/web/GetFolderByServerRelativePath(decodedurl='${path}')/recycle()`);
}
```

- Catch cleanup errors in the step that only tidies up. Log them as "deferred" and carry on, then retry in a later housekeeping pass.
- A housekeeping loop over many folders should skip the one it can't delete, not stop at it.
- Your test tenant probably has no retention policy, so cover this with a test that fakes the `500`.
