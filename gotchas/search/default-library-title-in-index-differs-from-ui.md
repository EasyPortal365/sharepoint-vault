---
title: The default document library has a different title in the search index than in the UI
short-title: Default library title differs in the index
summary: Search returns "<Site> - Documents" while the UI says the localized name; match on title, URL and default-library aliases
tags: [search, libraries, localization, kql]
applies-to: SharePoint Online
last-reviewed: 2026-12-04
---

# The default document library has a different title in the search index than in the UI

> **Bottom line.** Search indexes the site's default library as `<Site title> - Documents`, even when the UI shows a localized name such as "Dokumenty". The URL is always `Shared Documents`. A `Title:<what the user typed>*` query therefore misses it. Resolve a library by its title, its last URL segment and the known default-library names, and if the title query finds nothing, list every library in scope and match locally.
>
> **Ve zkratce.** Vyhledávání má výchozí knihovnu webu v indexu pod názvem `<Název webu> - Documents`, i když UI ukazuje lokalizovaný název „Dokumenty“. Adresa je vždy `Shared Documents`. Dotaz `Title:<co uživatel napsal>*` ji proto nenajde. Knihovnu hledej podle názvu, posledního segmentu adresy a obvyklých jmen výchozí knihovny. Když dotaz podle názvu nic nenajde, vypiš všechny knihovny v rozsahu a porovnej je lokálně.

## Symptom

You look up a library by name through search, for example when someone asks "how many documents are in the Documents library?":

```
Title:Dokumenty* contentclass:STS_List_DocumentLibrary
```

Other libraries come back, but the site's default library does not, even though the user typed exactly what the site navigation shows.

## Cause

Measured on a Czech-language site (December 2026):

| Source | Value |
|---|---|
| REST `/_api/web/lists` → `Title` | `Dokumenty` |
| REST → `RootFolder/ServerRelativeUrl` | `/sites/X/Shared Documents` |
| Search `contentclass:STS_List_DocumentLibrary` → `Title` | `X - Documents` |

Other built-in libraries behave the same way (`X - Site Assets`, `X - Style Library`, `X - Form Templates`). Libraries you create yourself appear in search under the title they were created with, without the site prefix.

The search `Path` of a library hit is its default view (`…/Shared Documents/Forms/AllItems.aspx`). The library root is the part before `/Forms/`.

## Fix

1. Query `Title:<word>*` first; that's cheap and works for libraries you created yourself.
2. If nothing matches, query all libraries in scope (`* contentclass:STS_List_DocumentLibrary`, row limit around 50) and match locally.
3. Match each library against several names:
   - the search title with the `<Site title> - ` prefix removed,
   - the last segment of the library root URL, decoded (`Shared%20Documents` → `Shared Documents`),
   - for the `Shared Documents` library, also the names people actually use for it, such as `Documents`, `Shared Documents` and the localized name (`Dokumenty`, `Sdílené dokumenty`, …).
4. Compare without diacritics, in lowercase, and on whole words.

```ts
function libraryNames(lib: { title: string; url: string; siteTitle?: string }): string[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const t = lib.siteTitle && lib.title.indexOf(lib.siteTitle + ' - ') === 0
    ? lib.title.substring(lib.siteTitle.length + 3) : lib.title;
  const seg = norm(decodeURIComponent(lib.url.replace(/\/+$/, '').split('/').pop() || ''));
  const names = [norm(t), seg];
  if (seg === 'shared documents') names.push('documents', 'dokumenty', 'shared documents', 'sdilene dokumenty');
  return names.filter(Boolean);
}
```

## Related

- [ParentLink points at a view, not the library](parentlink-points-at-a-view-not-the-library.md)
- [Compare SharePoint paths decode-first](compare-sharepoint-paths-decode-first.md)
