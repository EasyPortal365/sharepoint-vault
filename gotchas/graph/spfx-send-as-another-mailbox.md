---
title: Sending mail "as" another mailbox from SPFx — three separate switches, and where the copy lands
short-title: SPFx send-as another mailbox
summary: "`/me/sendMail` with `from` needs Mail.Send.Shared + Exchange Send As; the copy lands in the signed-in user's Sent Items"
tags: [graph, spfx, mail-send, exchange-online, permissions, send-as]
applies-to: SharePoint Framework (AadHttpClient / MSGraphClientV3), Microsoft Graph delegated permissions, Exchange Online
last-reviewed: 2026-12-06
---

# Sending mail "as" another mailbox from SPFx

> **Bottom line.** To let an SPFx web part send an e-mail that arrives *from a colleague's mailbox* (a campaign written for a sales rep, a shared `info@`), you need three independent things: the **delegated Graph permission `Mail.Send.Shared`** requested in `package-solution.json` and approved in *SharePoint admin center › API access*, the **Exchange right Send As** (or Send on Behalf) for the signed-in user on that mailbox, and **`message.from`** set in the `/me/sendMail` body. `Mail.Send` alone is not enough. The copy of the sent message lands in the **signed-in user's** Sent Items, not the mailbox you sent as.
>
> **Ve zkratce.** Aby SPFx web part odeslal e-mail, který dorazí *ze schránky kolegy* (kampaň psaná za obchodnici, sdílené `info@`), potřebujete tři nezávislé věci: **delegované oprávnění Graph `Mail.Send.Shared`** v `package-solution.json` schválené v *Centru pro správu SharePointu › API access*, **právo Exchange Odeslat jako** (nebo Odeslat jménem) pro přihlášeného uživatele na té schránce, a **`message.from`** v těle `/me/sendMail`. Samotné `Mail.Send` nestačí. Kopie odeslané zprávy skončí v Odeslané poště **přihlášeného uživatele**, ne schránky, za kterou se posílalo.

## The three switches

**1. Graph permission (tenant admin, once per package).** Add it next to `Mail.Send`:

```json
"webApiPermissionRequests": [
  { "resource": "Microsoft Graph", "scope": "Mail.Send" },
  { "resource": "Microsoft Graph", "scope": "Mail.Send.Shared" }
]
```

Upload the `.sppkg`, then approve the pending request in *SharePoint admin center › Advanced › API access* (or `Approve-PnPTenantServicePrincipalPermissionRequest`). The grant goes to the shared *SharePoint Online Web Client Extensibility* principal, so every SPFx solution in the tenant gets it — treat it as a tenant-wide decision.

**2. Exchange right (Exchange admin, per mailbox and per user).**

```powershell
# recipients see only the mailbox
Add-RecipientPermission -Identity colleague@contoso.com -Trustee sender@contoso.com -AccessRights SendAs
# optional: also keep a copy in the colleague's Sent Items
Set-Mailbox colleague@contoso.com -MessageCopyForSentAsEnabled $true
```

Send on Behalf (`Set-Mailbox -GrantSendOnBehalfTo`) also works, but recipients see "sender on behalf of colleague".

**3. The request.**

```ts
await graphClient.api('/me/sendMail').post({
  message: {
    subject, body: { contentType: 'HTML', content: html },
    toRecipients: [{ emailAddress: { address: to } }],
    from: { emailAddress: { address: 'colleague@contoso.com', name: 'Colleague Name' } }
  },
  saveToSentItems: true
});
```

## What you actually get

- The recipient sees `From: Colleague Name` only — nothing reveals who clicked Send (with Send As).
- The sent copy is in the **signed-in user's** Sent Items, with the colleague shown as sender. If the colleague should see it too, enable `MessageCopyForSentAsEnabled` on their mailbox.
- Exchange is the security boundary. Any "who may send as whom" rule inside your app is only UI: whoever holds Send As can do the same from Outlook, and without it Exchange refuses the send regardless of what your app allows (documented behaviour; the exact error text was not reproduced for this article). Say so in the settings screen instead of presenting the app rule as access control.
- Keep your own audit trail ("sent as X, started by Y") in your data — the recipient's copy won't carry it.

## Related trap: images in the signature

If the mailbox signature contains `data:image/...;base64` images, convert them to **inline attachments** (`@odata.type: '#microsoft.graph.fileAttachment'`, `isInline: true`, `contentId`) and reference them as `cid:` in the HTML. Outlook and Gmail don't render `data:` URIs in received mail. Keep the image small — it travels with every message (a 2x-resolution logo at ~20 kB is plenty).
