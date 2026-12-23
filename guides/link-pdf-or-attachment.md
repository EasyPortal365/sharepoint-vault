---
title: Link, PDF or attachment – how to send a document from SharePoint
short-title: Link, PDF or attachment
summary: Send a link while people still work on the document, a PDF when it is finished, and an attachment only when the recipient needs their own editable copy – with what each one does to access, versions and hidden content, and what to check before you send it
tags: [sharing, links, pdf, outlook, attachments, guide]
applies-to: SharePoint Online, OneDrive, Outlook, Word, Excel and PowerPoint
last-reviewed: 2026-12-23
---

# Link, PDF or attachment – how to send a document from SharePoint

> **Bottom line.** Decide by what should happen to the document next. If people still work on it, send a **link**: there is one file, and everyone who can open it gets the latest version they are allowed to see. If it is finished and only needs to be read, send a **PDF**: the layout stays, and because it is a separate file, later edits to the original don't change it. If the recipient should edit a copy of their own, send an **attachment**, and expect two files from then on. Before you send a link, check who it works for, because by default it may grant no access at all.
>
> **Ve zkratce.** Rozhodujte podle toho, co se má s dokumentem dít dál. Když se na něm ještě pracuje, pošlete **odkaz**: soubor je jeden a každý, kdo ho může otevřít, dostane nejnovější verzi, kterou smí vidět. Když je hotový a má se jen číst, pošlete **PDF**: rozvržení zůstane, a protože je to samostatný soubor, pozdější úpravy originálu ho nezmění. Když má příjemce upravovat vlastní kopii, pošlete **přílohu** a počítejte s tím, že od té chvíle jsou soubory dva. Než odkaz pošlete, zkontrolujte, pro koho platí, protože ve výchozím stavu nemusí dávat žádný přístup.

## The short version

| | Link | PDF | Attachment |
|---|---|---|---|
| Use it when | you still work on it together | it is finished and will be read | they need their own editable copy |
| Number of files | one | the original and a snapshot | one more for every recipient |
| Later edits | in the same file (drafts: once published) | not in the PDF, you export a new one | not in the copy, and theirs don't come back |
| Who can open it | whoever the link or their permissions allow | anyone who has the file, unless it is encrypted | anyone who has the file, unless it is encrypted |
| Can you take it back | yes, if you remove every way they have access; downloaded copies stay | don't count on it | don't count on it |
| Check first | who the link works for | tracked changes and properties | comments, tracked changes, hidden data |

A PDF doesn't have to travel as an attachment. If you want a finished document whose access you can still remove, save the PDF to a library and send a link to it. Copies people have already downloaded stay with them.

## Link: you still work on it together

A link sends people to the one file in the library. Whether they can open it depends on who the link works for:

- **Only people added.** The link works for people who already have access and [grants no additional access](https://learn.microsoft.com/sharepoint/shareable-links-anyone-specific-people-organization#hero-link-audience-scope). Microsoft calls this the usual starting point, although a site or a parent folder can have a different default.
- **People in your organization.** Works for signed-in members of your directory, also when somebody forwards it. It doesn't work for guests.
- **Anyone.** Works without signing in, for whoever gets the link. You can use it only where the organization's and the site's sharing settings allow it.
- **Specific people**, an additional link in the sharing dialog. Recipients have to prove they are the person you named, and forwarding the link doesn't let anyone else in. This is the safer choice for one client.

What to check before you send it:

1. Open **Share** and look at **File link settings**. For someone who has no access yet, either use **Add people** or change who the link works for.
2. Choose **Can view** if they should only read. The highest permission wins, so somebody who can already edit the file keeps that right even through a view link.
3. If you attach the file as a link in Outlook, look at its permissions there. Microsoft says that in new and classic Outlook, in a business environment, [everyone in your organization can edit the linked file by default](https://support.microsoft.com/en-us/outlook/mail/add-pictures-or-attach-files-to-emails-in-outlook).

If the library keeps [draft (minor) versions](https://support.microsoft.com/en-us/sharepoint/lists/documents-and-library/how-versioning-works-in-lists-and-libraries), people who can only read may see just the last published version. Changes in a [checked-out file](https://support.microsoft.com/en-us/sharepoint/documents-and-library/check-out-check-in-or-discard-changes-to-files-in-a-sharepoint-library) stay hidden from others until you check it in.

The link survived a rename and a new version of the same file. It broke when we deleted the file and uploaded a new one under another name: [what we measured](../gotchas/rest-api/sharing-links-survive-rename-not-reupload.md). We didn't measure a new upload under the same name, or a move to another folder, library or site, so try the link after any of these.

## PDF: it is finished

A PDF fits a proposal, a signed-off procedure or minutes: something the other side only reads. It looks the same on most computers, and it doesn't change when you edit the original.

- **It is not a lock.** Microsoft says it plainly: [sharing something as a PDF "is not sufficient to guarantee the recipient can't edit the file"](https://support.microsoft.com/en-us/office/collab-files/save-or-convert-to-pdf-or-xps-in-office-desktop-apps).
- **Fonts are the exception to the layout.** If a font can't be embedded, the reader may substitute another one. Word's PDF options have **Bitmap text when fonts may not be embedded** for that.
- **Tracked changes can get in.** In the PDF options of Word for Windows, **Document showing markup** prints them into the file, **Document** doesn't. Open the PDF before you send it.
- **Properties can get in.** The same dialog has a **Document properties** check box.
- **Put a date or a version in the file name.** The PDF doesn't update when you change the original, so the name should say which version it is.

## Attachment: they need their own copy

An attachment fits a form to fill in, a template, or a contract draft the other side edits in their own system. Each recipient gets a separate copy, and [their changes aren't synchronized](https://support.microsoft.com/en-us/outlook/mail/add-pictures-or-attach-files-to-emails-in-outlook) with the file in SharePoint. If you want the changes back, somebody has to merge them.

- **Clean it first.** An Office file can carry comments, tracked changes, author names and hidden rows or sheets. Run the [Document Inspector](https://support.microsoft.com/en-us/office/collab-files/remove-hidden-data-and-personal-information-by-inspecting-documents-presentations-or-workbooks) on a copy, because some of what it removes can't be brought back.
- **Watch the size.** The default limit for sending in Exchange Online is [35 MB for the whole message](https://learn.microsoft.com/exchange/mail-flow-best-practices/message-size-limits-exchange-online), and encoding can make an attachment about 33 percent bigger. A file of roughly 26 MB can therefore already reach the default limit, especially from Outlook on the web. Your administrator can set a different limit, up to 150 MB, and the recipient's mail system can have a lower one.
- **Say which file is the master.** One sentence in the e-mail is enough: "Please edit this copy and send it back, I'll merge it."

## When you are not sure

Start with a link. If you are allowed to manage sharing for the file, you can still change who its main link works for, and Microsoft says that change [also applies to links you already sent](https://learn.microsoft.com/sharepoint/shareable-links-anyone-specific-people-organization#link-permissions-and-changes-to-access). Additional links, such as **Specific people**, have their own settings, so change or remove them separately.

Don't count on getting a PDF or an attachment back. [Message recall](https://learn.microsoft.com/exchange/mail-flow-best-practices/work-with-cloud-based-message-recall) works inside your organization, or with a partner tenant that has allowed it, not for a client on another mail system.

## What this is based on

The behavior of links, PDF export and attachments comes from the Microsoft pages linked above, read on 2026-12-23. That a PDF doesn't follow later edits is our conclusion from it being a separate file. The rename and re-upload results are our own measurement. Which option to choose when is our recommendation.

## See also

- [Sharing links survive overwrite and rename, but not "recycle and upload again"](../gotchas/rest-api/sharing-links-survive-rename-not-reupload.md)
- [A Contribute member can open a protected library to the whole company with a sharing link](../gotchas/permissions/contribute-sharing-link-bypasses-broken-inheritance.md)
