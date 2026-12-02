---
title: "In Exchange Online and Security & Compliance PowerShell, a missing role shows up as \"is not recognized\" – and -ErrorAction can't catch it"
short-title: "`'Get-DlpCompliancePolicy' is not recognized` after a successful connect"
summary: "ExchangeOnlineManagement loads only the cmdlets your roles (and licences) allow; a missing one is a CommandNotFoundException that -ErrorAction can't silence and that skips the rest of the try block – check with Get-Command first"
tags: [powershell, exchange-online, purview, permissions, collector]
applies-to: ExchangeOnlineManagement 3.x (Connect-ExchangeOnline, Connect-IPPSSession), Windows PowerShell 5.1 and PowerShell 7
last-reviewed: 2026-12-02
---

# A missing role in Exchange / Purview PowerShell looks like a missing cmdlet

> **Bottom line.** `Connect-ExchangeOnline` and `Connect-IPPSSession` make available only the cmdlets the signed-in account's roles allow (RBAC). The Defender for Office 365 cmdlets can be missing too: in a tenant without that licence, or for an account without a role for those policies. No permission therefore doesn't give you a 403: the cmdlet simply doesn't exist (`… is not recognized as the name of a cmdlet`). That is a `CommandNotFoundException`, raised before the cmdlet runs, so `-ErrorAction SilentlyContinue` doesn't silence it. Inside a `try` block it jumps to `catch` and skips everything after it. In a read-only collector, check each cmdlet with `Get-Command` first. Report the missing ones as a role problem, and wrap licence-dependent cmdlets in `if (Get-Command …)`.
>
> **Ve zkratce.** `Connect-ExchangeOnline` a `Connect-IPPSSession` zpřístupní jen rutiny, na které má přihlášený účet roli (RBAC); rutiny Defenderu pro Office 365 mohou chybět i bez licence nebo bez role k jeho zásadám. Chybějící oprávnění proto nevrátí 403, ale rutina prostě neexistuje (`… is not recognized`). Je to `CommandNotFoundException` ještě před spuštěním rutiny, takže ji `-ErrorAction SilentlyContinue` neumlčí, a v bloku `try` skočí do `catch` a přeskočí všechno za ní. Ve sběrači, který jen čte, ověř každou rutinu předem přes `Get-Command`: chybějící ohlas jako problém s rolí a rutiny závislé na licenci obal `if (Get-Command …)`.

## Symptom

A read-only assessment script connects without any error and then fails on a cmdlet that is documented and exists:

```text
The term 'Get-DlpCompliancePolicy' is not recognized as the name of a cmdlet, function,
script file, or operable program.
```

The same script, run again, failed earlier in the Exchange part on a line that already had `-ErrorAction SilentlyContinue`:

```powershell
try {
  Connect-ExchangeOnline -ShowBanner:$false -ErrorAction Stop
  $r.OrgConfig = Get-OrganizationConfig
  $r.PresetAtp = @(Get-ATPProtectionPolicyRule -ErrorAction SilentlyContinue)   # <- "is not recognized"
  $r.AntiPhish = @(Get-AntiPhishPolicy)                                          # never runs
  $r.Dkim      = @(Get-DkimSigningConfig)                                        # never runs
} catch { $r.ExchangeError = "$($_.Exception.Message)" }
```

The whole Exchange part was lost, not just the one optional cmdlet.

## Cause

- **The cmdlet surface follows your roles.** Microsoft documents it directly: after you connect, "role-based access control (RBAC) controls the cmdlets and parameters that you have or don't have access to", and roles grant permissions "by making Exchange Online cmdlets available". `Get-DlpCompliancePolicy` needs *View-Only DLP Compliance Management* (in the Global Reader, Compliance Administrator and Organization Management role groups, among others). `Get-RetentionCompliancePolicy` needs *View-Only Retention Management*.
- **Licence-dependent cmdlets.** `Get-ATPProtectionPolicyRule` manages Defender for Office 365 preset policies, which apply to organizations with that licence. We saw it missing in a run where the other Exchange cmdlets were present. We didn't establish whether the cause was the licence or the account's roles; treat it as optional either way.
- **DLP behaves the same way.** Microsoft licenses DLP for Exchange, SharePoint and OneDrive with Microsoft 365 Business Premium, E3/E5, Office 365 E3/E5, Exchange Online Plan 2 or SharePoint Online Plan 2 — not with Business Basic or Standard. In our tenant without that licence, `Get-DlpCompliancePolicy` was missing while `Get-RetentionCompliancePolicy`, which the same role groups grant, was there. So don't let a missing DLP cmdlet drop the retention read: guard it on its own, like the ATP one.
- **"Not recognized" is not an error of the cmdlet.** The engine fails to *find* the command, so the cmdlet's `-ErrorAction` never comes into play. The terminating `CommandNotFoundException` goes to the nearest `catch`.
- **The signed-in account can differ between runs.** Since ExchangeOnlineManagement 3.7.0, sign-in goes through Web Account Manager (WAM) by default. In our case two runs of the same script loaded different cmdlet sets. A different cached account is the likely explanation (not confirmed). Without printing the account, you can't tell.

## Fix

```powershell
# 1) Required cmdlets: check first, fail with a clear code instead of an English message halfway through
$core = @('Get-OrganizationConfig', 'Get-AntiPhishPolicy', 'Get-DkimSigningConfig')
$miss = @($core | Where-Object { -not (Get-Command $_ -ErrorAction SilentlyContinue) })
if ($miss.Count -gt 0) { throw ('ROLE:' + ($miss -join ',')) }

# 2) Licence-dependent cmdlet: guard it and record that it was not read
if (Get-Command Get-ATPProtectionPolicyRule -ErrorAction SilentlyContinue) {
  $r.PresetAtp = @(Get-ATPProtectionPolicyRule | ForEach-Object { [ordered]@{ Name = $_.Name; State = "$($_.State)" } })
} else { $r.AtpError = 'ROLE:Get-ATPProtectionPolicyRule' }

# 3) Show who is connected (on screen only, not in the output file)
Write-Host ('  account: ' + (@(Get-ConnectionInformation)[-1].UserPrincipalName))
```

Then, in whatever evaluates the data, treat `AtpError` as "not measured" for the checks that need it. Don't treat it as "nothing found": a check that stays silent because its data is missing reads as "OK".

For Security & Compliance, if the cmdlets are missing right after `Connect-IPPSSession` while an Exchange Online session is also open, it is cheap to try once more in a clean session (`Disconnect-ExchangeOnline`, then `Connect-IPPSSession`). Only after that should you report a missing role.

## Roles that cover reading

- **Global Reader** (Entra role, mapped to the Purview *Global Reader* role group) covers reading Exchange Online configuration and the Purview DLP and retention policies.
- If Purview still hides the cmdlets, add the account to the **Compliance Administrator** role group in Purview. Role changes can take a while to apply; sign out and back in.

## See also

- [Connect to Exchange Online PowerShell – RBAC controls the cmdlets you have](https://learn.microsoft.com/powershell/exchange/connect-to-exchange-online-powershell)
- [Exchange cmdlet permissions](https://learn.microsoft.com/powershell/exchange/find-exchange-cmdlet-permissions)
- [Exchange Online PowerShell module after WAM integration](https://learn.microsoft.com/troubleshoot/exchange/administration/wam-integration-issues)
- [Roles and role groups in Microsoft Defender for Office 365 and Microsoft Purview](https://learn.microsoft.com/defender-office-365/scc-permissions)
- [Microsoft Purview service description – which licences include DLP](https://learn.microsoft.com/office365/servicedescriptions/microsoft-365-service-descriptions/microsoft-365-tenantlevel-services-licensing-guidance/microsoft-purview-service-description)
- [Product names and service plan identifiers (e.g. BPOS_S_DlpAddOn in Business Premium)](https://learn.microsoft.com/entra/identity/users/licensing-service-plan-reference)
