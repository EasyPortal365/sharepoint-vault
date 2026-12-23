---
title: Invoke-PnPBatch does not throw when SharePoint rejects an item – it returns the errors
short-title: "`Invoke-PnPBatch` returns rejected items instead of throwing"
summary: "Without `-StopOnException`, a failed batch request comes back as a `BatchResult` object in the pipeline; `-ErrorAction Stop` and try/catch never see it, and the stray output pollutes your function's return value"
tags: [powershell, pnp-powershell, batch, error-handling]
applies-to: PnP.PowerShell 3.x (behaviour read from the 3.5.0 source)
last-reviewed: 2026-12-23
---

# `Invoke-PnPBatch` returns errors instead of throwing

> **Bottom line.** When SharePoint rejects some requests in a batch, `Invoke-PnPBatch` does not raise an error. It writes `BatchResult` objects (`ErrorMessage`, `ResponseCode`, `Request`) to the pipeline and succeeds. `-ErrorAction Stop` changes nothing. Capture the output and throw yourself, or use `-StopOnException`.
>
> **Ve zkratce.** Když SharePoint některé požadavky v dávce odmítne, `Invoke-PnPBatch` chybu nevyvolá. Do roury zapíše objekty `BatchResult` (`ErrorMessage`, `ResponseCode`, `Request`) a skončí úspěšně. `-ErrorAction Stop` na tom nic nezmění. Výstup zachyť a výjimku vyvolej sám, nebo použij `-StopOnException`.

## Symptom

- A sync script reports success although some items were never written, or
- a function that ends with a count suddenly returns an array, and the caller fails with an unrelated type-conversion error:

```powershell
function Save-Changes {
  Invoke-PnPBatch -Batch $batch -ErrorAction Stop   # leaks BatchResult objects
  $total                                            # caller gets BatchResult[] + int
}
```

## Cause

The cmdlet calls `Batch.Execute(StopOnException)`. Without the switch the errors are collected, wrapped in `BatchResult` and passed to `WriteObject`. On full success nothing is written, so the leak only shows up on the day something fails.

## Fix

```powershell
$rejected = @(Invoke-PnPBatch -Batch $batch -ErrorAction Stop)
if ($rejected.Count) {
  throw "SharePoint rejected $($rejected.Count) request(s), first: $($rejected[0].ResponseCode) $($rejected[0].ErrorMessage)"
}
```

The other requests in the batch may already be written, so make the job safe to run again. `-StopOnException` throws as well, but you get only the first error.
