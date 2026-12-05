---
title: SharePoint REST rejects a nested $select inside $expand – use slash paths in $select
short-title: Nested `$expand=X($select=…)` is rejected
summary: "`$expand=RoleDefinitionBindings($select=Id)` is OData v4 syntax and SharePoint REST answers 400 InvalidClientQueryException even through SPHttpClient – select expanded properties with `X/Prop` in `$select`"
tags: [rest-api, odata, permissions]
applies-to: SharePoint Online
last-reviewed: 2026-12-05
---

# Nested `$expand=X($select=…)` is rejected – select expanded properties with a slash

> **Bottom line.** SharePoint REST does not support OData v4 nested query options inside `$expand`. `$expand=RoleDefinitionBindings($select=Id,RoleTypeKind)` returns **HTTP 400**. Use `$expand=RoleDefinitionBindings&$select=PrincipalId,RoleDefinitionBindings/Id,RoleDefinitionBindings/RoleTypeKind`.
>
> **Ve zkratce.** SharePoint REST nezná vnořený `$select` uvnitř `$expand` (syntaxe OData v4) a vrátí 400. Vlastnosti rozbaleného objektu vyber lomítkem v `$select`.

## Symptom

A check that reads role assignments after granting a role:

```http
GET …/_api/web/GetList('/sites/hub/Lists/Tasks')/roleassignments?$select=PrincipalId&$expand=RoleDefinitionBindings($select=Id,RoleTypeKind)
```

fails with **HTTP 400**, error code `-1, Microsoft.SharePoint.Client.InvalidClientQueryException`. The message says the expression `RoleDefinitionBindings($select=Id,RoleTypeKind)` is not valid (it comes in the language of the site; measured on a Czech one).

The syntax is valid OData v4, and SPFx's `SPHttpClient` sends OData v4 headers, so it looks like it should work. It does not, with either v3 or v4 headers.

The costly part: when this query is the **verification step** after a write, the write itself succeeds (the role is granted), but the code reads the 400 as "state unknown" and reports a failure. The same step then runs again on every page load.

## Fix

Expand the navigation property, then pick its properties with a **slash path** in the top-level `$select`:

```http
GET …/roleassignments?$expand=Member,RoleDefinitionBindings&$select=PrincipalId,Member/Title,Member/LoginName,RoleDefinitionBindings/Id,RoleDefinitionBindings/Name,RoleDefinitionBindings/RoleTypeKind
```

This returns the trimmed shape you wanted.

## Testing note

If you unit-test against a fake HTTP client, make the fake **reject** the nested form with a 400. A fake that answers any URL containing `roleassignments` lets the wrong query pass the tests and fail only in production.

## Related

- [Lookup fields need `$expand`](lookup-fields-need-expand.md)
- [A folder's `Files` collection rejects a two-level `$expand`](folder-files-reject-a-two-level-expand.md)
