---
title: The user's Outlook signature isn't in Microsoft Graph — take it from Sent Items and send its images as inline attachments
short-title: Outlook signature isn't in Graph
summary: "No Graph endpoint for signatures; harvest it from Sent Items, turn `cid:` images into inline `fileAttachment`s"
tags: [graph, outlook, mail-send, signature, inline-images, spfx]
applies-to: Microsoft Graph v1.0 (Mail.Read, Mail.Send, delegated), Outlook on the web, classic Outlook for Windows
last-reviewed: 2026-12-02
---

# The user's Outlook signature isn't in Microsoft Graph

> **Bottom line.** A web part or SPA that sends mail through `/me/sendMail` gets **no signature** — Outlook adds it in the client while you compose, and Graph exposes no signature property or endpoint (`mailboxSettings` has none). The only signature-aware API is the admin-side `Get/Set-MailboxMessageConfiguration -SignatureHtml` in Exchange Online PowerShell, which a browser app with a user token can't call. Two paths work: let the user **paste** the signature, or **harvest it from a message in Sent Items**. Either way, send its images as **inline attachments** (`isInline` + `contentId`, `<img src="cid:…">`) — a `data:` image in the body is not shown by Gmail and only partly by Outlook.
>
> **Ve zkratce.** Web part nebo SPA, která posílá poštu přes `/me/sendMail`, **podpis nedostane** – Outlook ho přidává v klientovi při psaní a Graph žádnou vlastnost ani endpoint pro podpisy nemá (`mailboxSettings` ho neobsahuje). Podpis zná jen správcovský `Get/Set-MailboxMessageConfiguration -SignatureHtml` v Exchange Online PowerShellu, který appka v prohlížeči s tokenem uživatele nezavolá. Fungují dvě cesty: uživatel podpis **vloží**, nebo ho appka **převezme z odeslané zprávy**. V obou případech posílejte obrázky podpisu jako **vložené přílohy** (`isInline` + `contentId`, `<img src="cid:…">`) – obrázek `data:` v těle Gmail nezobrazí a Outlook jen částečně.

## Symptom

You add "send from the app" to a CRM-style web part. Users immediately ask why the email has no signature, and whether the app can "just load it from Outlook". There is nothing to load: [`mailboxSettings`](https://learn.microsoft.com/graph/api/resources/mailboxsettings) covers time zone, working hours, automatic replies and language — not signatures. Drafts created with `POST /me/messages` don't get one either; the signature is inserted by the Outlook client when a person composes there.

## Harvest the signature from Sent Items

With delegated `Mail.Read`, read a few recent sent messages in HTML:

```http
GET /me/mailFolders/SentItems/messages?$top=15&$select=id,subject,sentDateTime,body&$orderby=sentDateTime desc
Prefer: outlook.body-content-type="html"
```

The markers to look for:

| Sent from | Marker in the HTML body |
|---|---|
| Outlook on the web (new message) | `<div id="Signature">…</div>` |
| Outlook on the web (reply) | `<div id="x_Signature">…</div>` |
| Classic Outlook for Windows | `<a name="_MailAutoSig">` at the start; the signature runs until the quoted-reply separator (the `border-top` div before `From:`) |

No marker → don't guess; skip the message. Offer the user the distinct candidates and let them pick one.

Images in a sent signature are `cid:` references. Get their bytes from the message's attachments and turn them into `data:` URIs for storage and preview:

```http
GET /me/messages/{id}/attachments
```

Match `<img src="cid:X">` to the `fileAttachment` whose `contentId` is `X` (some clients wrap it as `<X>` — strip the angle brackets) and use its `contentType` + `contentBytes`.

## Pasting from Outlook: three things to clean up

- **Sanitize** the pasted HTML (no scripts, event handlers or `javascript:` links), but keep `<table>`, inline `style` and `<img>` — signatures are table layouts.
- **Images the recipient can't see** — `file:///…clip_image001.png`, `cid:` without bytes, or a URL behind sign-in (an Outlook on the web attachment URL, a SharePoint or OneDrive link) — should be flagged in the editor so the user replaces them from a file, rather than sent broken.
- **Stick to PNG, JPEG and GIF** for signature images — the formats Microsoft recommends for inline images because rendering depends on the recipient's client ([Azure Communication Services guidance](https://learn.microsoft.com/azure/communication-services/quickstarts/email/send-email-advanced/send-email-with-inline-attachments)).

## Sending: `data:` images become inline attachments

Gmail does not display `data:` (base64) images and Outlook supports them only partly ([caniemail](https://www.caniemail.com/features/image-base64/)). At send time, rewrite each `data:` image to a `cid:` reference and attach the bytes as an inline [`fileAttachment`](https://learn.microsoft.com/graph/api/resources/fileattachment):

```js
// body: <img src="cid:sig-1">
const attachment = {
  '@odata.type': '#microsoft.graph.fileAttachment',
  name: 'signature-1.png',
  contentType: 'image/png',
  contentBytes: base64,          // without the "data:image/png;base64," prefix
  isInline: true,
  contentId: 'sig-1'
};
```

Keep an eye on size: the attachments travel inside the `sendMail` request, so a 2 MB logo in every message adds up fast — cap the signature's images (we use 400 kB).

## Related behaviour worth knowing

- **`mailto:` links** open the user's mail client, which adds its own signature — don't append yours, or it appears twice.
- **Plain-text mail plus an HTML signature** has to be sent as HTML: escape the text, turn line breaks into `<br>`, then append the signature.
- If you store several signatures per user, store the default too and preselect it on every send, with a "no signature" choice.

## References

- [mailboxSettings resource type](https://learn.microsoft.com/graph/api/resources/mailboxsettings) — no signature property
- [fileAttachment resource type](https://learn.microsoft.com/graph/api/resources/fileattachment) — `isInline`, `contentId`
- [Set-MailboxMessageConfiguration](https://learn.microsoft.com/powershell/module/exchangepowershell/set-mailboxmessageconfiguration) — `-SignatureHtml`, admin-side, Outlook on the web
- [caniemail: base64 images](https://www.caniemail.com/features/image-base64/)
