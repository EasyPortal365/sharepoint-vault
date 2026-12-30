---
title: "`UserLoginFailed` in the audit log is not a wrong password: classify by `ErrorNumber`"
short-title: "`UserLoginFailed` is not a wrong password"
summary: MFA interrupts are logged as failures too; ErrorNumber tells them apart, and ClientIP is often there despite the schema docs
tags: [graph, purview, audit-log, entra-id, sign-ins, security]
applies-to: Microsoft Graph (security/auditLog/queries), Microsoft Purview Audit, Microsoft Entra ID
last-reviewed: 2026-12-30
---

# `UserLoginFailed` is not a wrong password

> **Bottom line.** Without Entra ID P1 the sign-in log is closed to apps, so the unified audit log is the fallback for spotting password attacks. Do not count `UserLoginFailed` records: an ordinary sign-in that stops to ask for the second factor is one too. Read `auditData.ErrorNumber` and count only wrong-password and lockout codes. The client address is worth reading as well: the schema page says `ClientIP` is `null` for Entra ID events, but in our sample most records carried it.
>
> **Ve zkratce.** Bez Entra ID P1 je protokol přihlášení pro aplikace zavřený a k hledání útoků na hesla zbývá jednotný audit. Nepočítejte záznamy `UserLoginFailed`: patří mezi ně i běžné přihlášení, které jen čeká na druhý faktor. Čtěte `auditData.ErrorNumber` a počítejte jen kódy špatného hesla a zámku. Vyplatí se číst i adresu: dokumentace schématu uvádí, že je `ClientIP` u událostí Entra ID `null`, v našem vzorku ji ale měla většina záznamů.

## Symptom

A "failed sign-ins" count built on the audit log shows failures for people who never mistyped anything.

## What the records contain

Measured on one tenant without P1 (13 days, 17 `UserLoginFailed` records – a small sample, so treat the ratios as an example, not a rule):

| Field | Present | Note |
|---|---|---|
| `ErrorNumber` | 17 of 17 | the `AADSTS` number as a string |
| `LogonError` | 12 of 17 | symbolic name, e.g. `UserStrongAuthClientAuthNRequiredInterrupt`; the schema page presents it as the reason of the failure, but it can be missing |
| `ClientIP`, `ActorIpAddress` | 11 of 17 | the keys always exist, the value may be empty |
| country or city | never | only the sign-in log has a location |

Not one of the 17 was a wrong password. The most frequent code was `50074` (second factor required).

## What to do

```js
const BAD = [50126, 50056, 50064, 50034];       // wrong password, no such account
const STOPPED = [50053, 50057];                 // lockout or malicious IP, disabled account
const PASSWORD_OK = [50055, 50072, 50074, 50076, 50079, 50158, 500121, 53003]; // typically stopped after the password

function outcome(record) {
  const d = record.auditData || {};
  if (record.operation === 'UserLoggedIn') return 'ok';
  const code = parseInt(d.ErrorNumber, 10);
  if (BAD.includes(code)) return 'bad';
  if (STOPPED.includes(code)) return 'stopped';
  if (PASSWORD_OK.includes(code)) return 'password-ok';
  return 'other';                                // never fold unknown codes into "rejected"
}
```

- Keep an `other` bucket. Codes such as an expired session show up here and are not attacks.
- Treat a missing address as unknown, not as "same place as usual".
- `50053` has two reasons (lockout, or a malicious address); the audit record does not tell them apart.
- The audit log arrives late. Microsoft states typically 60 to 90 minutes for core services such as Exchange and SharePoint, possibly longer for others, and guarantees no time. Show the time of the newest record next to any "no attack" statement.

## See also

- [Audit queries silently return nothing without the per-service scope](audit-query-silently-filters-by-scope.md)
- [`signInActivity` without P1 reports zero inactive accounts](signinactivity-without-p1-reports-zero-inactive.md)
- [Microsoft Entra error codes](https://learn.microsoft.com/entra/identity-platform/reference-error-codes)
- [Search the audit log: record availability](https://learn.microsoft.com/purview/audit-search)
- [Audit log schema](https://learn.microsoft.com/office/office-365-management-api/office-365-management-activity-api-schema)
