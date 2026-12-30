---
title: "CheckIn with checkintype=1 publishes a draft, so read the library of that file first"
short-title: "checkintype=1 publishes the draft"
summary: "`CheckIn(checkintype=1)` creates a major version that every reader can see; ask the file for `ListItemAllFields/ParentList?$select=EnableMinorVersions` before you decide, and treat an unknown answer as a blocker"
tags: [rest-api, versioning, libraries, spfx]
applies-to: SharePoint Online
last-reviewed: 2026-12-30
---

# CheckIn with checkintype=1 publishes a draft, so read the library of that file first

> **Bottom line.** `CheckIn(comment='…',checkintype=1)` creates a **major** version. In a library with minor versions that makes an unfinished document visible to every reader, without any error or warning. Decide the type from the library **of that file**, and if you cannot read it, do not check in.
>
> **Ve zkratce.** `CheckIn(…,checkintype=1)` vytvoří **hlavní** verzi. V knihovně s koncepty tím rozpracovaný dokument uvidí všichni čtenáři, bez chyby a bez varování. Typ urči podle knihovny **daného souboru**, a když ji nejde přečíst, dokument nevracej.

## Symptom

Your app offers "Check in" on a list of documents. In an open library the user can choose between a draft and a major version. When the same document comes from search results, the choice is missing, the check-in succeeds, and people who should not see the draft can open it.

## Cause

The dialog usually gets its data from the library that happens to be open:

```ts
// `lib` is the library shown on screen – there is none for search results
const minorVersions = !!lib && lib.minorVersions;   // "unknown" silently becomes "no drafts"
checkIn(file, comment, minorVersions ? chosenType : 1);
```

`!!lib && …` folds three states into two. "Not loaded", "failed to load" and "keeps no drafts" all end up as `checkintype=1`. The same happens for a moment after the user switches libraries, while the previous library is still in state.

Two library settings change the impact. With content approval on, a major version waits as *Pending* instead of being published. And `DraftVersionVisibility` decides who sees drafts: `0` lets every reader see them, `1` only people who can edit, `2` only approvers and the author. The leak matters for `1` and `2`.

## Fix

Ask the file which library it lives in. No list title or list URL is needed:

```ts
const url = `${web}/_api/web/GetFileByServerRelativePath(decodedurl=${literal(path)})`
  + `/ListItemAllFields/ParentList?$select=EnableVersioning,EnableMinorVersions`;
```

Then keep the three states apart:

| State | What the dialog does |
|---|---|
| still loading | the button is locked, the dialog says it is checking the library |
| failed | the button is locked, the reason is shown, the user can retry |
| loaded, minor versions on | the user chooses draft or major version |
| loaded, minor versions off | `checkintype=1` is the only sensible value |

## Verify

Upload a test file to a library with minor versions, check it out and check it in with `checkintype=0`. `UIVersionLabel` goes from `0.1` to `0.2` and `Level` stays `2` (draft). With `checkintype=1` it becomes `1.0` and `Level` is `1` (published), unless the library requires content approval. Delete the test file.

## See also

- [Library with required check-out: CheckIn is never sent from SPFx](checkin-never-sent-and-423-on-forced-checkout.md)
