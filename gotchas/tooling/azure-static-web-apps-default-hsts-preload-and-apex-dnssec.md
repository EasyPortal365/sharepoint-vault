---
title: "Azure Static Web Apps on an apex domain: the default HSTS header covers every subdomain, there is no IPv6, and alias records do work in a DNSSEC-signed zone"
short-title: "Static Web Apps: default HSTS preload, no IPv6, apex alias + DNSSEC"
summary: "Static Web Apps sends Strict-Transport-Security with includeSubDomains and preload unless you override it in globalHeaders, which on an apex domain binds every subdomain to HTTPS. It answers on IPv4 only, so leftover AAAA records keep IPv6 visitors on the old host after a cutover. An Azure DNS alias A record to a static web app is signed (RRSIG present) in a DNSSEC-signed zone."
tags: [azure-static-web-apps, hsts, security-headers, dns, dnssec, ipv6, migration, github-pages]
applies-to: Azure Static Web Apps (Free and Standard) hosting a site on an apex domain in Azure DNS, typically when moving off GitHub Pages
last-reviewed: 2026-12-25
---

# Azure Static Web Apps on an apex domain: three things to check before you switch DNS

> **Bottom line.** Before pointing an apex domain at Azure Static Web Apps: (1) set your own `Strict-Transport-Security` in `globalHeaders`, because the default is `max-age=10886400; includeSubDomains; preload` and applies to **all** your subdomains; (2) delete the old `AAAA` records, because the service has no IPv6 address and IPv6 visitors would stay on the old host; (3) don't worry about DNSSEC, an alias `A` record to a static web app is signed like any other record.
>
> **Ve zkratce.** Než nasměruješ kořenovou doménu na Azure Static Web Apps: (1) nastav si vlastní `Strict-Transport-Security` v `globalHeaders`, protože výchozí hodnota `max-age=10886400; includeSubDomains; preload` platí pro **všechny** subdomény; (2) smaž staré záznamy `AAAA`, služba IPv6 nemá a návštěvníci s IPv6 by zůstali na starém hostingu; (3) DNSSEC nevadí, alias záznam `A` na Static Web App je podepsaný jako každý jiný.

## Symptom

A static site works fine on its `*.azurestaticapps.net` address. The surprises only appear on the real domain: an internal subdomain that still runs on plain HTTP stops opening in browsers that visited the main site, or part of the audience keeps seeing the old site days after the switch.

## What is actually going on

1. **Default headers.** With an almost empty `staticwebapp.config.json`, a response carried these headers (measured December 2026):

   ```
   Strict-Transport-Security: max-age=10886400; includeSubDomains; preload
   Referrer-Policy: same-origin
   X-Content-Type-Options: nosniff
   X-XSS-Protection: 1; mode=block
   ```

   On a generated host name that is harmless. On `example.com` the same header tells every browser to refuse HTTP for `anything.example.com` for 126 days. `preload` additionally signals consent to be added to browser preload lists, which is slow to undo.

2. **IPv4 only.** Neither the default host name nor an alias record returned an `AAAA` answer. GitHub Pages does publish IPv6 addresses, so a cutover that only replaces the `A` record leaves the `AAAA` record set pointing at the old host.

3. **DNSSEC.** The documentation warns that some alias records are not DNSSEC compatible because of an unsigned intermediate hop. For an alias **A** record at the zone apex that targets a static web app, Azure DNS returned the address together with a matching `RRSIG`, so validating resolvers are fine.

## What to do

- Override the headers explicitly and start HSTS short; raise it once a rollback is off the table:

  ```json
  {
    "globalHeaders": {
      "Strict-Transport-Security": "max-age=86400",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    }
  }
  ```

- Check the live response, not the file: `curl -sI https://<host>/ | grep -i strict`.
- In the cutover, replace the apex `A` record set with the alias **and** delete the apex `AAAA` record set. Script both directions so that a rollback restores them.
- To test alias + DNSSEC without touching production, create a throwaway signed zone that is not delegated anywhere and query its name server directly:

  ```powershell
  Resolve-DnsName test.example.com -Type A -Server <azure-dns-ip> -DnssecOk -NoRecursion
  ```

  You want to see the `A` answer followed by an `RRSIG` whose `TypeCovered` is `A`.
- Validate the domain with a TXT token before the switch, so the certificate exists before traffic arrives. If the zone has CAA records, `digicert.com` must be allowed.

- Verify every route rule against the live site. Two were accepted silently and did nothing in our measurement: the wildcard `/.auth/*` (list `/.auth/login/<provider>` one by one to switch the built-in sign-in pages off), and a redirect whose path contains non-ASCII letters written only in the upper-case `%C3` form (add the plain and the lower-case `%c3` spelling as well).

## Related

- [Moving a static CDN off GitHub Pages](moving-a-static-cdn-off-github-pages.md)
- [Front Door rule set rollout](azure-front-door-rule-set-rollout-and-https-redirect.md)
