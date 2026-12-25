---
title: Changing a role assignment with remove-then-add leaves the group without access in between
short-title: Change a role by adding first, then removing
summary: "SharePoint lets one principal hold several role definitions on the same object, so add the new role first and remove the old one second. A hardening pass that blindly removes every other built-in role and re-adds the target also writes on a healthy site: 172 writes per new browser in one measured app"
tags: [permissions, security, rest-api, provisioning]
applies-to: SharePoint Online
last-reviewed: 2026-12-25
---

# Change a role by adding first, then removing

> **Bottom line.** One principal can hold two role definitions on the same list at once, and removing one leaves the other in place. So read the assignments, add the missing role first, then remove only the roles that are really there. If the read or the add fails, remove nothing.
>
> **Ve zkratce.** Jeden principal může mít na témže seznamu dvě úrovně oprávnění naráz a odebrání jedné nechá druhou být. Přiřazení proto nejdřív přečti, přidej chybějící roli a teprve pak odeber jen ty role, které tam opravdu jsou. Když se nepovede čtení nebo přidání, neodebírej nic.

## Symptom

A provisioning step sets "group X has role Y on this list" by removing every other built-in role and then adding Y:

- a user who opens the app while an administrator's browser runs the step can hit the gap and be refused on a list they normally use (this follows from the order of the writes, we did not catch it live);
- if the add fails (429, a closed tab), the group stays without access until somebody runs the step again;
- the step writes on every run, even when the permissions were already correct. In one measured app this was 134 removes and 38 adds each time an administrator opened it in a new browser.

## Cause

`removeroleassignment` for a role that the principal does not have returns success (all 134 answered 204 on a site whose roles were already correct), so a blind loop over all built-in roles looks harmless and never reports anything. The order "remove, then add" also looks natural, as if a principal could hold only one role. It can hold several on the same object.

## Fix

```
acl = GET {list}/roleassignments?$expand=Member,RoleDefinitionBindings
if the read failed            -> stop, report "not done", remove nothing
if target role is missing     -> POST {list}/roleassignments/addroleassignment(principalid={id},roledefid={target})
if the add failed             -> stop, keep the old role, report "not done"
for each other built-in role the principal really has
                              -> POST {list}/roleassignments/removeroleassignment(principalid={id},roledefid={role})
re-read and verify before writing any "done" marker
```

- Decide what to remove from the bindings you read, not from a fixed list of roles.
- Leave custom permission levels alone unless your policy says otherwise.
- An unreadable list of assignments is not an empty one. Returning `[]` on error makes the final "only allowed principals are here" check pass by mistake.
- When raising access the order does not cost anything. When lowering it, the principal keeps the old, wider access for the length of one request.

## Two steps must not own the same role

A related trap: a generic hardening step grants Contribute, and a later custom step swaps it for a custom level without delete. The end state is right, so a check at the end of the run passes. In between, the group can delete items, and the pair repeats on every run because the first step keeps "repairing" what the second one changed on purpose.

We measured it on a test site: the run was interrupted between the two steps, and Contribute stayed next to the custom level on four lists.

- Let one step decide the role on an object. Teach the generic step about the custom level instead of correcting its result.
- If the custom level is missing or somebody changed it, stop and report. Do not fall back to the wider built-in role.

## How to test it

Use a fake site that keeps the real state of the assignments and records every moment when a principal has no role:

- a healthy list produces zero writes;
- a role change produces the add before the remove;
- fail each single read in turn, and no principal may ever end up without a role;
- stop the run after each single write in turn, and no principal may end up with more rights than before the run.

## Sources

- Measured on SharePoint Online on a throwaway list: Edit and Contribute held together by one group, after removing Edit the group kept Contribute.
- [Authorization, users, groups, and the object model in SharePoint](https://learn.microsoft.com/en-us/sharepoint/dev/general-development/authorization-users-groups-and-the-object-model-in-sharepoint) — users and groups are assigned to one or more role definitions on a website, list, folder or document.
- Related: [Narrowing to Read leaves the principal with nothing](narrowing-to-read-checks-view-before-stripping-write.md)
