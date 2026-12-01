---
title: "A security check that needs Entra ID P1/P2 or Intune returns nothing on an unlicensed tenant — and 'nothing' reads as 'OK'"
short-title: "Licence-gated checks need their own state"
summary: Graph answers a licence-gated read with an empty list, 403 `RequestFromNonPremiumTenant…` or 400 `AadPremiumLicenseRequired`, so a rule that returns no finding scores the tenant as compliant; read the tenant's licences from `/subscribedSkus` service plans, keep a rule → licence table, and show 'can't be checked – licence X missing' as a fourth state that is neither a finding nor OK and never closes an open finding
tags: [graph, licensing, conditional-access, entra-id, intune, audit, scoring]
applies-to: Microsoft Graph v1.0 /subscribedSkus, /identity/conditionalAccess/policies, /auditLogs/signIns, /reports/authenticationMethods/userRegistrationDetails, /roleManagement/directory/roleEligibilitySchedules
last-reviewed: 2026-12-01
---

<!-- Licence expiry keeps CA policies (view/delete, no update) per Microsoft Learn "Microsoft Entra licensing"; 403 text per Microsoft Learn troubleshooting article "Neither tenant is B2C or tenant doesn't have premium license"; service plan names and GUIDs checked 2026-12-01 against the service plan reference. Error shapes: 403 Authentication_RequestFromNonPremiumTenantOrB2CTenant (sign-in log, registration report) and 400 AadPremiumLicenseRequired (PIM, see pim-graph-without-p2 article) observed in production tenants; service plan names per Microsoft Learn "Product names and service plan identifiers for licensing". -->

# Licence-gated checks need their own state

> **Bottom line.** On a tenant without the licence a check needs, Graph either returns nothing to evaluate (no Conditional Access policies – or only leftovers from an expired licence, which Microsoft keeps viewable but not editable), a 403 `Authentication_RequestFromNonPremiumTenantOrB2CTenant`, or a 400 `AadPremiumLicenseRequired`. A rule that simply returns "no finding" then scores the tenant as **compliant**. Read the tenant's licences from `/subscribedSkus`, attach the required licence to each rule as metadata, and give such rules a fourth state: **can't be checked – licence X missing**. It is not a finding, not OK, not part of the score, and it never closes an open finding.
>
> **Ve zkratce.** Bez licence, kterou kontrola potřebuje, vrátí Graph prázdný seznam, 403 `…NonPremiumTenant…` nebo 400 `AadPremiumLicenseRequired`. Pravidlo, které pak „nic nenašlo“, započítá tenant jako **vyhovující**. Licence tenantu čtěte z `/subscribedSkus` a ke každému pravidlu zapište licenci, kterou potřebuje. Takové pravidlo dostane čtvrtý stav **nelze zkontrolovat – chybí licence X**: není to nález, není to „v pořádku“, nepočítá se do skóre a otevřený nález nezavírá.

## Symptom

- A tenant on Microsoft 365 Business Standard (no Entra ID P1) scores **better** on Conditional Access than a tenant with P1 and one imperfect policy.
- The "what wasn't measured" summary doesn't mention Conditional Access at all.
- The opposite mistake shows up in the same code: a plain 403 (missing consent or role) is reported as "licence missing", so the admin is told to buy something they already have.

## Cause

Licensing becomes a condition hidden in each rule's body. Every author solves it differently:
- `if (!p1) return []` – silence, which a scoring engine reads as a pass;
- a one-off "requires P1" label on a single screen;
- a regex over the error text (`/licen[cs]e|premium/`), which also matches unrelated messages.

## Fix / pattern

1. **Licences from service plans.** Call `GET /subscribedSkus` (`Organization.Read.All` or `Directory.Read.All`). Count only SKUs with `capabilityStatus` `Enabled`/`Warning` and `prepaidUnits.enabled > 0`. Map **service plan names**, which stay stable across SKUs:
   - `AAD_PREMIUM` → P1
   - `AAD_PREMIUM_P2` → P1 + P2
   - `INTUNE_A` → Intune
   - `ATP_ENTERPRISE` → Defender for Office 365 P1
   - `LOCKBOX_ENTERPRISE` → Customer Lockbox

   You can also match plan GUIDs as a primary key.
2. **Rule → licence table**, one place. A unit test checks that every key is a real rule and that whole families (all Conditional Access rules) are listed.
3. **Error shapes are evidence even without `/subscribedSkus`.** Two responses mean a missing licence: `RequestFromNonPremiumTenant` (403) and `AadPremiumLicenseRequired` (400). Any other 403 means a missing **permission or role**, not a licence.
4. **The fourth state:**
   - skip evaluation;
   - don't auto-resolve existing findings;
   - make "re-check now" return an error instead of "fixed";
   - leave the rule out of the score as a finding (don't change the denominator silently, say so).

   List the blocked rules per missing licence, with where to get it.
5. **Backward compatibility.** A stored scan without licence data blocks nothing, so old results don't change meaning.

```js
const PREMIUM = /RequestFromNonPremiumTenant|NonPremiumTenant|PremiumLicenseRequired|premium licen[cs]e/i;
const RULE_LICENCE = { 'CA-01': 'entraP1', 'CA-10': 'entraP2', 'DV-01': 'intune' /* … */ };
function licenceGap(tenantHas, ruleId, errors = []) {
  const need = RULE_LICENCE[ruleId];
  if (errors.some(e => PREMIUM.test(e))) return need || 'entraP1';
  if (!need || !tenantHas) return undefined;          // no licence data → don't block (old scans)
  return tenantHas[need] ? undefined : need;
}
```

## Related

- [PIM via Graph without P2](pim-graph-without-p2-returns-400-aadpremiumlicenserequired.md)
- [`signInActivity` without P1 reports zero inactive](signinactivity-without-p1-reports-zero-inactive.md)
- Microsoft Learn: [Product names and service plan identifiers for licensing](https://learn.microsoft.com/entra/identity/users/licensing-service-plan-reference)
- Microsoft Learn: [Microsoft Entra licensing – Conditional Access](https://learn.microsoft.com/entra/fundamentals/licensing#microsoft-entra-conditional-access)
- Microsoft Learn: ["Neither tenant is B2C or tenant doesn't have premium license"](https://learn.microsoft.com/troubleshoot/entra/entra-id/users-groups-entra-apis/b2c-or-tenant-premium-license-sign-in-activities)
