---
title: "Who still uses SMTP AUTH: read it from interactive sign-ins, and do not treat `Unknown` as a legacy client"
short-title: "SMTP AUTH in the sign-in log"
summary: "SMTP AUTH sign-ins showed up as interactive with authenticationProtocol ropc; clientAppUsed `Unknown` is not proof of a legacy client"
tags: [graph, entra-id, sign-ins, exchange-online, smtp-auth, legacy-authentication]
applies-to: Microsoft Graph beta (auditLogs/signIns), Exchange Online, Microsoft Entra ID P1
last-reviewed: 2026-12-30
---

# Who still uses SMTP AUTH

> **Bottom line.** Before you turn SMTP AUTH off, list the accounts that really send through it: filter the sign-in log by `clientAppUsed eq 'Authenticated SMTP'` and `status/errorCode eq 0`. In our tenant they were interactive sign-ins, so the default query found them. When you look for legacy clients in general, leave `Unknown` out.
>
> **Ve zkratce.** Než SMTP AUTH vypnete, zjistěte, které účty přes něj opravdu odesílají: v protokolu přihlášení filtrujte `clientAppUsed eq 'Authenticated SMTP'` a `status/errorCode eq 0`. V našem tenantu to byla interaktivní přihlášení, takže je našel výchozí dotaz. Když hledáte starší klienty obecně, hodnotu `Unknown` vynechte.

## Why now

Microsoft starts turning off Basic authentication for SMTP AUTH in existing tenants toward the end of January 2027, gradually. A temporary exemption goes through a self-service diagnostic, for at most 50 mailboxes and until March 31, 2027. `SmtpClientAuthenticationDisabled = $false` does not grant one. Check the [Exchange Team announcement](https://techcommunity.microsoft.com/blog/exchange/reminder-smtp-auth-basic-authentication-will-be-disabled-by-default-soon/4583078) before you plan, the dates have moved before.

## What we measured

One tenant under a password attack, December 2026, read only:

| Question | Result |
|---|---|
| Successful SMTP AUTH sign-ins, 30 days, interactive | 173, one account |
| SMTP AUTH sign-ins, 30 days, non-interactive | 0 |
| `authenticationProtocol` on successful ones | `ropc` in all 173 |
| `authenticationProtocol` on failed ones | `none` |
| Share of SMTP AUTH in all interactive sign-ins, 7 days | 598 of 888, mostly the attack |
| `clientAppUsed` = `Unknown` in non-interactive sign-ins | 109 of 1,000, of which 107 successful |

We did not see an SMTP sign-in with OAuth, so we cannot say how it looks in the log.

## Query

```http
GET https://graph.microsoft.com/beta/auditLogs/signIns
  ?$filter=createdDateTime ge 2026-12-01T00:00:00Z
    and status/errorCode eq 0
    and clientAppUsed eq 'Authenticated SMTP'
  &$select=userId,userPrincipalName,createdDateTime,authenticationProtocol
  &$top=999
```

It took 15 to 25 seconds for 30 days.

## Mistakes to avoid

- **"Everything except Browser and Mobile Apps is legacy."** That rule turns `Unknown` into a finding, although the value says only that the client was not recognised.
- **Reporting successful IMAP, POP or ActiveSync sign-ins as password sign-ins.** Exchange Online no longer accepts Basic authentication for them, so a successful one used Modern authentication ([Microsoft Learn](https://learn.microsoft.com/exchange/clients-and-mobile-in-exchange-online/deprecation-of-basic-authentication-exchange-online)).
- **Turning SMTP AUTH off first and asking later.** A scanner, accounting software or server alerts that depend on it stop sending, and you may learn about it from a missing message.

Reading the sign-in log through Microsoft Graph needs Entra ID P1. Without it the Entra admin center still shows the last [seven days](https://learn.microsoft.com/entra/identity/monitoring-health/reference-reports-data-retention). The [SMTP AUTH Clients report](https://learn.microsoft.com/exchange/monitoring/mail-flow-reports/mfr-smtp-auth-clients-report) in the Exchange admin center shows the senders, and it also separates Basic from Modern authentication.

## See also

- [`UserLoginFailed` is not a wrong password](userloginfailed-is-not-a-wrong-password.md)
- [Enable or disable SMTP AUTH (Microsoft Learn)](https://learn.microsoft.com/exchange/clients-and-mobile-in-exchange-online/authenticated-client-smtp-submission)
