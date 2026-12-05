---
title: "CSP frame-ancestors in Report-Only: the violation is invisible from the embedding page, so test the host matrix in headless Chrome with fake hosts"
short-title: "Testing frame-ancestors before enforcing it"
summary: "Before switching frame-ancestors from Report-Only to enforced, you need proof that every real host (SharePoint, Teams, Outlook, Office on the web) is allowed. The report lands in the console of the framed cross-origin document, so page-level console readers and fetch() of the headers see nothing. Headless Chrome with --enable-logging=stderr prints it, and --host-resolver-rules lets a local HTTPS server pose as *.sharepoint.com, teams.microsoft.com or *.officeapps.live.com on port 443, including nested chains. Always run a foreign host as the positive control."
tags: [csp, frame-ancestors, security-headers, cdn, teams, office-add-in, testing, chrome]
applies-to: Static HTML on your own CDN that SharePoint pages, Teams tabs or Office add-in task panes embed in an iframe (SPFx web parts loading scenes, add-in taskpane.html)
last-reviewed: 2026-12-05
---

# Testing CSP frame-ancestors before you enforce it

> **Bottom line.** A `Content-Security-Policy-Report-Only: frame-ancestors …` header is the safe first step, but the violation is logged **in the framed document's console**, not the embedding page's. Reading the console of the SharePoint tab (browser automation, a console reader limited to the page's domain) shows nothing even for a host that is not on the list, and `fetch()` from the page cannot read the header (not CORS-exposed). Measure with headless Chrome instead: `--enable-logging=stderr` prints every frame's console, and `--host-resolver-rules` maps `x.sharepoint.com`, `teams.microsoft.com`, `word-edit.officeapps.live.com`… to a local HTTPS server, so you can build real nested chains on port 443. A foreign host must produce exactly one report — that is your positive control; every real host must produce zero.
>
> **Ve zkratce.** Hlášení `frame-ancestors` v režimu Report-Only se zapisuje do konzole **vloženého** dokumentu, ne stránky, která ho vkládá. Čtení konzole SharePointové karty nic neukáže ani u nepovoleného hostitele a `fetch()` hlavičku nepřečte. Měř headless Chromem: `--enable-logging=stderr` vypíše konzoli všech rámců a `--host-resolver-rules` podvrhne `*.sharepoint.com`, Teams nebo `*.officeapps.live.com` na lokální HTTPS server (port 443 v URL), i vnořené řetězce. Cizí hostitel musí dát jedno hlášení (pozitivní kontrola), všichni skuteční nula.

## Symptom

The CDN sends the header (check with `curl -sI <url> | grep -i content-security`), you open the page that embeds the HTML, read the console — and see nothing. You try the same from a page that is definitely not allowed (inject an iframe on `example.com`) — still nothing. The check proves nothing: the tool cannot see the message, not "there is no violation".

## Why

`frame-ancestors` is evaluated against **every** ancestor origin, not only the parent (in the matrix below, a foreign top page above an allowed SharePoint frame still produced the report). The policy belongs to the framed response, so the report-only message comes from the framed document (your CDN origin); a console reader scoped to the top page's origin did not show it, not even for the foreign-host control. The response header is also not exposed to cross-origin `fetch()` (it reads as `null`).

## Fix: a host matrix in headless Chrome

1. A tiny local HTTPS server (self-signed cert from `openssl req -x509 -nodes …`) that, for any `Host`, returns `<iframe src="TARGET">`, or with `?inner=<host>` an iframe to `https://<host>/` — this builds chains like Teams → SharePoint → scene.
2. Run Chrome per case and count the reports:

```bash
RULES="MAP x.sharepoint.com 127.0.0.1:8443,MAP teams.microsoft.com 127.0.0.1:8443,MAP evil.example.org 127.0.0.1:8443"
chrome --headless=new --disable-gpu --enable-logging=stderr --v=0 \
  --user-data-dir=./prof --ignore-certificate-errors --host-resolver-rules="$RULES" \
  --virtual-time-budget=6000 --dump-dom "https://teams.microsoft.com/?inner=x.sharepoint.com" \
  2>err.txt >/dev/null
grep -c "violates the following report-only" err.txt
```

The URL keeps the default port 443, which matters: a CSP host source without a port (`https://*.sharepoint.com`) matches only the default port, so testing on `:8443` in the URL gives a false report (measured: the same SharePoint host gave 0 reports on 443 and 1 on `:8443`).

3. Cases worth covering for Microsoft 365 hosting:
   - SharePoint page: `x.sharepoint.com`, `x-my.sharepoint.com`
   - Teams tab: `teams.microsoft.com` and `teams.cloud.microsoft`, each → `x.sharepoint.com` → your HTML
   - Office on the web task pane: `x.sharepoint.com` → `word-edit.officeapps.live.com` → pane; `m365.cloud.microsoft` → `excel.officeapps.live.com` → pane; `word.cloud.microsoft`
   - Outlook on the web: `outlook.office.com`, `outlook.cloud.microsoft`
   - Positive control: `evil.example.org`, alone and → `x.sharepoint.com` → your HTML (must be 1)

## Limits

This proves the **policy** allows the hosts you listed; it does not prove those are the only frames Microsoft puts in between. Before enforcing, still click through the real host once (Teams tab, Office add-in pane) — after enforcing, a missing ancestor shows as a blank frame, and rollback is the same header in Report-Only.
