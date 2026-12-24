---
title: Taking over files with no checked-in version needs Manage Lists and Override List Behaviors together — Edit is not enough
short-title: Never-checked-in files need two permissions to take over
summary: "The library page 'Manage files which have no checked in version' answers Access Denied to Edit and to Contribute plus Override List Behaviors; it opens only with Manage Lists and Override List Behaviors together, and until somebody takes the file over, REST shows other people an empty folder and a 404"
tags: [permissions, libraries, check-out, roles, least-privilege]
applies-to: SharePoint Online — document libraries with Require Check Out turned on
last-reviewed: 2026-12-24
---

# Taking over files with no checked-in version needs Manage Lists and Override List Behaviors together — Edit is not enough

> **Bottom line.** In a library that requires check-out, a file that was uploaded and never checked in is invisible to everyone except the person who uploaded it. The way out is **Library settings → Manage files which have no checked in version → Take Ownership of Selection**. That page opens only for somebody who has **both** Manage Lists and Override List Behaviors on the library. Edit has only the first, so it gets Access Denied. Full Control and Design carry both. After the takeover the file is checked out to the new owner, who still has to **check it in**.
>
> **Ve zkratce.** V knihovně s povinnou rezervací je soubor, který někdo nahrál a nikdy nevrátil se změnami, neviditelný pro všechny kromě toho, kdo ho nahrál. Cesta ven je v nastavení knihovny stránka **Rezervované soubory** (anglicky Manage files which have no checked in version) a na ní **Převzít vlastnictví výběru**. Stránka se otevře jen tomu, kdo má na knihovně **zároveň** právo spravovat seznamy a právo přepsat chování seznamu (Override List Behaviors). Úroveň Úpravy má jen to první, takže skončí na odepřeném přístupu. Úplné řízení a Návrh mají obojí. Po převzetí je soubor rezervovaný na nového vlastníka a ten ho ještě musí **vrátit se změnami**.

## Symptom

Somebody says they uploaded a file last month. Nobody else can find it: not in the library, not in search, not by its address. A colleague with Edit goes to take the file over and gets **Access Denied** on the settings page, although Edit includes Manage Lists.

## Measured (SharePoint Online, 2026-12-24)

A library with `ForceCheckout = true` and unique permissions. An administrator uploaded the files and did not check them in. An ordinary account was then given one level after another on the library:

| Level on the library | "Manage files which have no checked in version" | Files in the folder over REST | The file by its address over REST |
|---|---|---|---|
| Edit | Access Denied | empty list, HTTP 200 | 404 |
| Custom: Contribute + Override List Behaviors | Access Denied | empty list, HTTP 200 | 404 |
| Custom: Edit + Override List Behaviors | **opens, lists the files** | empty list, HTTP 200 | 404 |

Then, with the last level:

1. **Take Ownership of Selection** asks for confirmation and moves the check-out to the person who clicked. The file now shows up for them over REST, still checked out.
2. `CheckIn` returned 200 and the file was no longer checked out (`CheckOutType` 2). From then on it is a normal file, and the library's permissions decide who sees it.

We did not test Design. [Microsoft's table of permission levels](https://learn.microsoft.com/sharepoint/understanding-permission-levels) lists both permissions for it.

## Two names for one permission

Microsoft's table calls it **Override Check-Out**, the permission level page calls it **Override List Behaviors**, and the API calls it `CancelCheckout` (Low bit `0x100`). It is the same permission.

## What to do

- **Let an owner do it.** Full Control has both permissions, and takeovers are rare.
- **If a team has to do it regularly**, give it a custom level: Edit plus Override List Behaviors, on that library only. The same bit lets the team [edit items other people created](editing-others-items-needs-override-list-behaviors.md) on lists with item-level security, so don't assign it to the whole site without a reason.
- **Finish the job.** A file you took over but did not check in is still hidden from the others, only now it is hidden behind you.
- **Don't trust an empty list from a script.** REST answered HTTP 200 with no files even to an account that could see them on the settings page. For an inventory, CSOM has a separate call, [`List.GetCheckedOutFiles()`](https://learn.microsoft.com/dotnet/api/microsoft.sharepoint.client.list.getcheckedoutfiles?view=sharepoint-csom). We have not measured which permissions it needs.
- **Remove the cause.** If nobody needs mandatory check-out, turn off **Require Check Out** in the library's versioning settings.

## See also

- [Get-CheckedOutFilesReport.ps1](../../scripts/lists-and-libraries/Get-CheckedOutFilesReport.ps1) — a report of checked-out files; read its known limits first
- [Editing others' items needs Override List Behaviors](editing-others-items-needs-override-list-behaviors.md)
