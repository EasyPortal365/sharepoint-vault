---
title: Classic publishing sites can't be created from March 1, 2027 — and a template list doesn't show every site that uses publishing
short-title: Classic publishing ends on March 1, 2027
summary: "Two dates: from March 1, 2027 no new classic publishing site, subsite or publishing feature activation; from October 1, 2028 classic user-created pages are read-only. Check the publishing features too, not only the ten templates — and `SITEPAGEPUBLISHING` is the modern communication site, not a hit"
tags: [governance, modernization, classic, rest-api, search]
applies-to: SharePoint Online
last-reviewed: 2026-12-23
---

# Classic publishing sites can't be created from March 1, 2027

> **Bottom line.** There are two dates, not one. From **March 1, 2027** you can't create a classic publishing site or subsite, or activate the publishing feature. From **October 1, 2028** the classic pages people created become read-only. Nothing is deleted. When you look for affected sites, check the publishing *features* as well as the *templates*: publishing can be switched on in an ordinary team site, and a template list doesn't show that.
>
> **Ve zkratce.** Termíny jsou dva. Od **1. března 2027** nejde založit klasický publikační web ani podweb a nejde zapnout funkce publikování. Od **1. října 2028** jsou klasické stránky vytvořené uživateli jen pro čtení. Nic se nemaže. Při hledání dotčených webů kontrolujte kromě šablon i zapnuté *funkce* publikování: publikování jde zapnout i na obyčejném týmovém webu a ze seznamu šablon to nepoznáte.

## Symptom

A provisioning script, a site template or a migration plan still counts on a classic publishing site. Or somebody asks "are we affected?" and the only answer at hand is a list of sites by template.

What stops working, according to [Microsoft's announcement](https://learn.microsoft.com/en-us/sharepoint/classic-user-created-page-deprecation) (read on December 23, 2026):

| From | What changes |
|---|---|
| March 1, 2027 | No new classic publishing site, as a site collection or as a subsite |
| March 1, 2027 | The publishing feature can't be activated, on the site collection or on a subsite |
| March 1, 2027 | `AllowClassicPublishingSiteCreation` is enforced as `False` and can't be changed |
| March 1, 2027 | A migration from SharePoint Server can't create a classic publishing site as its target |
| October 1, 2028 | Classic pages created by users are read-only: wiki, web part, blog and publishing pages, and custom ASPX pages |
| October 1, 2028 | Adding or updating custom scripts is off; `DenyAddAndCustomizePages` is enforced as `True` |

In a tenant created on or after March 1, 2027, the page and script restrictions apply from that first date.

These templates can no longer be created: `BLANKINTERNETCONTAINER#0`, `CMSPUBLISHING#0`, `BLANKINTERNET#0`, `ENTERWIKI#0`, `SRCHCEN#0`, `SPSSITES#0`, `SPSNHOME#0`, `PRODUCTCATALOG#0`, `SPSREPORTCENTER#0`, `SPSTOPIC#0`. Enterprise Wiki and Enterprise Search Center are easy to miss, because nobody calls them publishing sites.

## Cause

Publishing is a pair of features, not a kind of site. The publishing templates come with them, but an administrator [could also have activated them](https://learn.microsoft.com/en-us/sharepoint/administration/overview-of-publishing-to-internet-intranet-and-extranet-sites) on a site built from another template. Such a site keeps its original template name, so a report by template passes over it.

The names mislead in the other direction too. `SITEPAGEPUBLISHING` is the template of the **modern communication site**. It isn't on Microsoft's list.

## Fix

**1. Find the sites that use classic publishing.** Run this in the browser console (F12) on any page of the tenant. It only reads. It sees the sites that the signed-in account can read, so run it under an account with wide access.

```js
const get = async (u) => {
  const r = await fetch(u, { headers: { Accept: 'application/json;odata=nometadata', 'odata-version': '3.0' } });
  return r.ok ? r.json() : null;
};
const templates = ['BLANKINTERNETCONTAINER', 'CMSPUBLISHING', 'BLANKINTERNET', 'ENTERWIKI', 'SRCHCEN',
  'SPSSITES', 'SPSNHOME', 'PRODUCTCATALOG', 'SPSREPORTCENTER', 'SPSTOPIC'];
const PUBLISHING_SITE = 'f6924d36-2fa8-4f0b-b16d-06b7250180fa'; // site collection feature
const PUBLISHING_WEB = '94c94ca6-b32f-4da9-a9e3-1f3d343d7ecb';  // site (web) feature

const webs = [];
for (let start = 0, total = 1; start < total; start += 500) {
  const j = await get("/_api/search/query?querytext='contentclass:STS_Site OR contentclass:STS_Web'"
    + "&selectproperties='Path,WebTemplate'&trimduplicates=false&rowlimit=500&startrow=" + start);
  if (!j) throw new Error('Search failed, the list of sites is not complete');
  const res = j.PrimaryQueryResult.RelevantResults;
  total = res.TotalRows;
  res.Table.Rows.forEach(r => webs.push(Object.fromEntries(r.Cells.map(c => [c.Key, c.Value]))));
}

const hits = [], unread = [];
for (const w of webs) {
  const u = new URL(w.Path);
  if (u.host !== location.host) { continue; } // OneDrive lives on another host
  const base = u.pathname.replace(/\/$/, '');
  const site = await get(base + '/_api/site/features?$select=DefinitionId');
  const web = await get(base + '/_api/web/features?$select=DefinitionId');
  if (!site || !web) { unread.push(w.Path); continue; }
  const row = {
    path: w.Path,
    template: w.WebTemplate,
    byTemplate: templates.includes(w.WebTemplate),
    siteFeature: site.value.some(f => f.DefinitionId === PUBLISHING_SITE),
    webFeature: web.value.some(f => f.DefinitionId === PUBLISHING_WEB)
  };
  if (row.byTemplate || row.siteFeature || row.webFeature) { hits.push(row); }
}
console.table(hits);
console.log('checked', webs.length, 'not readable', unread);
```

An empty table is an answer only when `not readable` is empty too.

**2. Find the classic pages.** The script above doesn't look at pages. For those, run the [Microsoft 365 Assessment Tool](https://aka.ms/microsoft365assessmenttool) in its classic pages mode ([how to run it](https://learn.microsoft.com/en-us/sharepoint/dev/transform/assessment-tool-classic-pages-run)). To see who still uses them, the Purview audit log has the events `ClassicPageCreated`, `ClassicPageEdited` and `ClassicPageViewed`.

**3. Sort by date.** Projects that would create a publishing site have to change their plan before March 1, 2027. Pages that people still edit have to be [modernized](https://learn.microsoft.com/en-us/sharepoint/dev/transform/modernize-userinterface-site-pages) before October 1, 2028. Pages that people only read can stay as they are.

## Notes

- **How far this was tested:** on December 23, 2026 the script ran on a tenant without classic publishing sites. It read the features of all 32 sites on the main host and returned no hits. A positive hit is therefore not field-tested. The two feature IDs come from [Microsoft's list of site features](https://learn.microsoft.com/en-us/sharepointmigration/spmt-supported-site-features).
- The March change is rolled out gradually. Message center post [MC1464926](https://mc.merill.net/message/MC1464926) gives early March to early April 2027 for worldwide tenants, and later dates for GCC and DoD. Plan for March 1.
- List and library views and list form pages are out of scope for the read-only change. Custom scripts embedded in them are not.
- Dates in announcements can change. Check the announcement, not this page, before you put a date in a project plan.

## Related

- [Enumerate every site from the browser console](../search/enumerate-every-site-from-the-browser-console.md) — the sweep pattern and its traps
