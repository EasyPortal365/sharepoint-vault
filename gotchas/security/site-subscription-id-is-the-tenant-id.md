---
title: "`siteSubscriptionId` in the page context is just the public tenant ID"
short-title: siteSubscriptionId is the public tenant ID
summary: Looks like an internal SharePoint GUID, equals aadTenantId; the app catalog site ID is the tenant-wide value outsiders cannot get
tags: [security, spfx, page-context, tenant, secrets, licensing]
applies-to: SharePoint Online, SPFx
last-reviewed: 2026-12-04
---

# `siteSubscriptionId` in the page context is just the public tenant ID

> **Bottom line.** If you need a tenant-wide value that every user of your app can read but an outsider cannot derive, `siteSubscriptionId` is not it: in SharePoint Online it equals `aadTenantId`, which anyone gets from the tenant's domain. The ID of the tenant app catalog site is a usable candidate — readable by ordinary users, 401 anonymously.
>
> **Ve zkratce.** Hledáte-li hodnotu pro celý tenant, kterou přečte každý uživatel appky, ale cizí ji nezjistí, `siteSubscriptionId` to není: v SharePoint Online se rovná `aadTenantId`, které zjistí kdokoli z domény. Použitelný kandidát je ID webu katalogu aplikací – běžný uživatel ho přečte, anonymně vrací 401.

## Symptom

You want to name or encrypt something per tenant (a license file on a public CDN, a cache key, an obfuscated resource) so that knowing a company's domain is not enough to find it. The tenant ID is public — the OpenID configuration document and the `realm` in any SharePoint `WWW-Authenticate: Bearer` header give it away — so you look for another identifier in the SPFx page context. `legacyPageContext.siteSubscriptionId` looks perfect: a GUID, the same on every site, with a name that suggests an internal SharePoint object.

## Cause

Measured on a live tenant with an ordinary (non-admin) account: `siteSubscriptionId` has the same value as `aadTenantId`. The other GUIDs in the page context are per-site (`siteId`, `webId`) or point to the organization news site (`organizationNewsSiteReference.SiteId`), which not every tenant has.

## Fix

Compare every candidate with the tenant ID before trusting its name, and check four properties: unique per tenant, stable, **not obtainable from outside**, and **readable by every user without anyone writing anything first**.

The tenant app catalog site ID passed on the tenant measured:

```js
const h = { headers: { accept: 'application/json;odata=nometadata' } };
// call it on the current web, not the root: ordinary users often cannot read the root site
const { CorporateCatalogUrl } = await fetch(webUrl + '/_api/SP_TenantSettings_Current', h).then(r => r.json());
const { value: catalogSiteId } = await fetch(CorporateCatalogUrl + '/_api/site/id', h).then(r => r.json());
// ordinary user: 200 · anonymous: 401
```

Caveats:
- Reading it needs read access to the app catalog site. On the measured tenant "Everyone except external users" had Read there; where an admin removed it, and for guests, expect 403 (not measured) — keep a fallback and do not lock users out.
- Recreating the app catalog creates a new site collection, so expect a new ID.
- The root site ID is not a substitute: the root site often has no "Everyone" grant, so ordinary users get 403.
- A tenant property (storage entity) would also work, but only a SharePoint admin can write it (PowerShell) — not an option when you cannot ask every customer to run a command.

Anything your client code computes from public data plus its own bundle, an attacker computes too. A value like this only raises the bar against outsiders; people inside the tenant can still read it.
