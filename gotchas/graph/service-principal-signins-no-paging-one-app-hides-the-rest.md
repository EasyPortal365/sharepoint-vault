---
title: "App sign-ins from `/auditLogs/signIns`: the next page fails and one noisy app hides the rest"
short-title: "App sign-ins: paging fails, one noisy app hides the rest"
summary: "@odata.nextLink returns 400 for servicePrincipal sign-ins; exclude the apps you already found with `appId ne` instead of paging"
tags: [graph, entra-id, sign-ins, service-principal, security]
applies-to: Microsoft Graph beta (auditLogs/signIns, signInEventTypes servicePrincipal), Microsoft Entra ID P1
last-reviewed: 2026-12-30
---

# App sign-ins: paging fails and one noisy app hides the rest

> **Bottom line.** To find apps that keep signing in with an invalid key, do not page. For `servicePrincipal` sign-ins the second page answered 400, and one misconfigured app can fill the whole first page. Ask again with `appId ne '<found app>'` until a page comes back short.
>
> **Ve zkratce.** Když hledáte aplikace, které se hlásí s neplatným klíčem, nestránkujte. U přihlášení typu `servicePrincipal` vrátila druhá stránka 400 a jedna špatně nastavená aplikace zaplní celou první. Ptejte se znovu s `appId ne '<nalezená aplikace>'`, dokud nepřijde neúplná stránka.

## Symptom

- The first request works. Following its `@odata.nextLink` returns `400` with "Unsupported Query".
- Or you never follow it, see one app in 1,000 rows and conclude there is only one.

## What we measured

One tenant, 7 days, December 2026, read only:

| Request | Result |
|---|---|
| three key error codes joined with `or`, `$top=1000` | 1,000 rows, 1 app, covering only 14 hours |
| the same plus `appId ne '<that app>'` | 365 rows, 3 more apps, no further page |

An integration that retries every few minutes produces thousands of rows a week, so the page limit is reached by a single app.

## Fix

Repeat the query and exclude every app you already know:

```http
GET https://graph.microsoft.com/beta/auditLogs/signIns
  ?$filter=createdDateTime ge 2026-12-23T00:00:00Z
    and (status/errorCode eq 7000215 or status/errorCode eq 7000222 or status/errorCode eq 700027)
    and appId ne '<app already found>'
    and signInEventTypes/any(t: t eq 'servicePrincipal')
  &$select=appId,appDisplayName,createdDateTime,ipAddress,location,status
  &$top=1000
```

- Stop when a page returns fewer rows than `$top`.
- Counts for an app that filled a page are a lower bound. Show them as "at least".
- Set a limit on the number of rounds and say when you hit it.
- If you need every row, move the time window (`createdDateTime le <oldest row>`) instead of using the next link.

| Code | Meaning |
|---|---|
| 7000215 | invalid client secret |
| 7000222 | expired client secret |
| 700027 | invalid certificate signature |

A failing key does not say who is trying. Check whether the same app also signs in successfully and compare the addresses: it may be a forgotten integration, or somebody trying a leaked key.

## See also

- [`UserLoginFailed` is not a wrong password](userloginfailed-is-not-a-wrong-password.md)
- [List signIns (Microsoft Learn, beta)](https://learn.microsoft.com/graph/api/signin-list?view=graph-rest-beta)
