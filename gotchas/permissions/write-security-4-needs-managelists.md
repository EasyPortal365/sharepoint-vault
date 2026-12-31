---
title: "A list with WriteSecurity 4 ignores Contribute and Edit — only Override List Behaviors gets through"
short-title: WriteSecurity 4 ignores Contribute and Edit
summary: Only Override List Behaviors (`CancelCheckout`, in Design and Full Control) overrides the item-level write block, so giving the group Contribute or even Edit still ends in 403; resolve the role by RoleTypeKind, not by its localised name
tags: [permissions, lists, rest-api, roles, governance]
applies-to: SharePoint Online
last-reviewed: 2026-12-31
---

# A list with WriteSecurity 4 ignores Contribute and Edit — only Override List Behaviors gets through

> **Bottom line.** `WriteSecurity = 4` on a list means "users cannot modify any items", and what overrides it is **Override List Behaviors** (`CancelCheckout`, Low bit `0x100`) — which neither `Contribute` nor `Edit` includes. So the obvious fix, "break inheritance and give the group Contribute on that list", changes nothing: the group still gets 403 on write, and Edit (which does carry ManageLists) gets the same 403. Grant a role that carries it (**Design**, RoleTypeKind 4) instead, and resolve it by **type**, never by its localised name.
>
> **Ve zkratce.** `WriteSecurity = 4` znamená „položky nesmí měnit nikdo“ a obchází to oprávnění **Přepsat chování seznamu** (`CancelCheckout`, bit `0x100`), které nemá Přispívat ani Úpravy. Očividná oprava „rozbij dědičnost a dej skupině Přispívat“ tedy nefunguje – skupina dál dostane 403, a s Úpravami taky. Přiděl roli, která ho má (**Návrh**, RoleTypeKind 4) a hledej ji podle TYPU, ne podle lokalizovaného názvu.

## Symptom

You want one group — say the people who maintain the company branding — to edit exactly one hidden configuration list, without giving them anything else on the site.

You add them to a SharePoint group, break inheritance on the list, grant the group **Contribute**, and the app still fails to save. The Save button is enabled (the app has no way to know), and the write comes back **403**. An administrator testing the same screen sees it work perfectly, because Full Control carries every bit.

## Cause

`WriteSecurity` is the list's *item-level* write restriction:

| Value | Meaning |
|---|---|
| 1 | All users can modify all items |
| 2 | Users can modify only items they created |
| 4 | Users cannot modify any items |

The restriction is bypassed by users who hold **Override List Behaviors** on that list. Among the built-in roles it is carried by **Design** and **Full Control** — but *not* by **Contribute** or **Edit**. Granting either of those therefore grants nothing that the item-level setting does not immediately take away again.

> **Correction (2026-12-26).** Earlier versions of this article said Manage Lists is enough. It is not. The same user with Edit (Low `1011030767`: Manage Lists yes, Override List Behaviors no) got **403** on a `WriteSecurity = 4` list and **204** on a list with `WriteSecurity = 1`. The same holds for `WriteSecurity = 2`, where adding the `0x100` bit was measured to fix it. Design, the fix recommended below, carries the bit. See [Editing others' items needs Override List Behaviors](editing-others-items-needs-override-list-behaviors.md).

## Fix

Break inheritance on that one list and assign a role definition that carries Override List Behaviors — Design is the least privileged built-in one (a custom level, Edit + `0x100`, is narrower still):

```js
// Role definitions are LOCALISED ("Design" / "Návrh" / "Entwerfen") — resolve by type.
// RoleTypeKind: 2 Reader · 3 Contributor · 4 WebDesigner · 5 Administrator · 6 Editor
const rd = await get(`${web}/_api/web/roledefinitions/getbytype(4)?$select=Id`);
const gid = await get(`${web}/_api/web/sitegroups/getbyname('${literal}')?$select=Id`);

await post(`${listApi}/breakroleinheritance(copyRoleAssignments=true,clearSubscopes=true)`);
await post(`${listApi}/roleassignments/addroleassignment(principalid=${gid},roledefid=${rd})`);
```

Two details that decide whether this is correct or a hole:

* **`copyRoleAssignments` depends on what you are protecting.** When you break inheritance to *hide* content, copying is a trap: it brings along every group that had Edit on the web, and Edit carries ManageLists, which lets that group change `ReadSecurity` and `WriteSecurity` on the list (it doesn't [bypass item-level *read*](a-count-over-a-readsecurity-2-list-is-the-readers-share.md) by itself). When you break inheritance only to *widen writing* on a list everyone is meant to read, copying is right — dropping the copied assignments would take reading away from everyone else.
* **Verify by reading the state back**, not by trusting the response codes, and only then remember "done". Both calls need `ManagePermissions`, so an ordinary member silently achieves nothing; a marker written on the strength of a 200 would freeze that state forever.

## Say it out loud in the UI

Until the permission step has actually run, the role cannot write. The screen should admit that rather than offering a button that will fail — an enabled control that always 403s is worse than a disabled one, because the user blames themselves.

## See also

* [Item-level permission defaults on provisioned lists](../lists/item-level-permissions-defaults-on-provisioned-lists.md) — where these `ReadSecurity`/`WriteSecurity` values come from in the first place
