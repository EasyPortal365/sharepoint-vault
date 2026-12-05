---
title: "Azure Front Door security headers: a new rule set takes ~30 minutes to show up, and the route's HTTPS redirect answers before it"
short-title: "Front Door rule set: ~30 min rollout, route redirect wins"
summary: "A rule set created and attached via ARM reports Succeeded at once, yet the edge sends the new headers only ~30 minutes later, and deploymentStatus reads NotStarted the whole time (also on old, working rules), so it is no signal. A RequestScheme=HTTP → 308 rule never fires while the route has httpsRedirect enabled: the route answers 307 first. Verify with live requests on a cache-busting URL, not with ARM state."
tags: [cdn, azure-front-door, security-headers, hsts, nosniff, csp, deployment]
applies-to: Azure Front Door Standard/Premium serving a static CDN (bundles, JSON, HTML) where you add HSTS, X-Content-Type-Options and CSP frame-ancestors through a rule set
last-reviewed: 2026-12-05
---

# Azure Front Door security headers: slow rollout, and the route redirect wins

> **Bottom line.** Adding `Strict-Transport-Security`, `X-Content-Type-Options: nosniff` and a CSP `frame-ancestors` header to a Front Door endpoint is one rule set with `ModifyResponseHeader` actions attached to the route. ARM says `Succeeded` within seconds, but the edge sends the headers only **about 30 minutes later**, and the `deploymentStatus` property stays `NotStarted` the whole time — including on older rules that have been working for weeks, so it tells you nothing. Measure with live requests on a URL with a fresh query string. And if you also add a rule `RequestScheme = HTTP → 308`, it never fires while the route has `httpsRedirect: Enabled`: the route answers **307** before the rules engine runs.
>
> **Ve zkratce.** Bezpečnostní hlavičky (HSTS, nosniff, CSP `frame-ancestors`) na Front Dooru přidá jeden rule set s akcemi `ModifyResponseHeader` připojený k routě. ARM hlásí `Succeeded` hned, ale edge hlavičky posílá až **zhruba po 30 minutách** a vlastnost `deploymentStatus` celou dobu ukazuje `NotStarted` – i u starých, týdny funkčních pravidel, takže nic neznamená. Měř živými požadavky na adresu s novým query stringem. A pravidlo `RequestScheme = HTTP → 308` se při zapnutém `httpsRedirect` na routě neuplatní: routa odpoví **307** dřív, než pravidla dojdou na řadu.

## Symptom

You run the script (or the portal) that creates the rule set, three rules and attaches it to the route. Every call returns success. Then:

```
curl -sI "https://cdn.example.com/versions.json?x=123" | grep -i -E "strict|x-content"
# (nothing)
curl -sI "http://cdn.example.com/versions.json" | head -1
# HTTP/1.1 307 Temporary Redirect
```

Reading the configuration back looks perfect — the rule set is attached as the second rule set of the route, rules have the right conditions and actions, and **every** object (endpoint, route, both rule sets, all rules) reports `provisioningState=Succeeded deploymentStatus=NotStarted`. It is tempting to start "fixing" the order of rule sets or re-running the deployment.

## What is actually going on

1. **Propagation is slow and invisible in ARM.** In the measured case the headers appeared on all requests ~28 minutes after the last PUT. Nothing in ARM changed at that moment — `deploymentStatus` was `NotStarted` before and after, on the new rules and on an older CORS rule that had been serving `Access-Control-Allow-Origin` for weeks.
2. **A cache hit is not the explanation.** Requests with a unique query string (cache miss, `X-Cache: TCP_MISS`) lacked the headers just as cached ones did — the rule simply was not live yet.
3. **The route redirect precedes the rules engine.** With `httpsRedirect: Enabled` on the route, plain-HTTP requests get `307` from the route itself; a rule set rule matching `RequestScheme Equal HTTP` with `UrlRedirect PermanentRedirect` is never reached. (Getting `308` would mean turning the route redirect off and relying on the rule — untested here, and it leaves a window where HTTP serves content if the rule is missing.)

## What to do

- **Verify live, not in ARM.** After deploying, poll a cache-busting URL until the headers appear; budget 30–45 minutes before concluding something is wrong.
- **Accept 307 as secure.** What matters is that HTTP never returns content; HSTS then keeps browsers on HTTPS. Check "any redirect to `https:` and no body" rather than a specific status code.
- **`nosniff` on a whole CDN is safe only if every file has the right `Content-Type`.** Check each published file's type (and the bytes) in the same verification run; a `.js` served as `application/octet-stream` breaks under `nosniff`.
- **Start `frame-ancestors` as `Content-Security-Policy-Report-Only`** when HTML from the CDN is embedded in SharePoint, Teams or Office iframes, and enforce it only after clicking through every host that embeds it.

## Related

- [Azure Front Door serves a stale pointer file for longer than max-age](./azure-front-door-stale-pointer-file-two-cache-tiers.md)
- [Moving a static CDN off GitHub Pages](./moving-a-static-cdn-off-github-pages.md)
