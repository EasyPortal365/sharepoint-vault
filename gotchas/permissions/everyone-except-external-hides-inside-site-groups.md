---
title: A site's role assignments don't show Everyone except external users inside a group
summary: "On public Microsoft 365 group sites the claim sits in the Members group, so `roleassignments` lists only the group and an audit reports the site as closed – one `siteusers?$expand=Groups` request per site finds it"
tags: [permissions, rest-api, site-groups, audit, everyone-except-external-users]
applies-to: SharePoint Online
last-reviewed: 2026-12-23
---

# A site's role assignments don't show Everyone except external users inside a group

> **Bottom line.** A tenant-wide check that looks for *Everyone except external users* in `roleassignments` finds only direct grants. The common case is different: SharePoint puts the claim into the Members group of a site connected to a **public** Microsoft 365 group, so the whole company can edit and the role assignments show nothing but the group name. Ask which groups the claim belongs to – one request per site – and intersect them with the groups that have a real permission level.
>
> **Ve zkratce.** Kontrola tenantu, která hledá *Everyone except external users* v `roleassignments`, najde jen přímá přiřazení. Běžný případ je jiný: u webu **veřejné** skupiny Microsoft 365 vloží SharePoint claim do skupiny Členové, takže celá firma smí upravovat a v přiřazeních je vidět jen název skupiny. Zeptej se, ve kterých skupinách claim je – jeden dotaz na web – a porovnej je se skupinami, které mají skutečnou úroveň oprávnění.

## Symptom

An audit script reports one site open to the whole organization. Opening the Members group of several others by hand shows *Everyone except external users* with Edit.

## Cause

`_api/web/roleassignments?$expand=Member,RoleDefinitionBindings` returns principals that hold a role directly. A SharePoint group is one principal (`PrincipalType` 8); its members are not part of the response.

The opposite shortcut is wrong as well: the claim being listed in `_api/web/siteusers` means nothing. In a tenant of 43 sites it was there on all 43, including sites where it had no access.

## Fix

1. Find the claim among the site users and remember its `Id`. The login name contains `spo-grid-all-users`; the *Everyone* claim is `c:0(.s|true`.

```
GET /_api/web/siteusers?$select=Id,LoginName&$top=500
```

2. Read the groups it belongs to:

```
GET /_api/web/siteusers?$select=Id,LoginName,Groups/Id&$expand=Groups&$filter=Id eq 4
```

3. Intersect those group ids with the `Member/Id` values from `roleassignments`, counting only real levels – *Limited Access* does not open the site.

Measured on 43 sites: the result matched reading the members of every group on all 43, with a median of 121 ms and a response under 1 kB per site.

## Notes

- **Don't report it as external exposure.** *Everyone except external users* opens a site to the whole company, not to guests. Only the *Everyone* claim can include guests, depending on the tenant's `ShowEveryoneClaim` setting. See [Grant the Everyone claim to external users](https://learn.microsoft.com/troubleshoot/microsoft-365/admin/access-management/grant-everyone-claim-to-external-users).
- **Treat a failed request as unknown, not as "no".** A closed-looking site is the dangerous answer.
- **For a public team, change the privacy instead of removing the claim.** After the Microsoft 365 group is switched to private, SharePoint removes the claim from Members itself. See [Default SharePoint groups](https://learn.microsoft.com/sharepoint/default-sharepoint-groups).
- **Lists with unique permissions need a second request, but only one per site.** Expand the role assignments on the list collection instead of asking each list:

  ```
  GET /_api/web/lists?$select=Id,Title,RoleAssignments/PrincipalId,RoleAssignments/RoleDefinitionBindings/BasePermissions&$expand=RoleAssignments,RoleAssignments/RoleDefinitionBindings&$filter=HasUniqueRoleAssignments eq true and Hidden eq false&$top=500
  ```

  Compare `PrincipalId` with the claim's `Id` and its group ids. Measured on 98 lists across 29 sites: identical to 98 separate requests, median 261 ms, largest response 18 kB for 16 lists. The request returns 403 as a whole when the account may not read permissions on even one of the visible lists, and the answer for the site itself does not predict it: with an account that manages only some sites, the two disagreed on 4 of 32 sites, in both directions. Treat 403 as unknown.
- **An Entra ID group containing every employee looks like any other group.** Adding `or PrincipalType eq 4` to the filter in step 2 returns those groups in the same request; how many people they hold is a separate question for Microsoft Graph.
