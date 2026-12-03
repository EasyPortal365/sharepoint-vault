---
title: "Downloading Purview audit query results with a client-side record cap truncates every day on a large tenant"
short-title: "Audit query results: stream pages, don't cap"
summary: A memory cap of 20,000 records per day looked like an edge case and truncated every day of a large tenant (165–350k records a day). Page through `/records`, write parts as you go, write the day header last and read period summaries instead of raw days
tags: [graph, purview, audit-log, paging, memory, spfx, archive]
applies-to: Microsoft Graph (security/auditLog/queries/{id}/records, v1.0 + beta), Microsoft Purview Audit (Standard, 180-day retention), browser-side code
last-reviewed: 2026-12-03
---

# Audit query results: stream the pages, don't cap them

> **Bottom line.** Microsoft allows at least **1,000,000 records per audit query**, **50 queued or running queries per tenant** and **200 query submissions per rolling 24 hours**. When a query goes over the record limit, the `auditLogQuery` resource says so in `isRecordCountLimitExceeded`. A cap you add yourself to protect browser memory is **not** that limit. On a large tenant your cap is hit every single day. Page through the results with `$top=1000` and write them out as you go, so the client never holds a whole day in memory.
>
> **Ve zkratce.** Microsoft dovolí aspoň 1 000 000 záznamů na dotaz, 50 souběžných dotazů na tenant a 200 dotazů za 24 hodin; překročení limitu dotazu hlásí `isRecordCountLimitExceeded`. Vlastní strop kvůli paměti prohlížeče limitem NENÍ – u velkého tenantu ořízne každý den. Výsledek stahuj po stránkách (`$top=1000`) a průběžně zapisuj po částech, aby klient nikdy nedržel celý den v paměti.

## Symptom

An archive that copied the audit log into SharePoint, one compressed file per day, before Purview's 180-day retention dropped it, kept a cap of 20,000 records per query. The design treated hitting the cap as rare: a multi-day window was split in half, and a single day over the cap was saved as "incomplete". On a tenant with 165,000–350,000 matching records per day, **every** archived day ended up incomplete. Days were also lost: the archive only ran while an administrator had the app open, and nothing warned that Microsoft was about to discard days the archive did not have yet.

## Why

The cap was there because the whole result sat in one array, at about 1.5 kB per record (`auditData` included). It was sized from the developer's own tenant, not from the largest customer. Purview also does **not** promise any order of records (in our runs the days were mixed on every page of a multi-day query). A capped result therefore cannot tell you which days are complete.

## Pattern that works

1. **Page and flush.** Read `/security/auditLog/queries/{id}/records?$top=1000` page by page and follow `@odata.nextLink`. Buffer records per local day and write a **part file** when the buffer grows (for example 20,000 records per part, ~4 MB gzipped). Retry a page on 429 or 503 with backoff: a day can take hundreds of pages, and one transient error must not lose it.
2. **Write the header last.** A day in several files needs a **header file that is written last**, with the number of parts in its name (`2026-11-01.sxe.<tag>-n3.json.gz`). The parts carry a tag taken from the query id (`…<tag>-p1…p3`). A day counts only when the header exists **and** all its parts do. An interrupted run leaves only headerless parts, which the next run overwrites or cleans up, and two runs never mix. The calendar can still be built from file names alone.
3. **Summaries for period reads.** A 180-day report cannot load millions of records into a browser. Put a **daily digest** into the header: complete counts per operation × user, plus at most N full events per operation. Count reports read the counts; list reports read the events, and they say so when the digest dropped any events.
4. **Size the window from the data.** Pick the next query's length from the previous query's records per day (target ~100k records per query). Run several queries in parallel, since each one takes minutes to an hour at Microsoft.
5. **Warn ahead of loss.** A source that discards data needs a warning such as "N days will be gone within a week and are not archived yet". A calendar of days that are already lost comes too late.
6. **Keep reading the old format.** Days saved by the capped version stay readable. Download a capped day again while Microsoft still keeps it.
7. **Read the retention from the licences, don't hard-code 180.** Audit (Standard) keeps records for 180 days. With Audit (Premium) (service plan `M365_ADVANCED_AUDITING`, part of Microsoft 365 E5 and Office 365 E5), Microsoft keeps Entra ID, Exchange, OneDrive and SharePoint records for one year, but only for users who hold that licence. Records of guests and other users are gone after 180 days. Check `/subscribedSkus` for the plan. Do not save a day older than 180 days as complete when it comes back empty.

## Check before you trust a cap

Measure the largest real tenant first. In the Purview portal, a search for one day with your operation filter shows the result count. Compare that number with your cap. If the cap is lower, it is not an edge case.

## Sources

- [Microsoft Graph service-specific throttling limits – Security audit log query service limits](https://learn.microsoft.com/graph/throttling-limits#security-audit-log-query-service-limits)
- [Learn about auditing solutions in Microsoft Purview](https://learn.microsoft.com/purview/audit-solutions-overview) (Audit Standard keeps records for 180 days; Audit Premium keeps Entra, Exchange, OneDrive and SharePoint records for one year by default)
- [auditLogQuery resource type](https://learn.microsoft.com/graph/api/resources/security-auditlogquery?view=graph-rest-1.0) (`isRecordCountLimitExceeded`, `recordCountLimit`)

## Related

- [Purview Audit Query API is async](purview-audit-query-api-is-async.md)
- [Audit query filters silently by scope](audit-query-silently-filters-by-scope.md)
- [Purview audit `objectIdFilters` can return nothing — silently](purview-objectidfilters-returns-nothing-silently.md)
