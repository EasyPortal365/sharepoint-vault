---
title: "`servicePrincipalSignInActivities` can return 200 with data that stopped updating a year ago"
short-title: "Frozen app sign-in activity report"
summary: "Without Entra ID P1, servicePrincipalSignInActivities returned 200 and 94 rows, the newest almost a year old, so every app looked unused"
tags: [graph, entra-id, sign-ins, service-principals, app-governance]
applies-to: Microsoft Graph beta (reports/servicePrincipalSignInActivities), Microsoft Entra ID
last-reviewed: 2026-12-31
---

# Frozen app sign-in activity report

> **Bottom line.** Before you call an app unused, check the newest date in the whole report. If no app has signed in for a week, not even Microsoft Graph, the report is stale and tells you nothing about your app.
>
> **Ve zkratce.** Než aplikaci označíte za nepoužívanou, podívejte se na nejnovější datum v celém přehledu. Když se týden nepřihlásila žádná aplikace, ani samotný Microsoft Graph, přehled je zastaralý a o té vaší nic neříká.

## What happened

We looked for apps with sensitive permissions that nobody uses. The request worked and four apps came back as inactive for more than 90 days. Three of them had been registered after the last update of the report, so they could not have been in it at all.

The tenant has no Entra ID P1 licence. Read only, December 31, 2026:

| Question | Result |
|---|---|
| `GET /beta/reports/servicePrincipalSignInActivities` | 200, 94 rows, no error or warning |
| Newest `lastSignInDateTime` in the whole report | January 13, 2026 |
| The same for Microsoft Graph itself | January 13, 2026, although we were calling it at that moment |
| `GET /auditLogs/signIns` in the same tenant | 403, no premium licence |

Microsoft lists [Entra ID P1 or P2](https://learn.microsoft.com/entra/identity/monitoring-health/concept-usage-insights-report) as a prerequisite for this data. The sign-in log refuses the request without it. This report did not. We do not know why it stopped on that day.

## Check

```js
const newest = rows
  .map(r => r.lastSignInActivity?.lastSignInDateTime || '')
  .sort()
  .pop();
const stale = !newest || Date.now() - Date.parse(newest) > 7 * 86400000;
// stale: report "not measured", never "unused"
```

## Mistakes to avoid

- **Treating a missing row as "never signed in".** In a stale report, every app registered after the last update is missing.
- **Disabling an app because of this report alone.** Ask the owner, then disable sign-in and wait before you delete it.
- **Forgetting `accountEnabled`.** A disabled service principal keeps its permissions, so it still shows up in permission reviews. Read the flag with them.

## See also

- [Service principal sign-ins: one noisy app hides the rest](service-principal-signins-no-paging-one-app-hides-the-rest.md)
- [servicePrincipalSignInActivity resource type (Microsoft Learn)](https://learn.microsoft.com/graph/api/resources/serviceprincipalsigninactivity?view=graph-rest-beta)
