---
title: "Setting the workspace to 30 days leaves your Application Insights logs at 90 — the App* tables carry their own retention"
short-title: "Application Insights tables ignore workspace retention"
summary: AppTraces, AppRequests and the other App* tables keep their own 90-day retention, so lowering retentionInDays on the workspace changes nothing for them; set it per table, add immediatePurgeDataOn30Days, and do it a month early because shortened tables are purged only after another 30 days
tags: [azure-functions, application-insights, log-analytics, retention, gdpr, bicep]
applies-to: Workspace-based Application Insights behind a Function App, when a contract or privacy policy promises a retention period
last-reviewed: 2027-01-02
---

# Application Insights tables ignore the workspace retention setting

> **Bottom line.** You promise "operational logs are deleted after 30 days", set `retentionInDays: 30` on the Log Analytics workspace, and the workspace reports 30. The logs your Function App writes still live for **90 days**: `AppTraces`, `AppRequests`, `AppDependencies` and the rest of the `App*` tables come with their own 90-day retention, and a table with its own value does not follow the workspace. Set the retention **per table**, turn on `immediatePurgeDataOn30Days`, and check the tables, not the workspace.
>
> **Ve zkratce.** Slíbíš „provozní protokoly mažeme po 30 dnech“, nastavíš pracovnímu prostoru Log Analytics `retentionInDays: 30` a prostor hlásí 30. Záznamy, které píše tvoje Function App, ale žijí dál **90 dnů**: `AppTraces`, `AppRequests`, `AppDependencies` a ostatní tabulky `App*` mají vlastní uchování 90 dnů a tabulka s vlastní hodnotou se prostorem neřídí. Nastav uchování **na každé tabulce**, zapni `immediatePurgeDataOn30Days` a kontroluj tabulky, ne prostor.

## Check what you really have

```bash
az monitor log-analytics workspace table list \
  -g <resource-group> --workspace-name <workspace> \
  --query "[?starts_with(name,'App')].[name,retentionInDays,totalRetentionInDays]" -o tsv
```

On a workspace nobody had touched at table level, every `App*` table came back as `90 90`. Microsoft documents it as the default for all tables related to Application Insights.

## Fix it in Bicep

```bicep
resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: workspaceName
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
    // Without this the workspace may keep the data for 31 days.
    features: { immediatePurgeDataOn30Days: true }
  }
}

@batchSize(1)
resource shortLogs 'Microsoft.OperationalInsights/workspaces/tables@2022-10-01' = [for t in [
  'AppTraces', 'AppRequests', 'AppDependencies', 'AppExceptions'
  'AppMetrics', 'AppPerformanceCounters', 'AppEvents', 'AppSystemEvents'
  'AppAvailabilityResults', 'AppBrowserTimings', 'AppPageViews', 'AppGenAIContent'
]: {
  parent: logs
  name: t
  properties: { retentionInDays: 30, totalRetentionInDays: 30 }
}]
```

- Set **both** values. If you lower only `retentionInDays`, the difference quietly becomes long-term retention and the data is still there.
- `@batchSize(1)` updates the tables one after another instead of all at once.

## Do it before the promise starts

When you shorten a table's total retention, Azure Monitor waits **30 days** before it removes the data, so that you can revert a mistake. Change the setting on the day the contract is signed and the old logs outlive the promise by a month.

## Related

- [Manage data retention in a Log Analytics workspace](https://learn.microsoft.com/azure/azure-monitor/logs/data-retention-configure) — the list of 90-day tables, the 31-day note, the purge flag and the 30-day wait
