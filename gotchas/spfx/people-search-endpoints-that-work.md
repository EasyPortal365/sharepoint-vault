---
title: Building a people picker in SPFx — the endpoints that actually work
short-title: People search endpoints that work
summary: SP Search People source + `ensureuser`; why the obvious endpoints fail
tags: [spfx, rest-api, search, people-picker]
applies-to: SharePoint Online (SPFx)
last-reviewed: 2026-12-21
---

# Building a people picker in SPFx — the endpoints that actually work

> **Bottom line.** For an org-wide people picker in SPFx, skip `clientPeoplePickerSearchUser` (empty via SPHttpClient) and `/web/siteusers` (only the site's user list) — query the SP Search People result source, then resolve the integer user ID with `ensureuser`.
>
> **Ve zkratce.** Pro celofiremní people picker v SPFx vynech `clientPeoplePickerSearchUser` (přes SPHttpClient vrací prázdno) i `/web/siteusers` (jen uživatelé webu) – dotazuj se na People result source v SP Search a číselné user ID dořeš přes `ensureuser`.

## Update 2026-08-22 — the endpoint is fine, `SPHttpClient` is not (and groups are a different story)

The advice above stands **for people**. For **groups** there is no alternative — `siteusers` only knows the site's users and Search People returns people — so the picker endpoint is the only way, and it does work when you call it with a plain same-origin `fetch` instead of `SPHttpClient`:

```js
const digest = await fetch(web + "/_api/contextinfo", { method: "POST", credentials: "same-origin",
  headers: { Accept: "application/json;odata=nometadata" } }).then(r => r.json()).then(j => j.FormDigestValue);

const res = await fetch(web + "/_api/SP.UI.ApplicationPages.ClientPeoplePickerWebServiceInterface.ClientPeoplePickerSearchUser", {
  method: "POST", credentials: "same-origin",
  headers: { Accept: "application/json;odata=nometadata",
             "Content-Type": "application/json;odata=verbose",   // the endpoint insists on verbose here
             "X-RequestDigest": digest },
  body: JSON.stringify({ queryParams: {
    __metadata: { type: "SP.UI.ApplicationPages.ClientPeoplePickerQueryParameters" },
    QueryString: term, MaximumEntitySuggestions: 12,
    PrincipalType: 15,      // users + security groups + SP groups
    PrincipalSource: 15,    // all sources, directory included
    AllowEmailAddresses: true, AllowMultipleEntities: true, AllUrlZones: false, SharePointGroupID: 0 } })
});
const entities = JSON.parse((await res.json()).value);
```

- The `objectId` of an Entra group comes from the claim in `Key` (`c:0o.c|federateddirectoryclaimprovider|<guid>` for M365 groups, `c:0t.c|tenant|<guid>` for security groups) — `EntityData.ObjectId` is often `null`.
- **Do not offer SharePoint groups for anything you later resolve through Graph**: they have no objectId, so a membership check (`checkMemberGroups`) can never confirm them.
- Meta-lesson: when a note says "endpoint X does not work", check whether the verdict belongs to the endpoint or to the **transport**. Ruling out the whole endpoint closed the only path to group search here.

## Symptom

You're building a custom people picker and the obvious endpoints let you down one by one:

- `POST /_api/SP.UI.ApplicationPages.ClientPeoplePickerWebServiceInterface.clientPeoplePickerSearchUser` returns **empty results** when called through SPFx's `SPHttpClient` — the same request works from other clients.
- `GET /_api/web/siteusers?$filter=…` returns only a **fraction of the organisation**.

## Cause

- `SPHttpClient.configurations.v1` normalizes headers in ways the picky `clientPeoplePickerSearchUser` endpoint doesn't tolerate — you get a well-formed, empty response instead of an error.
- `/web/siteusers` isn't a directory — it's the site's **User Information List**: only people who have visited the site or been granted permission on it. Useless for org-wide search.

## Fix

Query the **SP Search "People" result source** — it searches the whole tenant (profiles synced from Entra ID) and works fine from SPFx:

```ts
const q = new URLSearchParams({
  querytext:        `'${query}*'`,
  sourceid:         `'B09A7990-05EA-4AF9-81EF-EDFAB16C4E31'`,   // well-known People result source
  selectproperties: `'AccountName,PreferredName,WorkEmail'`,
  rowlimit:         '8'
});

const res = await spHttpClient.get(
  `${webUrl}/_api/search/query?${q.toString()}`,
  SPHttpClient.configurations.v1,
  { headers: { 'odata-version': '3.0', 'Accept': 'application/json;odata=nometadata' } }
);

const rows = (await res.json()).PrimaryQueryResult?.RelevantResults?.Table?.Rows ?? [];
const people = rows
  .map((row: { Cells: Array<{ Key: string; Value: string | null }> }) => {
    const cell = (k: string) => { const c = row.Cells.filter(x => x.Key === k)[0]; return c && c.Value ? c.Value : ''; };
    return { title: cell('PreferredName'), email: cell('WorkEmail'), loginName: cell('AccountName') };
  })
  .filter(p => p.title && p.loginName);
```

When the user picks a result and you need the classic **SharePoint integer user ID** (for a Person field), resolve it with `ensureuser` — idempotent and fast:

```ts
const eu = await spHttpClient.post(`${webUrl}/_api/web/ensureuser`,
  SPHttpClient.configurations.v1,
  {
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json;odata=nometadata' },
    body: JSON.stringify({ logonName: person.loginName })   // AccountName arrives in claims format — pass as-is
  });
const spUserId = (await eu.json()).Id;
```

## Notes

- The `sourceid` GUID above is the built-in People result source — the same on every tenant.
- Note the `odata-version: 3.0` header — the search endpoint [demands it](../rest-api/search-api-needs-odata-version-3.md).
- Results depend on the search index; brand-new users can take a while to appear.
- Searching **Entra groups** is a different road: Microsoft Graph `GET /v1.0/groups?$filter=startswith(displayName,'…')` via `AadHttpClient` (needs an approved `Group.Read.All` API permission request).
- Rendering the dropdown? Mind the [CSS transform trap](fixed-dropdowns-in-transformed-panels.md) — inside animated panels it will position itself off-screen.

## Word order matters, diacritics do not (2026-12-21)

Measured live on `ClientPeoplePickerSearchUser` with a user whose display name is "Firstname Lastnamé" (an accented surname):

| Query | Result |
|---|---|
| `Firstname Lastnamé`, `Firstname Lastname` | found |
| `Lastnamé`, `Lastname` | found |
| `Lastnamé Firstname`, `Lastname Firstname` | **empty** |

- The endpoint is **accent-insensitive**: typing without diacritics finds the accented name. Do not strip or fold accents yourself.
- It is **order-sensitive** for multi-word queries: in our measurements only the display-name order matched (the exact matching rule is not documented). Users who habitually write surname first (common in Czech) type "Lastname Firstname" and get *nothing*, with no hint why.
- **Fix in the client:** when a query with two or more words returns no result, run it once more with the words reversed and merge the two result lists (dedupe by `Key`). Only fall back when the first answer is empty, so the common case stays one request. Guard against a stale response if the user kept typing.
- Label the field neutrally ("Search by first name or surname") instead of "First and last name", which suggests an order the endpoint then punishes.

## Adding the picked group to a SharePoint group — and checking membership afterwards (2026-09-03)

The `Key` the picker returns for an Entra ID group is a claim — `c:0t.c|tenant|<objectId>` for a security group, `c:0o.c|federateddirectoryclaimprovider|<objectId>` for a Microsoft 365 group — and that claim is exactly what the group-membership endpoint accepts:

```http
POST {web}/_api/web/sitegroups/getbyname('App Users')/users
{ "LoginName": "c:0t.c|tenant|00000000-0000-0000-0000-000000000000" }
```

Two things to keep in mind, both verified on a live tenant:

- **`removebyid` (and other action endpoints) return an empty body.** `response.json()` throws `Unexpected end of JSON input` although the member *was* removed — decide by the status code and only parse a body you actually read ([more](../rest-api/action-endpoints-return-an-empty-body.md)).
- **Do not gate your app on `web/currentuser/groups` alone.** If your app decides "is this user allowed?" from the SharePoint group, resolve membership *through* the nested Entra ID group as well: take the object IDs from the member claims and call Graph `POST /me/checkMemberGroups` (delegated `GroupMember.Read.All`). A member of a nested group reached the gated app only through that check in our test; and because the Graph call is fail-safe (an outage looks like "not a member"), never cache an empty answer.
- Offer only Entra ID groups, not SharePoint groups: SharePoint cannot nest its own groups and Graph cannot verify membership in them.
