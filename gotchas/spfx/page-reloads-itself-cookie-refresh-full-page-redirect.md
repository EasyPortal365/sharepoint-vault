---
title: The SharePoint page reloads itself mid-session – a 401 triggers a full-page cookie refresh
short-title: Page reloads itself on a 401 (cookie refresh)
summary: "A 401 on an SPHttpClient request makes SharePoint refresh its auth cookie by redirecting the whole page through /_forms/default.aspx, which throws away unsaved state. Record who started the navigation and save work on pagehide."
tags: [spfx, authentication, sphttpclient, diagnostics]
applies-to: SharePoint Online, SharePoint Framework (browser; Teams uses a different refresher)
last-reviewed: 2026-12-06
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
- Do not "fix" it with a reload guard or by blocking navigation. The redirect is what renews the session.
