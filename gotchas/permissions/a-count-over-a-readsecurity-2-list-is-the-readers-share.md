---
title: A count over a ReadSecurity 2 list is only the reader's share — and the bit that says "sees everything" is Override List Behaviors, not Manage Lists
short-title: A count over a ReadSecurity 2 list is only the reader's share
summary: Item-level read security filters rows silently, so a client-side count or ranking is the reader's own rows; show it only with `ReadSecurity = 1` or Override List Behaviors (`0x100`) in the reader's mask — Manage Lists (`0x800`) is not enough, so the Edit role (`0x3C431AEF`) sees only its own rows too
tags: [permissions, lists, item-level-security, effective-permissions, aggregates]
applies-to: SharePoint Online and Server — any client-side count, sum or ranking computed from a list with item-level read security
last-reviewed: 2026-12-31
---

# A count over a ReadSecurity 2 list is only the reader's share — and the bit that says "sees everything" is Override List Behaviors, not Manage Lists

> **Bottom line.** On a list with `ReadSecurity = 2` ("read only items the user created"), an ordinary reader gets only their own rows — HTTP 200, no error, nothing in the response saying it is partial. A count or ranking you compute in the browser is therefore the reader's share, not the total. Show the number only when the reader provably sees everything: `ReadSecurity = 1`, or **Override List Behaviors** (`CancelCheckout`, `0x100`) in the reader's effective permissions. **Manage Lists** (`0x800`) is not enough: an account with the built-in Edit level gets only its own rows as well.
>
> **Ve zkratce.** Na seznamu s `ReadSecurity = 2` („číst jen vlastní položky“) dostane běžný čtenář jen svoje řádky – HTTP 200, žádná chyba, nic, co by řeklo, že je výsledek neúplný. Počet nebo pořadí spočítané v prohlížeči je tedy podíl čtenáře, ne celek. Číslo ukazuj jen tomu, kdo prokazatelně vidí všechno: `ReadSecurity = 1`, nebo **Přepsat chování seznamu** (`CancelCheckout`, `0x100`) v jeho efektivních právech. **Spravovat seznamy** (`0x800`) nestačí: i účet s vestavěnou úrovní Úpravy dostane jen svoje řádky.

## Symptom

Per-user rows are the right way to store votes, ratings or acknowledgements: one row per person, readable and writable only by its author (`ReadSecurity = 2`, `WriteSecurity = 2`). Then a feature needs a total — "helped 12 people", "most helpful first" — and computes it from those rows:

- The site owner sees correct totals and a sensible ranking.
- An ordinary member sees 0 or 1 on every item, and "most helpful" sorts by their own clicks.
- No request fails, so nothing in the logs or the UI hints at it.

## Cause

Item-level read security filters the rows per caller, silently. The rows the server returns are exactly the rows the caller may read, and a 200 with a short list looks like a small list.

What bypasses it is **Override List Behaviors** (`CancelCheckout`, `0x100` in the low half of the permission mask). **Manage Lists** (`0x800`) does not, wherever the role is granted. Measured in SharePoint Online in December 2026 with an ordinary account that is not a site collection administrator and a row created by somebody else (the three cases with Edit on the site on two communication sites):

| The account's role | List permissions | `/items` returns |
|---|---|---|
| Member of the site's default Members group (Edit on the site) | inherited | HTTP 200, own rows only |
| Another group with Edit on the site | inherited | own rows only, also after about 20 seconds and in a newly loaded page |
| Edit on the site **and** on the list | unique | own rows only, also after 2 minutes |
| Edit on the list only, Read on the site | unique | own rows only; another user's item returns 404 |
| Custom level on the list: Edit **plus** `0x100` | unique | **all rows** |

So a reviewer or approver who must read other people's rows needs Override List Behaviors on the list.

**That doesn't make Edit safe.** Whoever holds Manage Lists can change `ReadSecurity` and `WriteSecurity` on the list with one `PATCH` and then read everything. Against somebody who does it on purpose, item-level security is not a boundary. Give ordinary people Contribute on a list with its own permissions.

> **Correction (2026-12-31).** Earlier versions of this article said Manage Lists alone bypasses item-level read, and called it measured on a modern team site. That conclusion came from the permission mask, not from the rows `/items` returned. The measurements above disprove it for communication sites. A team site (`STS#3`) has not been measured this way yet.

The trap when you write the check: the two bits don't always come together in the built-in levels.

| Level | Low mask | Manage Lists `0x800` | Override List Behaviors `0x100` |
|---|---|---|---|
| Full Control | `0xFFFFFFFF` | yes | yes |
| Design | `0x3C5F1BFF` | yes | yes |
| **Edit** | `0x3C431AEF` | **yes** | **no** |
| Contribute | `0x3C4312EF` | no | no |
| Read | `0x08431061` | no | no |

(Standard role masks; the Edit value is the one `getusereffectivepermissions` returns for an Edit member — see [Check another user's effective permissions](../../snippets/rest/check-another-users-effective-permissions.md).) A check written on Manage Lists shows every Edit member their own share as if it were the total — and on a site where the Members group holds Edit, that is nearly everyone.

## Fix

Measure completeness before you claim a number:

```ts
const lit = encodeURIComponent(listUrl.split("'").join("''"));
const info = await get(`${web}/_api/web/GetList(@u)?@u='${lit}'&$select=ReadSecurity,EffectiveBasePermissions`);
const low = Number(info.EffectiveBasePermissions?.Low);
const OVERRIDE_LIST_BEHAVIORS = 0x100;   // CancelCheckout; Manage Lists (0x800) is not enough
const seesAll = info.ReadSecurity === 1 || (Number.isFinite(low) && (low & OVERRIDE_LIST_BEHAVIORS) !== 0);
// unreadable mask → false: show no number rather than a wrong one
```

- `seesAll === false` → don't show the count and disable sorting by it, with a short reason. An absent number is honest; a small one is not.
- Page through to the end and admit truncation: if you stop after N pages, report "incomplete" instead of the partial sum.
- If a role must see the total, grant it a level that includes Override List Behaviors (`0x100`) on the list, and check `/items` with an account of that role.
- In tests, use the real masks of the built-in levels. A fake that gives every user a full mask lets a check on the wrong bit pass.

## Notes

- `(low & 0x100)` works because `0x100` sits in the low 32 bits; the mask comes back as decimal strings in `Low`/`High` ([Effective permissions come as a bitmask](../security/effective-permissions-bitmask-off-by-one.md)).
- The same partial read makes an administrator "recount" dangerous: rebuilding a stored aggregate from the rows an account can see wipes out everybody else's votes unless that account reads everything — [View counts and ratings written by readers cannot live in a list only editors may write](../lists/reader-written-counters-belong-in-their-own-list.md).
- Why the rows and not a stored counter: [SharePoint REST has no increment](../rest-api/a-counter-written-from-a-stale-read-loses-votes.md).
- Background on the setting itself: [A provisioned list with ReadSecurity=2 looks perfect to an admin and empty to everyone else](../lists/item-level-permissions-defaults-on-provisioned-lists.md).
