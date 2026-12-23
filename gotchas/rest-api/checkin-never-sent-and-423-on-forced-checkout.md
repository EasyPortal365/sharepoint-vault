---
title: "Library with required check-out: CheckIn is never sent from SPFx, and an existing file answers 423 instead of “already exists”"
short-title: "Required check-out: `CheckIn` never leaves SPFx, name collision answers 423"
summary: "A bodyless POST (`CheckIn`, `CheckOut`, `Publish`) with an empty `OData-Version` and no `Content-Type` throws inside `SPHttpClient`; and `AddUsingPath(Overwrite=false)` over a free file returns 423 “is not checked out” — decide by the file's state, not by the status"
tags: [rest-api, files, check-out, upload, spfx, odata]
applies-to: SharePoint Online, SPFx SPHttpClient (checked against @microsoft/sp-http-base 1.22.2)
last-reviewed: 2026-12-23
---

# Library with required check-out: `CheckIn` is never sent from SPFx, and an existing file answers 423 instead of “already exists”

> **Bottom line.** In a library that requires check-out, an uploaded file stays checked out to the uploader until you check it in — and a bodyless `CheckIn` POST with an empty `OData-Version` header and no `Content-Type` never leaves the browser. Set `Content-Type`. A name collision in such a library comes back as HTTP 423, the same status as a real lock, so read `CheckOutType` before telling the user that somebody has the file open.
>
> **Ve zkratce.** V knihovně s povinným rezervováním zůstane nahraný soubor rezervovaný na toho, kdo ho nahrál, dokud ho nevrátíš – a `CheckIn` bez těla s prázdnou hlavičkou `OData-Version` a bez `Content-Type` z prohlížeče vůbec neodejde. Doplň `Content-Type`. Kolize názvu se v takové knihovně vrací jako HTTP 423, tedy stejně jako skutečný zámek, proto si nejdřív přečti `CheckOutType` a teprve pak tvrď, že má soubor někdo otevřený.

## Symptom

Library settings: *Require documents to be checked out before they can be edited* (`ForceCheckout: true`).

1. The upload returns 200, your code calls `CheckIn` — and the file is still checked out and invisible to everybody else. The network tab shows **no `CheckIn` request at all**. The same call sent by hand returns 200.
2. Uploading with `Overwrite=false` over an existing file that nobody has checked out does not return the usual 400 “already exists”. It returns **423** with `SPFileCheckOutException` and a message saying the file *is not checked out*. Code that maps 423 to “locked” then tells the user that someone has the file open.

## Cause

**The request that never leaves.** `SPHttpClient` fills in a default `Content-Type` for every non-GET request that lacks one, and picks it by the OData version. An empty `OData-Version` header parses as *unknown*, so it throws before sending:

```
Error: ISPHttpClientConfiguration.jsonRequest is enabled, which requires the "OData-Version" header to be 3.0 or 4.0
```

GET requests with the same header work, and JSON writes usually set `Content-Type`, so only the bodyless calls fail: `CheckIn`, `CheckOut`, `UndoCheckOut`, `Publish`, `recycle()`. A `catch { return false; }` around the call hides the message. The header logic is described in [File upload via `/Files/add`](file-upload-406-needs-verbose.md).

**The 423.** With required check-out, SharePoint tests whether you may change the file before it tests the name. A free file fails that test, so the answer is about check-out, not about the collision.

## Fix

```ts
// Bodyless write: say what you send, even when you send nothing.
const post = (url: string) => sp.post(url, SPHttpClient.configurations.v1, {
  headers: {
    'Accept': 'application/json;odata=nometadata',
    'Content-Type': 'application/json;odata=nometadata'
  }
});

// After the upload: is the file still checked out?
const state = await (await sp.get(`${fileApi}?$select=CheckOutType,Level`, SPHttpClient.configurations.v1)).json();
if (state.CheckOutType !== 2) {            // 2 = none, 0 = online, 1 = offline
  // checkintype: 0 = minor version, 1 = major version
  const r = await post(`${fileApi}/CheckIn(comment='',checkintype=${minorVersions ? 0 : 1})`);
  if (!r.ok) { /* tell the user the file stayed checked out */ }
}
```

When the upload with `Overwrite=false` answers 423, read the state of the existing file and decide:

| `GET` on the file | Meaning | What to offer |
|---|---|---|
| 200, `CheckOutType` 2 | plain name collision | overwrite or rename |
| 200, checked out by someone else | a real lock | rename only |
| 404 | not visible to you — possibly never checked in by its author | rename only |

Measured on a library with required check-out, minor versions and content approval:

| Call | File not checked out | File checked out by you |
|---|---|---|
| `AddUsingPath(…,Overwrite=false)` over an existing name | **423** `-2147024738` “is not checked out” | 400 `-2130575257` “already exists” |
| `AddUsingPath(…,Overwrite=true)` | **423** `-2147024738`, same text | 200 |
| `CheckOut()` | 200 | 423 `-2130575306` “is checked out for editing by …” |

The message is localized, the number is not: `-2147024738` means *nobody has it checked out*, `-2130575306` means *somebody does*.

## Notes

- To overwrite in such a library, `CheckOut()` first, then upload with `Overwrite=true`, then `CheckIn`. If the upload fails, call `UndoCheckOut()` — but only for a check-out your code made. A check-out that existed before belongs to the user and may hold their unsaved changes.
- `CheckIn` fails when the library has required columns without a value. That is not an error to retry: the file stays checked out, and the user has to fill the columns in.
- A test double that accepts any headers will happily “send” the request that the real client refuses. Make the double throw for a write without `Content-Type` when `OData-Version` is neither 3.0 nor 4.0.
