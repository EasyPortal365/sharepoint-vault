---
title: "A link to an .md file opens the split source editor; link to embed.aspx for a clean reading view"
short-title: "Links to `.md` files open the split editor, not a reading view"
summary: SharePoint renders Markdown natively, but a plain file link shows source and preview side by side; embed.aspx with UniqueId shows only the rendered text
tags: [files, markdown, libraries, view-formatting]
applies-to: SharePoint Online
last-reviewed: 2026-12-22
---

# A link to an `.md` file opens the split source editor

> **Bottom line.** SharePoint Online renders Markdown in the browser, but for someone who can edit the file a normal link opens *source on the left, preview on the right*. If your readers should just read, link to `/_layouts/15/embed.aspx?UniqueId=<file GUID>` instead.
>
> **Ve zkratce.** SharePoint Online umí Markdown v prohlížeči vykreslit, ale tomu, kdo smí soubor upravovat, běžný odkaz otevře *vlevo zdroj, vpravo náhled*. Když mají lidé jen číst, odkazuj na `/_layouts/15/embed.aspx?UniqueId=<GUID souboru>`.

## Symptom

You publish documentation as `.md` files in a library and link to them from a page or a formatted list. Business readers click the link and land in something that looks like a code editor.

## Cause

The built-in Markdown viewer/editor ([announced as MC1261592](https://mc.merill.net/message/MC1261592), rolled out from April 2026) has three modes: *Edit only*, *Split view* and *Preview only*. Split view is what a user with edit permission gets first, both with `?web=1` and with the library's `AllItems.aspx?id=…` link.

## Fix

Get the file's `UniqueId` and build the reading link from it:

```
GET https://contoso.sharepoint.com/sites/kb/_api/web/GetFileByServerRelativeUrl('/sites/kb/Docs/intro.md')?$select=UniqueId

https://contoso.sharepoint.com/sites/kb/_layouts/15/embed.aspx?UniqueId=<UniqueId>
```

That page shows only the rendered document: no toolbar, no source pane. The ID [stays the same when you overwrite the file](../rest-api/sharing-links-survive-rename-not-reupload.md) with a new version, so the link can be stored in a text column and used as an `href` in view formatting.

## Notes

- Rendered correctly in our test: headings, tables, block quotes, lists, fenced code with box-drawing characters, bold.
- Relative links between files in the same folder (`[Next](next.md)`) work. The target opens in a new tab in the regular viewer, not in the reading view.
- We observed the `embed.aspx?UniqueId=` form in use; we did not find it documented as a supported link format, so keep the links easy to regenerate.
- Strip YAML front matter before publishing if readers should not see it; we did, so we did not test how it renders.
- In the regular viewer (not in `embed.aspx`) users can select text and add a comment.
- Tested on one tenant in December 2026 with an account that can edit the library. What a read-only visitor gets from the plain link was not tested.
