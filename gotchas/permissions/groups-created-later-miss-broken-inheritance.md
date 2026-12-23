---
title: A group created after inheritance was broken never reaches that library
short-title: Later groups miss broken inheritance
summary: "Break inheritance on Site Pages with a copy of roles, add a new group to the web later, and its members get You need access on the page although they have Contribute on the site; check that the group can read, not only that it cannot write"
tags: [permissions, site-pages, groups, role-assignments, provisioning]
applies-to: SharePoint Online and Server - any list or library with unique permissions on a site that keeps getting new groups
last-reviewed: 2026-12-23
---

# A group created after inheritance was broken never reaches that library

> **Bottom line.** `breakroleinheritance(copyRoleAssignments=true)` copies the roles that exist *at that moment*. Every group you add to the web later has to be added to each uniquely permissioned list and library too - including Site Pages, or its members cannot open the page your app lives on.
>
> **Ve zkratce.** Zlomení dědění zkopíruje jen role, které existují v tu chvíli. Skupinu přidanou na web později je potřeba přidat i na každý seznam a knihovnu s vlastními oprávněními, včetně Stránek webu.

## Symptom

- A user is in a custom SharePoint group with **Contribute** on the site. All lists of the app work.
- Opening `/SitePages/App.aspx` shows **You need access** (`AccessDenied.aspx?...&Type=item`).
- Site owners, members and visitors open the same page without a problem, so the person who tests it never sees it.

## Cause

Somebody protected Site Pages earlier: contributors can otherwise edit and delete every page (see [contribute-on-the-web-can-edit-and-delete-site-pages](contribute-on-the-web-can-edit-and-delete-site-pages.md)). The library has had unique permissions since then. The new group was granted a role on the **web**, which only flows to objects that still inherit.

Do not confuse this with **sharing**. When somebody shares, or stops sharing, an item that contains other items, Microsoft describes "a one-time push down" of that change to all child items, "even those with broken inheritance" ([Permissions inheritance in SharePoint](https://learn.microsoft.com/en-us/sharepoint/what-is-permissions-inheritance)). So a person can turn up on an item with unique permissions because its parent folder was shared. The role assignment on the web described here did not reach the library.

A reconciliation script that only asks "does any of my groups have too much?" passes: a group with no assignment at all has nothing to remove.

## Fix

Check both halves of a "read only" policy - *cannot write* **and** *can read* - and only touch a library that already has unique permissions:

```http
GET  /_api/web/GetList('/sites/demo/SitePages')?$select=HasUniqueRoleAssignments
GET  /_api/web/GetList('/sites/demo/SitePages')/roleassignments?$expand=RoleDefinitionBindings&$top=100
POST /_api/web/GetList('/sites/demo/SitePages')/roleassignments/addroleassignment(principalid=18,roledefid=1073741826)
```

`1073741826` is the built-in **Read** level. Look the id up through `/_api/web/roledefinitions` (`RoleTypeKind eq 2`) instead of hard-coding it. If the library still inherits, leave it alone: the web decides who reads it, and breaking inheritance just to add a reader creates the same trap for the next group.

## How to catch it earlier

- Test each role with an account that has **only that role**, and start from the page URL, not from the lists.
- After adding a group to a web, list everything with unique permissions: `/_api/web/lists?$select=Title,HasUniqueRoleAssignments`.
