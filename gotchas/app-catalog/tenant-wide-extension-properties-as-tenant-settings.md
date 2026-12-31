---
title: Tenant-wide extension properties as a tenant settings store — what survives, and the app catalog site has no Owners group
short-title: Tenant-wide extension properties as tenant settings
summary: "`TenantWideExtensionComponentProperties` on the app catalog is a usable tenant-wide settings store: everyone reads it, catalog admins write it, the extension gets it as `this.properties`, and re-uploading the `.sppkg` keeps it. But a list you create on the app catalog site has no Owners group to lean on (`AssociatedOwnerGroup` answers `200` with `odata.null`), and its site collection admins are role groups, so ask `currentuser.IsSiteAdmin`, not `SiteUsers`"
tags: [app-catalog, tenant-wide-extensions, permissions, spfx, rest]
applies-to: SharePoint Online
last-reviewed: 2026-12-31
---

# Tenant-wide extension properties as a tenant settings store

> **Bottom line.** For a tenant-wide SPFx extension, the item in the app catalog's `TenantWideExtensions` list is a workable place for tenant-wide settings: the property field is readable by every internal user, writable by whoever manages the app catalog, delivered to the extension as `this.properties`, and **not overwritten when you upload a new version of the `.sppkg`**. If you also put a list on the app catalog site, remember that site has **no Owners group** — `AssociatedOwnerGroup` returns `200 {"odata.null":true}`, not an Id.
>
> **Ve zkratce.** U tenant-wide rozšíření SPFx je položka v seznamu `TenantWideExtensions` na katalogu aplikací použitelné úložiště nastavení pro celý tenant: pole vlastností čte každý interní uživatel, zapisuje ten, kdo spravuje katalog, rozšíření ho dostane jako `this.properties` a **nahrání nové verze `.sppkg` ho nepřepíše**. Když na web katalogu dáte i vlastní seznam, počítejte s tím, že web **nemá skupinu Vlastníků** – `AssociatedOwnerGroup` vrátí `200 {"odata.null":true}`, ne Id.

## Why you would want this

A tenant-wide setting that an app can write by itself is hard to find:

- A tenant property (`SetStorageEntity`) needs Tenant Admin, and it often answers 403 even in an admin's browser.
- The root site is frequently unreadable for ordinary users, and it is often NoScript.
- A list on some "home" site only works when such a site exists.

The tenant-wide extension item already exists for every tenant that deployed the extension, and the app catalog admin is exactly the person who should own tenant-wide settings.

## What was measured (SharePoint Online, December 2026)

| Question | Result |
|---|---|
| Who can read the property field? | Every internal user, via REST — the app catalog grants *Everyone except external users* Read and the list inherits. Guests can't. Where an admin removed that grant, expect the read to fail with 403 (not measured). |
| Who can write it? | Whoever can edit items in `TenantWideExtensions` (the catalog admin). `MERGE` with `IF-MATCH: *` and `odata=nometadata` → 204. |
| Does the extension see it? | Yes, as `this.properties` on the next page load. A library component loaded at runtime does **not** get it — read it over REST there. |
| Does re-uploading the `.sppkg` reset it? | **No.** Same package version re-uploaded and redeployed: both items (list template 100 and 101) kept their property values unchanged. |
| Size | The field is a plain-text `Note`; 250 000 characters were stored and read back. Keep your own ceiling well below that. |

Reading it as an ordinary user:

```http
GET /_api/SP_TenantSettings_Current                       → CorporateCatalogUrl
GET {catalog}/_api/web/GetList(@l)/items
      ?@l='{catalogServerRelative}/Lists/TenantWideExtensions'
      &$filter=TenantWideExtensionComponentId eq '{your-component-id}'
      &$select=Id,TenantWideExtensionComponentProperties
```

Writing (catalog admin):

```http
POST {catalog}/_api/web/GetList(@l)/items({id})?@l='…/Lists/TenantWideExtensions'
X-HTTP-Method: MERGE
IF-MATCH: *
Content-Type: application/json;odata=nometadata

{ "TenantWideExtensionComponentProperties": "{\"myApp\":{…},\"otherKey\":…}" }
```

Rules that kept this safe:

1. The properties are **one JSON object shared by all instances** of the component. Put your data under your own key and **keep foreign keys** when you write.
2. There can be more than one item for the same component (one per list template). Write all of them, and when reading pick the newest by a timestamp you store.
3. If the field contains something you can't parse, **stop and don't write** — otherwise you overwrite somebody else's configuration with defaults.

## The app catalog site has no Owners group

If your feature also needs a list (for example per-user rows protected with item-level security) and you place it on the app catalog site so that it exists in every tenant, the usual recipe "break inheritance, grant Everyone Contribute, grant the site's Owners group Full Control" fails in the middle:

```http
GET {catalog}/_api/web/AssociatedOwnerGroup?$select=Id   → 200  {"odata.null": true}
GET {catalog}/_api/web/SiteGroups                        → 200  { "value": [] }
```

That is the OData v3 shape (plain `fetch`). `SPHttpClient` in SPFx sends `odata-version: 4.0` and gets `{"@odata.context":"…#Edm.Null","@odata.null":true}` — with an `@`. A check for `odata.null` alone passes your unit test and misses in production.

Code that treats "no Id in a 200" as "couldn't read" stops after creating the list — the list then still inherits, and on the app catalog that means *Everyone* has **Read** only, so nobody can write their rows.

Treat it as three states, decided by the body, not the status code:

| Response | Meaning |
|---|---|
| 200 with `Id` | The group exists — grant it. |
| 200 with an explicit `odata.null` (`@odata.null` under OData v4) | The site has **no** Owners group — nobody to grant. |
| Anything else | Unknown — don't change permissions. |

With no Owners group, grant *Everyone except external users* **Contribute** only (not Edit — Edit includes Manage Lists, which lets anyone switch the list's item-level security off). Admins still see everything as **site collection administrators**, so treat those as allowed when you measure the result.

On the app catalog the site collection admins are usually **role groups** — *Global Administrator* and *SharePoint Administrator* (`PrincipalType` 4). `/_api/web/SiteUsers?$filter=IsSiteAdmin eq true` returns those groups, not the person who holds the role, while that person's `/_api/web/currentuser?$select=IsSiteAdmin` is `true`. So when you break inheritance (SharePoint adds the caller with Full Control), decide whether to remove the caller by `currentuser.IsSiteAdmin`, not by looking for the caller's Id in the admin list — otherwise the caller stays on the list and your own check flags it. If the caller isn't a site collection admin, leave it there; removing it would lock it out.

## Related

- [`GetStorageEntity` returns 200 for a missing key](../rest-api/getstorageentity-returns-200-for-missing-key.md) — why the tenant property is a poor alternative.
