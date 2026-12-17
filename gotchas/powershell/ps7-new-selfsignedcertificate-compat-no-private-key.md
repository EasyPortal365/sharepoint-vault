---
title: In PowerShell 7, New-SelfSignedCertificate can return a certificate without its private key (PKI module loaded through Windows PowerShell compatibility)
short-title: "PS 7: `New-SelfSignedCertificate` result has no private key"
summary: "When PowerShell 7 loads the PKI module through Windows PowerShell compatibility, the returned certificate is a copy without the private key – `GetRSAPrivateKey()` returns `$null`; re-read the certificate from the store by thumbprint before checking or using the key"
tags: [powershell, certificates, app-only, pnp-powershell]
applies-to: PowerShell 7 on Windows when the PKI module is loaded through Windows PowerShell compatibility (implicitly or with -UseWindowsPowerShell); Windows PowerShell 5.1 is not affected
last-reviewed: 2026-12-17
---

# PS 7: `New-SelfSignedCertificate` can return a certificate without its private key

> **Bottom line.** When PowerShell 7 loads the PKI module through the Windows PowerShell compatibility session, `New-SelfSignedCertificate` creates the certificate correctly in the store, but the object it *returns* is a copy rebuilt from the certificate bytes – it has no link to the private key, so `GetRSAPrivateKey()` returns `$null`. Any check written as "assume the worst, then prove otherwise" silently reports the worst. Re-read the certificate from the store by thumbprint (`Get-Item Cert:\LocalMachine\My\<thumbprint>`) before you inspect or use its key, and make checks that can fail say "cannot verify", not a guess.
>
> **Ve zkratce.** Když PowerShell 7 načte modul PKI přes kompatibilitu s Windows PowerShellem, `New-SelfSignedCertificate` certifikát v úložišti vytvoří správně, ale objekt, který *vrátí*, je kopie sestavená z bajtů certifikátu – bez vazby na soukromý klíč, takže `GetRSAPrivateKey()` vrátí `$null`. Kontrola psaná jako „předpokládej nejhorší a dokaž opak“ pak tiše ohlásí to nejhorší. Před kontrolou nebo použitím klíče certifikát znovu načti z úložiště podle thumbprintu (`Get-Item Cert:\LocalMachine\My\<thumbprint>`) a kontrola, která může selhat, ať hlásí „nelze ověřit“, ne odhad.

## Symptom

A setup script creates a certificate for app-only authentication (e.g. for PnP PowerShell) with `-KeyExportPolicy NonExportable` and then verifies the export policy. Run in PowerShell 7 on a server, it warns:

```
Key exportable: YES - WARNING, expected NO
```

Reading the same certificate straight from the store shows the key is fine:

```powershell
$c = Get-Item Cert:\LocalMachine\My\<thumbprint>
[System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($c).Key.ExportPolicy
# None
```

The same script in Windows PowerShell 5.1, or in PowerShell 7 on a machine where PKI loads natively, reports correctly.

## Cause

PowerShell 7 loads a Windows module either natively or – when the module is not marked compatible with PowerShell Core on that OS version – through an implicit Windows PowerShell session. In that case the cmdlet runs in `powershell.exe` and its output is serialized back. `X509Certificate2` is rehydrated from its raw bytes, which carry the public certificate only, not the handle to the private key in the key store. On the returned object `HasPrivateKey` is `$false` and `GetRSAPrivateKey()` returns `$null`. The compatibility feature documents this in general terms: it "operates on serialized cmdlet parameters and return values, not on live objects" ([about_Windows_PowerShell_Compatibility](https://learn.microsoft.com/powershell/module/microsoft.powershell.core/about/about_windows_powershell_compatibility)).

A typical check then falls through:

```powershell
$exportable = $true                       # assume the worst
try {
  $rsa = [...RSACertificateExtensions]::GetRSAPrivateKey($cert)   # $null
  if ($rsa -is [System.Security.Cryptography.RSACng]) { $exportable = ... }   # skipped
} catch { }
# $exportable is still $true -> false alarm
```

The same `$null` breaks code that grants a service account read access to the key file (the key's unique name comes from the RSA object).

You can reproduce it on any Windows machine by forcing the compatibility path:

```powershell
Import-Module PKI -UseWindowsPowerShell
$c = New-SelfSignedCertificate -Subject 'CN=Test' -CertStoreLocation Cert:\CurrentUser\My `
  -KeyExportPolicy NonExportable -Provider 'Microsoft Software Key Storage Provider'
[System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($c)   # $null
```

## Fix

```powershell
$cert = New-SelfSignedCertificate @params
# work with the real store object, not the returned copy
$cert = Get-Item -LiteralPath "Cert:\LocalMachine\My\$($cert.Thumbprint)"
if (-not $cert.HasPrivateKey) { throw 'Certificate has no private key.' }

function Get-KeyExportable($c) {      # $true / $false, or $null = cannot verify
  try {
    $rsa = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($c)
    if ($rsa -is [System.Security.Cryptography.RSACng]) {
      $p = $rsa.Key.ExportPolicy
      return [bool](($p -band 'AllowExport') -or ($p -band 'AllowPlaintextExport'))
    }
    if ($rsa -is [System.Security.Cryptography.RSACryptoServiceProvider]) { return $rsa.CspKeyContainerInfo.Exportable }
  } catch { }
  $null
}
```

Export the public part with `$cert.Export('Cert')` and `[IO.File]::WriteAllBytes()` instead of `Export-Certificate`, so this step does not depend on how the PKI module loaded.

## Notes

- Which machines take the compatibility path depends on the PKI module manifest shipped with the OS: `Get-Module PKI -ListAvailable -SkipEditionCheck | Select-Object Version, CompatiblePSEditions`. Without `Core` in the list, PowerShell 7 loads it through compatibility. Use `-SkipEditionCheck` – without it PowerShell 7 does not list system modules that lack `Core` at all.
- A quick guard in your own script: `if (-not $cert.HasPrivateKey) { ... }` on the returned object tells you that you got the copy.
- The certificate in the store is correct – only the returned object is incomplete. Nothing needs to be recreated.
- The general lesson: a verification that starts from "fail" and swallows exceptions turns "I could not check" into a false alarm (or, the other way round, into false reassurance). Keep three states.
