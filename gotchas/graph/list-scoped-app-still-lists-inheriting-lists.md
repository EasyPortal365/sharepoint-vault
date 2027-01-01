---
title: An app limited to one list still sees the site's other lists — empty, and a bad payload returns 400 before 403
short-title: List-scoped app still sees inheriting lists
summary: "With `Lists.SelectedOperations.Selected`, `/sites/{id}/lists` also returns some lists that inherit from the site, and their `/items` answers 200 with an empty array; `getUserEffectivePermissions` reports nothing for an app principal, and an invalid POST returns 400 even where the app may not write — prove the boundary with a valid create that must fail with 403"
tags: [graph, permissions, selected-permissions, app-only, testing]
applies-to: SharePoint Online, Microsoft Graph v1.0 (application permissions)
last-reviewed: 2027-01-01
---

# An app limited to one list still sees the site's other lists

> **Bottom line.** Give an app `Lists.SelectedOperations.Selected` plus the `write` role on one list, and Graph can still return other lists of that site – in our case four of those that inherit permissions. Reading their items returns `200` with an empty array, not `403`. That is not a leak, but it is not proof of a boundary either. Prove it with a **valid** create request on another list: it must fail with `403 accessDenied`.
>
> **Ve zkratce.** Aplikace s oprávněním `Lists.SelectedOperations.Selected` a rolí `write` na jednom seznamu může přes Graph vidět i další seznamy webu – u nás čtyři z těch, které dědí oprávnění. Čtení jejich položek vrátí `200` a prázdné pole, ne `403`. Není to únik, ale ani důkaz hranice. Tu doloží až **platný** pokus o založení položky v jiném seznamu: musí skončit `403 accessDenied`.

## What we measured (1 January 2027)

A site with about 60 lists, most with unique permissions. The app held `write` on one list only. After the grant, the app was also listed on the site itself with **Limited Access**.

| Request on another list | Inheriting list | List with unique permissions |
|---|---|---|
| Appears in `GET /sites/{id}/lists` | some of them do | no |
| `GET …/items?$top=5` | `200`, empty array (one of the lists held 614 items) | `404 itemNotFound` |
| `PATCH …/items/999999999/fields` | `404 itemNotFound` | `404 itemNotFound` |
| `POST …/items` with an unknown column | `400 invalidRequest` | `404 itemNotFound` |
| `POST …/items` with a valid `Title` | **`403 accessDenied`** (two lists tested) | not tested |

## Three checks that prove nothing

1. **`200` on `/items`.** Count the returned items; the status alone says nothing.
2. **A deliberately broken payload.** It looks like a safe probe, but the column error came back even on lists where a valid create was refused. The app's own list returned the same `400`.
3. **`getUserEffectivePermissions` for the app principal** (`i:0i.t|ms.sp.ext|{appId}@{tenantId}`). It returned an empty mask everywhere, including the list the app can write to. Without that positive control it would have looked like a clean result.

## A probe that works

1. `GET /sites/{id}/lists?$select=id,list` and drop your own list.
2. For each remaining generic list, read a few items and require zero.
3. `POST` a valid item and require `403`. If it succeeds, delete the item at once and stop the job.
4. Run it before the first write and then daily, so a role added later by someone else is noticed.

We did not test creating files in document libraries; they need a probe of their own.

## Source

- [Overview of Selected permissions in OneDrive and SharePoint](https://learn.microsoft.com/graph/permissions-selected-overview)
