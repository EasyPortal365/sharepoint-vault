---
title: Watching a mailbox with the latest N messages loses mail between checks
summary: "`$top=50&$orderby=receivedDateTime desc` silently loses mail between checks; read ascending from the last checkpoint, page with `nextLink`, and move the checkpoint only as far as you actually read"
tags: [graph, mail, polling, odata, paging, spfx]
applies-to: Microsoft Graph v1.0, delegated Mail.Read / Mail.ReadWrite, /me/messages
last-reviewed: 2026-12-25
---

# Watching a mailbox with the latest N messages loses mail between checks

> **Bottom line.** A client-side "tell me when an email from X arrives" check that reads the newest 50 messages and filters them locally drops every match that slid past position 50 since the last run — without an error. Query from the last checkpoint instead (`$filter=receivedDateTime ge …`, `$orderby=receivedDateTime asc`), follow `@odata.nextLink`, and advance the checkpoint only to the last message you really processed.
>
> **Ve zkratce.** Kontrola „dej vědět, když přijde e-mail od X“, která přečte 50 nejnovějších zpráv a filtruje je u klienta, tiše ztratí každý nález, který se od minula odsunul za padesáté místo. Čti od posledního kontrolního bodu (`$filter=receivedDateTime ge …`, `$orderby=receivedDateTime asc`), pokračuj přes `@odata.nextLink` a kontrolní bod posuň jen po poslední opravdu zpracovanou zprávu.

## Symptom

The watcher works in testing and on quiet mailboxes. In a busy one, or after the page was closed over a weekend, some matching messages are never reported. Nothing fails: the request returns 200 and 50 items.

The mirror image also happens: the same message is reported twice when the solution is open in two windows.

## Cause

- `$top=N` with `receivedDateTime desc` answers "what is newest", not "what is new since T". Any message older than the N-th is invisible, and the code then stores "checked until now".
- The start of the window is often taken from state loaded with the page, which can be hours old, so a second window repeats a period the first one already covered.

## Fix

```http
GET /me/messages
  ?$select=id,subject,from,receivedDateTime,parentFolderId
  &$filter=receivedDateTime ge 2026-12-25T07:00:00Z
  &$orderby=receivedDateTime asc
  &$top=200
```

1. **Ascending, from the checkpoint.** If you hit your own page limit, you know exactly where you stopped; with descending order the gap is at the old end and you cannot express it as a single checkpoint.
2. **Follow `@odata.nextLink`** up to a cap you choose, then store the time of the last message read, not "now". Go back one second: the last page may have cut through messages with the same timestamp.
3. **If more messages match than you can process in one run**, keep the oldest ones, move the checkpoint just before the first one you left out, and tell the user how many are waiting.
4. **End an automatic window a minute before "now".** `receivedDateTime` has whole-second precision and a message delivered during the check may not be in the result yet. Do not do this for a run the user started by hand — they are usually waiting for the message they have just sent.
5. **Read the checkpoint fresh** when you claim the run (with an ETag, so that two windows cannot both claim it).
6. **Cap the catch-up period, but never below the rhythm of the check.** A weekly check with a three-day cap only ever sees the end of the week.

`/me/messages` spans all folders, including Sent Items, Drafts and Deleted Items; exclude those by `parentFolderId`.

## Notes

- When you combine `$filter` and `$orderby` on messages, the properties in `$orderby` must also appear in `$filter`, in the same order and first. Filtering and sorting only by `receivedDateTime` satisfies that. See [List messages](https://learn.microsoft.com/en-us/graph/api/user-list-messages).
- If you run server-side, [delta query](https://learn.microsoft.com/en-us/graph/delta-query-messages) (it tracks one folder at a time) or change notifications are a better fit. The approach above is for solutions that only run while a page is open.
