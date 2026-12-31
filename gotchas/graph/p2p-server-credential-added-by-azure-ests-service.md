---
title: "`Add service principal credentials` by Azure ESTS Service on P2P Server is Microsoft renewing its own certificate"
short-title: "P2P Server credential alert is a renewal"
summary: "An audit alert on new app credentials fires when Entra ID renews the P2P Server certificate; match the actor and `urn:p2p_cert` before you silence it"
tags: [graph, entra-id, audit-log, service-principals, monitoring]
applies-to: Microsoft Graph v1.0 (auditLogs/directoryAudits), Microsoft Entra ID with joined Windows devices
last-reviewed: 2026-12-31
---

# P2P Server credential alert is a renewal

> **Bottom line.** If the audit log says that `Azure ESTS Service` added credentials to `P2P Server`, Entra ID renewed the certificate it uses for Remote Desktop between joined devices. Exclude exactly that pair, not the whole operation.
>
> **Ve zkratce.** Když protokol auditu hlásí, že `Azure ESTS Service` přidala přihlašovací údaj aplikaci `P2P Server`, Entra ID si obnovila certifikát pro vzdálenou plochu mezi připojenými počítači. Z upozornění vynechte jen tuhle dvojici, ne celou operaci.

## What happened

New credentials on a service principal are worth an alert, because that is how an attacker keeps access. Ours fired although no person had made the change. Read only, December 31, 2026:

| Field | Value |
|---|---|
| `activityDisplayName` | `Add service principal credentials`, twice within about a minute |
| `initiatedBy.user` | null |
| `initiatedBy.app.displayName` | `Azure ESTS Service`, with `appId` null |
| Target | `P2P Server` |
| New key | `CN=MS-Organization-P2P-Access [2026]`, valid for one year |

The service principal still held the older keys, one for every year since 2018. Each one started about eleven months after the previous one.

One detail makes it look worse than it is: `appOwnerOrganizationId` is **your own tenant**, not Microsoft's, so a filter on first-party apps does not catch it.

## Check that it is the real one

Anybody who can register an app can call it `P2P Server`. Microsoft's [device FAQ](https://learn.microsoft.com/entra/identity/devices/faq) gives the test: `servicePrincipalNames` must contain `urn:p2p_cert`. Ours did, next to the app ID.

```http
GET https://graph.microsoft.com/v1.0/servicePrincipals/{target id}?$select=displayName,servicePrincipalNames,keyCredentials
```

## Exclude the pair, not the operation

```js
const isRenewal = e =>
  e.activityDisplayName.trim().startsWith('Add service principal credentials') &&
  !e.initiatedBy.user &&
  e.initiatedBy.app?.displayName === 'Azure ESTS Service' &&
  e.targetResources.length > 0 &&
  e.targetResources.every(t => t.id === p2pServerId); // the id you verified above
```

## Mistakes to avoid

- **Dropping every event without a user.** An attacker who holds an app secret also acts as an app.
- **Removing the "unknown" credential.** Entra ID uses it to issue the certificates for Remote Desktop between your joined devices.

## See also

- [Frozen app sign-in activity report](service-principal-sign-in-activity-can-be-frozen.md)
- [Security operations for applications (Microsoft Learn)](https://learn.microsoft.com/entra/architecture/security-operations-applications)
