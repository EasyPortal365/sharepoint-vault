---
title: "A new list inherits the web's permissions: write sensitive data into it only after breaking inheritance — and check it before every write"
short-title: "New list inherits: harden first, then fill"
summary: "Lists created by provisioning inherit the web's role assignments, so everyone with Read on the web (visitors, external customers) can read them until your code breaks inheritance. If a migration or seed copies sensitive data into the new list before that step, the data is exposed for the seconds or minutes in between. Order: create → break inheritance and grant → verify HasUniqueRoleAssignments → write; guard every later write with the same check."
tags: [permissions, provisioning, migration, breakroleinheritance, lists, security]
applies-to: SharePoint Online apps (SPFx or scripts) that create lists at runtime and then restrict them with breakroleinheritance, especially when moving existing data out of a broadly readable list
last-reviewed: 2026-12-05
---

# A new list inherits the web's permissions: harden first, then fill

> **Bottom line.** A list created through REST/provisioning starts with **inherited** permissions — exactly the web's role assignments. If the web grants Read to visitors or an external customers group, they can read the new list until your hardening step runs `breakroleinheritance` and rewrites the grants. Code that creates the list, **copies sensitive data into it**, and only then hardens it exposes that data for the time in between (measured: ~40 seconds). Write only after hardening succeeded, and make every writer check `HasUniqueRoleAssignments === true` first.
>
> **Ve zkratce.** Nový seznam dědí oprávnění webu – co má na webu Čtení (návštěvníci, zákazníci), čte i ten seznam, dokud ho kód nezpevní. Kdo do něj citlivá data přesune dřív, než zpevnění doběhne, vystaví je (naměřeno ~40 s). Zapisovat až po ověřeném zpevnění a před každým zápisem číst `HasUniqueRoleAssignments === true`.

## Symptom

An app splits a broadly readable settings list into a restricted one. On the admin's next visit it runs, in this order: provisioning (creates the new list), migration (copies the sensitive row), hardening (breaks inheritance, grants admins Full Control and the team Read). Reading the new list's role assignments shortly after the page loads shows the data already there **and** the web's assignments still in place:

```
GET {web}/_api/web/GetList(@l)/roleassignments?$expand=Member,RoleDefinitionBindings&@l='/sites/x/Lists/AppConfig'

Site Visitors: Read
Customers: Read+Limited Access
Admins: Full Control+Limited Access
...
```

A minute later the list is correct. Unit tests passed, because the SharePoint double in the tests had no permission model.

## Why

- A list created with `POST /_api/web/lists` has `HasUniqueRoleAssignments = false`. Until something breaks inheritance, its effective ACL **is** the web's ACL.
- Hardening is usually a separate step (often slower: several `addroleassignment`/`removeroleassignment` calls per list) and may also fail — for example when the current user lacks ManagePermissions.
- Any writer that runs in that window (a migration, a seed, or an admin pressing *Save* in a settings screen before hardening finished) puts the data into a list readable by the whole web.

## What to do

1. **Order:** create the list → break inheritance and grant → **verify** → write. Run the data move only if the hardening result for that list reported success.
2. **Guard the write itself**, not only the boot sequence: before writing sensitive data, read `GetList(@l)?$select=HasUniqueRoleAssignments` and refuse unless it is exactly `true`. A failed read means "unknown" — do not write.
3. **Test the counterexample:** a double where the list still inherits must make both the migration and the save path write nothing.
4. **Measure live** with `roleassignments` (or `EffectiveBasePermissions` under a low-privileged account) right after the first run, not only after it settles.

The same applies to any feature that **creates and immediately fills** a list: imports, seeding demo data that contains personal data, or moving rows out of a shared list.

## Related

- [HEAD on a denied file returns 200 from AccessDenied](./head-on-a-denied-file-returns-200-from-accessdenied.md)
