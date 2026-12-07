---
title: Get an SPFx user token for your own API from the browser console
short-title: Token for your own API from the console
summary: "To test an Entra-protected API (Azure Function, App Service) with a real user token, `SP.OAuth.Token/Acquire` answers 400 “Resource is not allowed” – but any modern SharePoint page can load SPFx's own `AadTokenProviderFactory` through `_spComponentLoader` and get exactly the token a web part would get"
tags: [spfx, azure-functions, authentication, troubleshooting]
applies-to: SharePoint Online, SharePoint Framework (AadHttpClient / AadTokenProvider), APIs approved in API access
last-reviewed: 2026-12-07
---

# A user token for your own API, straight from the browser console

> **Bottom line.** You deployed a new version of an API that an SPFx web part calls with `AadHttpClient`, and you want to check it live, as a real user, before the web part is rebuilt. `POST /_api/SP.OAuth.Token/Acquire` refuses custom resources (400 “Resource is not allowed.”). Instead, on any modern page of the tenant, load the SPFx modules through `_spComponentLoader`, start a service scope and ask `AadTokenProviderFactory` for the token. You get the same token the web part gets: same audience, same `scp`, same user. Use it only in your own tenant, with your own account, and never print the token.
>
> **Ve zkratce.** Nasadili jste novou verzi API, které webpart SPFx volá přes `AadHttpClient`, a chcete ji živě ověřit jako skutečný uživatel ještě před novým buildem webpartu. `POST /_api/SP.OAuth.Token/Acquire` vlastní resource odmítne (400 „Resource is not allowed.“). Na libovolné moderní stránce tenantu ale jde načíst moduly SPFx přes `_spComponentLoader`, založit service scope a požádat `AadTokenProviderFactory` o token. Dostanete stejný token jako webpart: stejné audience, stejné `scp`, stejného uživatele. Jen ve vlastním tenantu, vlastním účtem a token nikdy nevypisujte.

## Symptom

- You need to call your API (for example an Azure Function with Entra authentication) as a signed-in user. Anonymous calls answer 401, which is correct.
- `POST /_api/SP.OAuth.Token/Acquire` with `{"resource":"api://<tenant-id>/<your-api>"}` answers **400 “Resource is not allowed.”** (measured 2026-12-07). It refuses Microsoft Graph the same way (see Related), so it is no route to API tokens.
- Rebuilding and deploying the web part just to test the server is slow, and it mixes two changes.

## The working path

Open any modern page of the tenant (for example `/_layouts/15/viewlsts.aspx` of a site you can read). Then run this in the console:

```js
const L = window._spComponentLoader;
// sp-core-library and sp-http, by their stable component ids
const core = await L.loadComponentById('7263c7d0-1d6a-45ec-8d85-d4d1d234171b');
const http = await L.loadComponentById('c07208f0-ea3b-4c1a-9965-ac1b825211a6');
const scope = core.ServiceScope.startNewRoot(); scope.finish();
const provider = await scope.consume(http.AadTokenProviderFactory.serviceKey).getTokenProvider();
const resource = 'api://' + window._spPageContextInfo.aadTenantId + '/your-api'; // your App ID URI
window.__tok = await provider.getToken(resource);   // keep it in the page, don't print it

// Check the claims, not the token
const c = JSON.parse(atob(window.__tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
({ aud: c.aud, scp: c.scp, ver: c.ver });
```

Then call the API with `Authorization: Bearer ${window.__tok}` from the same console. CORS has to allow the SharePoint origin, as it already must for the web part.

## Notes

- **It is the real thing.** SPFx gets API tokens through the *SharePoint Online Client Extensibility Web Application Principal* ([Microsoft Learn](https://learn.microsoft.com/sharepoint/dev/spfx/use-aadhttpclient)), and this snippet goes through the same SPFx provider. In our measurement the API received the expected audience (the API's app ID) and `scp` `user_impersonation`.
- **A diagnostic, not production code.** The component ids and `startNewRoot()` are framework internals. Microsoft recommends `AadHttpClient` over depending on internal provider implementations ([Microsoft Learn](https://learn.microsoft.com/sharepoint/dev/spfx/use-aadtokenprovider)). Use the snippet to test a server, never ship it.
- **Check who you are first.** If one browser profile holds more than one account (admin and normal user), read `/_api/web/currentuser` before you draw conclusions. Per-user behaviour (limits, exceptions, rights) differs.
- **Test old and new clients in one go.** To prove that a new server stays compatible, send the request body the old client sends (without the new field) and the new one (with it), from the same console and the same token.
- **Some console tools mask values.** Some browser automation tools hide JWT-shaped values. That can include a version string like `1.16.0`, which has two dots like a JWT. Join or split such a value before you return it.
- **Privacy.** This reads your own sign-in data. Don't run it in a tenant or browser of someone who has not explicitly allowed it, even as a guest. Never paste the token into chat, logs or tickets.

## Related

- [API access approval, checked without admin rights](check-api-access-approval-without-admin-rights.md): the same 400 from `SP.OAuth.Token/Acquire`, for Graph scopes.
