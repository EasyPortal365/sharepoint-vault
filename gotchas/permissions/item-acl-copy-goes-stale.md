---
title: An item with unique permissions keeps the list's roles from the day you broke inheritance — and one query reads them all
short-title: Item permissions copied from the list go stale
summary: "Breaking inheritance on an item with copyRoleAssignments=true snapshots the list's roles, so hardening the list later leaves those items readable and new list roles never reach them; compare each item with today's list roles, and read 500 item ACLs per request with `$expand=RoleAssignments`"
tags: [permissions, items, role-assignments, rest-api, provisioning]
applies-to: SharePoint Online and Server — lists where individual items get extra readers through unique permissions
last-reviewed: 2026-12-22
---

# An item with unique permissions keeps the list's roles from the day you broke inheritance — and one query reads them all

> **Bottom line.** `breakroleinheritance(copyRoleAssignments=true)` on an item copies the list's role assignments **as they are at that moment**. Harden the list next month and every such item is still open to the groups you removed; add a role to the list and it cannot read those items. The target state of an item is *today's list roles + its own extra readers* — compare the whole set, not only the reader you added. `/items?$expand=RoleAssignments/Member,RoleAssignments/RoleDefinitionBindings` returns the ACLs of 500 items in one request.
>
> **Ve zkratce.** `breakroleinheritance(copyRoleAssignments=true)` na položce zkopíruje práva seznamu **v tu chvíli**. Když později seznam zpevníte, tyto položky zůstanou otevřené skupinám, které jste odebrali, a role přidaná na seznam je nepřečte. Cílový stav položky je *dnešní role seznamu + její vlastní čtenáři* – porovnávejte celou sadu, ne jen přidaného čtenáře. `/items?$expand=RoleAssignments/Member,RoleAssignments/RoleDefinitionBindings` vrátí práva 500 položek jedním dotazem.

## Symptom

A list lets an outside person read only the items they are assigned to: inheritance is broken on the item and the person gets Read. Later the list permissions are tightened (site members and visitors removed, a finance group added). The list looks right in **Permissions for this list**, yet:

- site members can still open some older items by URL and see them in `/items`,
- the new group sees most items but not all, so totals computed under its account are too low,
- the permission sync reports nothing to do.

## Cause

The copy is a snapshot. An item with unique permissions no longer inherits, so no later change on the list reaches it. A sync that only checks "does the assigned person have Read?" finds the answer it wants and stops.

## Fix

1. Read the list's role assignments. If the result is empty or the call failed, stop — that is "unknown", not "nobody".
2. Read the items' assignments in bulk:

```http
GET /_api/web/GetList('<server-relative-list-url>')/items
  ?$select=Id,HasUniqueRoleAssignments,RoleAssignments/PrincipalId,RoleAssignments/Member/PrincipalType,RoleAssignments/RoleDefinitionBindings/Id
  &$expand=RoleAssignments/Member,RoleAssignments/RoleDefinitionBindings
  &$top=500
Accept: application/json;odata=nometadata
```

   Follow `odata.nextLink` until it is gone. The response is roughly 1.6 kB per item with a handful of groups.
3. For each item whose set differs from *list roles + own readers*: add what is missing first, then remove what does not belong, then read the item again to verify.
4. Never remove a principal that holds a role on the list itself, even if it is a single user.
5. If you skip the sync when "nothing changed", put the list's roles into that fingerprint. Otherwise a change on the list never triggers it.

## Check

Test with an account of each role against `/items?$select=Id`, not only with an administrator and not only at list level: compare the returned ids with the ids the role should see.

## Related

- [Lowering a web role misses unique-permission objects](lowering-a-web-role-misses-unique-permission-objects.md) — the same snapshot effect one level up
- [Add-only permission sync leaks on owner change](add-only-permission-sync-leaks-on-owner-change.md)
