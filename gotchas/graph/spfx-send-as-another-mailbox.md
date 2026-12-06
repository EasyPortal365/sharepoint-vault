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

Upload the `.sppkg`, then approve the pending request in *SharePoint admin center › Advanced › API access* (or `Approve-PnPTenantServicePrincipalPermissionRequest`). The grant goes to the shared *SharePoint Online Client Extensibility Web Application Principal*, so every SPFx solution and script in the tenant can use it, and removing your solution does not revoke it — treat it as a tenant-wide decision.

**2. Exchange right (Exchange admin, per mailbox and per user).**

```powershell
# recipients see only the mailbox
Add-RecipientPermission -Identity colleague@contoso.com -Trustee sender@contoso.com -AccessRights SendAs
# optional: also keep a copy in the colleague's Sent Items
Set-Mailbox colleague@contoso.com -MessageCopyForSentAsEnabled $true
# (for Send on Behalf the switch is -MessageCopyForSendOnBehalfEnabled)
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
- Exchange is the security boundary. Any "who may send as whom" rule inside your app is only UI: whoever holds Send As can do the same from Outlook, and without Send As / Send on Behalf the request fails with `ErrorSendAsDenied` regardless of what your app allows. Say so in the settings screen instead of presenting the app rule as access control.
- Keep your own audit trail ("sent as X, started by Y") in your data — the recipient's copy won't carry it.

## Related trap: images in the signature

Store the signature logo as `data:image/...;base64` if you like, but send it as an **inline attachment** (`@odata.type: '#microsoft.graph.fileAttachment'`, `isInline: true`, `contentId`) referenced as `cid:` in the HTML — the same way Outlook itself embeds signature images (`image001.png` attachments). Keep the image small: it travels with every message (a 2x-resolution logo at ~20 kB is plenty).

## Sources

- [Send Outlook messages from another user](https://learn.microsoft.com/graph/outlook-send-mail-from-other-user) — Mail.Send.Shared, `from`, Sent Items behaviour, `ErrorSendAsDenied`
- [Connect to Entra ID-secured APIs in SPFx — considerations](https://learn.microsoft.com/sharepoint/dev/spfx/use-aadhttpclient#considerations) — grants are tenant-wide and survive solution removal
- [Automatically save sent items in delegator's mailbox](https://learn.microsoft.com/exchange/recipients-in-exchange-online/manage-user-mailboxes/automatically-save-sent-items-in-delegator-s-mailbox) — `MessageCopyForSentAsEnabled`
- [Shared mailboxes in Exchange Online — permissions](https://learn.microsoft.com/exchange/collaboration-exo/shared-mailboxes#which-permissions-should-you-use) — Send As vs Send on Behalf
