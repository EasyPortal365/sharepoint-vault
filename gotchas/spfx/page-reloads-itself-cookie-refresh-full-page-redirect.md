---
title: The SharePoint page reloads itself mid-session – a 401 triggers a full-page cookie refresh
short-title: Page reloads itself on a 401 (cookie refresh)
summary: "A 401 on an SPHttpClient request makes SharePoint refresh its auth cookie by redirecting the whole page through /_forms/default.aspx, which throws away unsaved state. A common trigger is SPHttpClient called against another SharePoint host (OneDrive -my) with a URL taken from search results. Record who started the navigation, save work on pagehide, and use plain fetch for other hosts."
tags: [spfx, authentication, sphttpclient, diagnostics, onedrive, search]
applies-to: SharePoint Online, SharePoint Framework (browser; Teams uses a different refresher)
last-reviewed: 2026-12-08
---

# The page reloads itself: SharePoint refreshes the cookie with a full-page redirect

> **Bottom line.** When a request sent through `SPHttpClient` gets an HTTP **401** (with no step-up claims), SharePoint renews its sign-in cookie by navigating the **whole page** to `/_forms/default.aspx?ReturnUrl=…`, then through Entra sign-in and back. Anything the user had not saved is gone. It does not depend on your code version. It happens when the cookie expires, at most once every two minutes. Find out who started the navigation before you guess. Then protect in-flight work on `pagehide`.
>
> **Ve zkratce.** Když požadavek přes `SPHttpClient` dostane 401, SharePoint obnoví přihlašovací cookie přesměrováním celé stránky přes `/_forms/default.aspx` a zpět. Rozepsaná práce zmizí. Nezáleží na verzi appky, rozhoduje stav cookie (nejvýš jednou za 2 minuty). Nejdřív zaznamenej, kdo navigaci spustil, a rozepsanou práci ukládej na `pagehide`.

## Symptom

A long-running SPFx page suddenly reloads in the middle of an action, for example while waiting for a reply. The request was sent and saved on the server, but the reply never reaches the screen. It looks random. The same action works again right after the reload, and long scripted runs in the browser stop at different points.

Plausible hypotheses usually turn out wrong: memory pressure, a browser discarding the tab, a `history.pushState` loop, or your own `location.reload()`.

## Cause

`SPHttpClient` treats a 401 as an expired SharePoint auth cookie. Its cookie refresher (`SPBrowserCookieRefresher` in the page assembly) calls `refreshCookie`. When no popup is configured, that calls `_refreshCookieViaFullPageRedirect`, which sets:

```js
// simplified: the URL is built on the current web's absolute URL
window.location.href = webAbsoluteUrl + '/_forms/default.aspx?ReturnUrl=' + encodeURIComponent(location.pathname + location.search);
```

Notes from the current page code:

- The refresh runs only for a 401 on the first attempt that carries no step-up claims in `WWW-Authenticate`. A 401 with a claims challenge is skipped, and so is a retry.
- It is rate-limited to one redirect per 2 minutes, stored in `sessionStorage` under `spBrowserCookieRefresher.previousRedirectTime`.
- Before redirecting it raises an `onBeforeFullPageRedirect` event. A handler can take over, and the code then logs "Redirect being handled by application".
- Inside Microsoft Teams a different class (`SPTeamsCookieRefresher`) handles this.

What triggers it is the state of the sign-in cookie, not the request content. The same action replayed later gets no 401 and no redirect.

### A common trigger: `SPHttpClient` against another SharePoint host

`contoso.sharepoint.com` and `contoso-my.sharepoint.com` (OneDrive) are different origins. A REST call from a page on one to the other is cross-origin and, as measured below, arrives unauthenticated: it returns 401.

This bites any code that builds a REST URL from **data** instead of from the current web. Tenant-wide search is the usual source: it returns OneDrive files too, each hit carries its own web URL (`SPWebUrl`), and reading a column of that item means calling `https://contoso-my.sharepoint.com/personal/<user>/_api/web/lists(guid'…')/items(N)`. Through `SPHttpClient` that call returns 401, and the whole page redirects. Measured on an app that read one extra column per search hit: three such 401s, then the navigation to `/_forms/default.aspx`.

The app handled the 401 correctly as "value unknown". The redirect came from the client it used to send the request.

## Diagnose: record who navigated, don't guess

The Navigation API fires `navigate` **synchronously** for script-initiated navigations. A stack captured in the handler therefore shows the initiator. Store it somewhere that survives the reload:

```js
navigation.addEventListener('navigate', ev => {
  const rec = {
    at: new Date().toISOString(),
    type: ev.navigationType,
    url: ev.destination.url.slice(0, 160),
    user: ev.userInitiated,
    heapMb: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
    stack: String(new Error().stack).split('\n').slice(1, 30).join('\n')
  };
  const a = JSON.parse(sessionStorage.getItem('navlog') || '[]');
  a.push(rec);
  sessionStorage.setItem('navlog', JSON.stringify(a.slice(-5)));
});
```

After the reload, read `sessionStorage.navlog` together with:

- `document.wasDiscarded` (true means the browser discarded the tab),
- `performance.getEntriesByType('navigation')[0].type`,
- `document.referrer` (`login.microsoftonline.com` points to the sign-in round trip).

A stack containing `_refreshCookieViaFullPageRedirect` ← `refreshCookie` settles the question. To find *which* request returned the 401, also log 401/403 responses from a `fetch` wrapper into `sessionStorage`.

## Fix / mitigation

- **Protect in-flight work.** On `pagehide`, write the unsent or unanswered input to `sessionStorage`. After the reload, offer to resend it. This is platform behaviour, so every version of your app needs this.
- **Optionally hook `onBeforeFullPageRedirect`** to tag the cause, or to save state more precisely just before the redirect.
- **Reduce the 401s you cause.** If one specific endpoint keeps returning 401 (for example, a call that needs a fresh token), fix that call instead of relying on the refresh.
- **Use `SPHttpClient` only for the host the page runs on.** For a URL on another SharePoint host of the same tenant (OneDrive `-my`, another geo), use plain `fetch` without credentials. The 401 then comes back as a status you can handle, and nothing redirects. Keep the outcome the same as before (a 401 still means "could not read"). Route every "read against the hit's web" call through one helper, so that fixing one call does not leave five others.

  Measured from a page on `contoso.sharepoint.com` against `contoso-my.sharepoint.com/personal/<user>/_api/web/title`: `credentials: 'omit'` and `'same-origin'` return a readable **401**; `credentials: 'include'` fails with `TypeError: Failed to fetch`, because the response does not allow a credentialed cross-origin request. So the browser cannot read REST data from the other host with the page's cookies either way. If you need that data, use Microsoft Graph or a token-based call instead of the cookie.

```ts
function isForeignSpHost(url: string): boolean {
  const page = window.location.hostname.toLowerCase();
  if (!/\.sharepoint\.com$/.test(page)) return false;          // not on SharePoint: do not change behaviour
  const m = /^https?:\/\/([^/:?#]+)/i.exec(url);
  return !!m && m[1].toLowerCase() !== page;
}

async function hitGet(spHttpClient: SPHttpClient, url: string, accept: string) {
  return isForeignSpHost(url)
    ? fetch(url, { credentials: 'omit', headers: { Accept: accept } })      // 401 is just a status here
    : spHttpClient.get(url, SPHttpClient.configurations.v1, { headers: { Accept: accept } });
}
```
- Do not "fix" it with a reload guard or by blocking navigation. The redirect is what renews the session.
