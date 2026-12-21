---
title: Guessing the web URL from a library view address turns the library into a subsite
short-title: Web URL from a library view URL
summary: "`/sites/x/Contracts/Forms/AllItems.aspx` — a regex that strips known page folders keeps `Contracts` as a subsite, so `_api` calls hit `/sites/x/Contracts/_api` and return 404; take the segment before `Forms` as the library, or use `pageContext.web`"
tags: [spfx, rest-api, url, list-view-command-set]
applies-to: SharePoint Online, SharePoint Framework
last-reviewed: 2026-12-21
---

# The segment before `/Forms/` is a library, not a web

> **Bottom line.** Code that derives the current web from `window.location.pathname` usually strips a known folder such as `SitePages`, `Lists` or `Shared Documents`. A library view of any library with its own name (`/sites/x/Contracts/Forms/AllItems.aspx`) slips through: the library segment is kept as if it were a subsite, and every `_api` call against that "web" returns 404. Treat the segment in front of `Forms` as the library, and prefer `pageContext.web.absoluteUrl` wherever an SPFx context exists.
>
> **Ve zkratce.** Kód, který odhaduje web z adresy stránky, u pohledu knihovny s vlastním názvem (`/sites/x/Smlouvy/Forms/AllItems.aspx`) vezme knihovnu jako podweb a REST na ní vrátí 404. Segment před `Forms` je knihovna; kde je kontext SPFx, ber web z `pageContext.web`.

## Symptom

A helper works on site pages (`/sites/x/SitePages/Home.aspx`), on lists (`/sites/x/Lists/Tasks/AllItems.aspx`) and in the default library (`/sites/x/Shared Documents/Forms/AllItems.aspx`). In any other library it quietly fails: `/_api/...` returns **404**, and if the caller treats 401/403/404 as "not allowed", it silently takes a fallback path. Nothing looks broken in the UI — the fallback hides it. A ListView Command Set hits this on almost every library, because that is the only place it runs.

## Cause

A typical pattern is a lazy regex that captures the web path up to the first known folder:

```js
/^(\/(?:sites|teams)\/[^/]+(?:\/[^/]+)*?)\/(?:SitePages|Lists|Forms|Shared Documents)(?:\/|$)/i
```

For `/sites/x/Contracts/Forms/AllItems.aspx` the first known folder is `Forms`, so the captured web is `/sites/x/Contracts`. The library name is indistinguishable from a subsite name by shape alone.

## Fix

Match the library view first and drop the library segment:

```js
function webPathFromPathname(p) {
  const lib = /^(\/(?:sites|teams)\/[^/]+(?:\/[^/]+)*?)\/[^/]+\/Forms(?:\/|$)/i.exec(p);
  if (lib) return lib[1];                       // /sites/x[/sub]  — the segment before Forms is the library
  const m = /^(\/(?:sites|teams)\/[^/]+(?:\/[^/]+)*?)\/(?:SitePages|_layouts|Lists|Pages)(?:\/|$)/i.exec(p);
  if (m) return m[1];
  const s = /^(\/(?:sites|teams)\/[^/]+)/i.exec(p);
  return s ? s[1] : '';
}
```

Better still, do not guess: in SPFx use `this.context.pageContext.web.absoluteUrl` (or `serverRelativeUrl`). Keep URL guessing only for code that runs without a context.

## How to verify

Test the helper with a custom-named library at the site root, in a subsite and at the tenant root (`/Contracts/Forms/AllItems.aspx` → `''`). Then open a custom-named library in the browser and check in the network panel **which web** your `_api` calls go to — not just whether the feature "works", because a fallback can make a wrong URL look fine.
