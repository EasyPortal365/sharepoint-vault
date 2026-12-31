---
title: "`/security/incidents` returns 403 “Account is not provisioned”: it is not a missing role"
short-title: "Defender incidents: 403 not provisioned"
summary: "Without Defender the incidents API answers 403 like a missing role does; read the message and compare it with the tenant's service plans"
tags: [graph, defender, security-incidents, licensing, error-handling]
applies-to: Microsoft Graph v1.0 (security/incidents), Microsoft Defender XDR
last-reviewed: 2026-12-31
---

# `/security/incidents` returns 403 “Account is not provisioned”

> **Bottom line.** The same 403 can mean four things: no licence, Defender not turned on, a missing role, or a missing permission. Read the message, then compare it with the subscribed service plans and the scopes in the token before you tell the admin what to do.
>
> **Ve zkratce.** Stejné 403 může znamenat čtyři věci: chybí licence, Defender není zapnutý, chybí role, nebo chybí oprávnění. Přečtěte text chyby a porovnejte ho s předplatnými a s obory v tokenu, teprve pak správci raďte.

## What we measured

One tenant without any Defender licence, delegated call by a Global Administrator, both permissions approved, December 2026:

```text
GET https://graph.microsoft.com/v1.0/security/incidents
403 Unauthorized
Unauthorized request - Account is not provisioned.
```

We have not measured the wording for a missing role, so do not match on it.

## How to tell the cases apart

| Check | Meaning |
|---|---|
| Message contains “not provisioned”, no Defender service plan in `/subscribedSkus` | licence missing |
| Message contains “not provisioned”, a Defender service plan is there | most likely nobody has turned Defender on; see [Turn on Microsoft Defender XDR](https://learn.microsoft.com/defender-xdr/m365d-enable) |
| Any other 403, `SecurityIncident.Read.All` or `SecurityAlert.Read.All` not in the token | permission not approved |
| Any other 403, both scopes in the token | role missing; [supported roles](https://learn.microsoft.com/graph/api/security-list-incidents?view=graph-rest-1.0) include Security Reader and Global Reader |

Service plans to look for: `ATP_ENTERPRISE`, `THREAT_INTELLIGENCE` (mail), `WINDEFATP`, `MDE_LITE`, `MDE_SMB` (devices), `ATA` (identity), `ADALLOM_S_STANDALONE` (cloud apps). Names are in the [licensing reference](https://learn.microsoft.com/entra/identity/users/licensing-service-plan-reference).

## When the call works

- An empty list is not “all clear”. The incident object does not say since when Defender has been collecting data, so right after turning it on, zero is expected.
- Filter by `lastUpdateDateTime`, not `createdDateTime`: severity can go up later.
- Defender keeps [data for 180 days](https://learn.microsoft.com/defender-xdr/data-privacy). A 30-day window hides an older incident that is still open.
- Send `Prefer: include-unknown-enum-members`, otherwise newer statuses such as `awaitingAction` arrive as `unknownFutureValue`. Treat an unknown status as open.
- An incident with status `redirected` was merged into `redirectIncidentId`. Hide it only when you have really loaded the target.
- Titles, subjects, file names and URLs in evidence may be written by the attacker. Render them as plain text and never as links.
