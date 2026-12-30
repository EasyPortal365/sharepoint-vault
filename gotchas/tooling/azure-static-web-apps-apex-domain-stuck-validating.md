---
title: "Azure Static Web Apps: the apex domain hangs in Validating while www is Ready – put the token in the TXT record at @"
short-title: "Static Web Apps: apex domain stuck in Validating"
summary: "An apex domain with its dns-txt-token only in _dnsauth.www stayed in Validating for hours with errorMessage null, although www on the same app was Ready in 11 minutes. After the same token was appended to the TXT record set at @, the apex became Ready within 30 minutes. Append with add-record so SPF survives, and remove the token afterwards."
tags: [azure-static-web-apps, custom-domain, apex-domain, dns, txt-validation, azure-dns, migration]
applies-to: Azure Static Web Apps (Standard), apex domain validated with dns-txt-token before the DNS cutover, zone in Azure DNS
last-reviewed: 2026-12-30
---

# Azure Static Web Apps: the apex domain hangs in `Validating`

> **Bottom line.** Microsoft's documentation names two places for the apex token: `_dnsauth.www.<domain>` (zero-downtime migration) and `@` (apex domain guide). If the apex hangs in `Validating` with the token in the first place, append the same token to the TXT record set at `@`. Use `add-record`, never overwrite the set: SPF lives there too.
>
> **Ve zkratce.** Dokumentace Microsoftu uvádí pro kód kořenové domény dvě místa: `_dnsauth.www.<doména>` (přesun bez výpadku) a `@` (návod pro kořenovou doménu). Když kořen s kódem na prvním místě visí na `Validating`, přidej tentýž kód do TXT záznamu na `@`. Vždy přes `add-record`, sadu nikdy nepřepisuj: je v ní i SPF.

## Symptom

- `az staticwebapp hostname list` shows `www` as `Ready` and the apex as `Validating`, with `errorMessage: null`.
- All authoritative name servers return the right token, and CAA allows `digicert.com`.
- In the activity log, the `customDomains/write` operation for the apex shows `Accepted` with no `Succeeded` entry while the domain hangs.

## What we measured (December 2026, one domain)

| Attempt | Where the apex token was | Result |
|---|---|---|
| 1 | `_dnsauth.www`, together with the token for `www` | `Validating` after 70 minutes; `www` was `Ready` in 11 |
| 2 | `_dnsauth.www` alone, after deleting the binding and the record, waiting 15 minutes and adding the domain again | `Validating` after 2.5 hours |
| 3 | the token from attempt 2 appended to TXT at `@`, `_dnsauth.www` removed | `Ready` within 30 minutes |

This is one domain, so it shows what helped, not why. The service gives no reason for the delay.

## What to do

1. Export the zone first: `az network dns record-set list -g <rg> -z <zone> -o json > before.json`.
2. Append the token to the apex TXT set:

   ```powershell
   az network dns record-set txt add-record -g <rg> -z <zone> -n '@' --value <token>
   ```

3. Query every authoritative name server and check that the old values are unchanged and that there is **exactly one** `v=spf1` record. Two SPF records break SPF.
4. Remove the token from `_dnsauth.www`, so the two places cannot disagree after the next re-add.
5. When the domain is `Ready`, check the certificate without touching DNS: `curl -sI --resolve <domain>:443:<app-ip> https://<domain>/`.
6. Remove only the token from `@` with `remove-record --keep-empty-record-set`, and compare the zone with the export.

If you have to delete the binding and add it again, Azure issues a new token. Lower the TTL of the apex TXT set beforehand, or each round waits for the old value to expire.

While you are only validating ahead of a cutover, avoid the portal option **Custom domain on Azure DNS**. It also creates the alias record, which moves live traffic.

## Related

- [Three things to check before you switch DNS](azure-static-web-apps-default-hsts-preload-and-apex-dnssec.md)
- [Moving a static CDN off GitHub Pages](moving-a-static-cdn-off-github-pages.md)

## Sources

- [Custom domains: zero downtime migration](https://learn.microsoft.com/azure/static-web-apps/custom-domain)
- [Set up an apex domain](https://learn.microsoft.com/azure/static-web-apps/apex-domain-external)
