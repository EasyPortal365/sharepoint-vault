---
title: A mail outbox processed in the browser needs a claim per item, and a missing permission is not a failed send
short-title: Client-side outbox needs a claim per item
summary: "A time-limited lock does not stop two open tabs from sending one queued e-mail twice; claim each item with `IF-MATCH`, and leave it queued when Graph refuses the sender's rights"
tags: [rest-api, graph, send-mail, concurrency, etag, shared-mailbox, spfx]
applies-to: SharePoint Online REST, Microsoft Graph v1.0 (delegated Mail.Send.Shared), SPFx apps without a server component
last-reviewed: 2026-12-24
---

# A client-side outbox needs a claim per item

> **Bottom line.** When queued e-mails live in a SharePoint list and are sent by whichever browser has the app open, a global lock with a time-to-live is not enough: a send that outlives the lock lets a second tab send the same item. Claim every item with an `IF-MATCH` update right before sending. And separate "this user may not send from the mailbox" from "the send failed": the first must leave the item in the queue for someone who may.
>
> **Ve zkratce.** Když frontu e-mailů odesílá prohlížeč toho, kdo má aplikaci otevřenou, časově omezený zámek nestačí. Každou položku před odesláním zaberte zápisem s `IF-MATCH`. Chybějící právo ke schránce není selhání odeslání: položka má zůstat ve frontě pro toho, kdo právo má.

## Symptom

- A recipient occasionally gets the same reply twice, typically with larger attachments or on a slow connection.
- Replies end up as "failed" although nothing is wrong with them. The common factor is a colleague without Send As on the shared mailbox who had the app open.

## Cause

1. The lock expires while the first tab is still uploading attachments. The second tab takes the lock, reads the queue, and the item is still "pending".
2. The processing loop catches every error the same way and marks the item as failed, so the first tab without permissions takes the message out of the queue for everybody.

## Fix

**Claim before sending.** Read the item fresh, then write a timestamp with the ETag you just read. Only one tab gets a success; the other gets 412.

```ts
const row = await getItem(id);                       // bypass the browser cache
if (row.Status !== 'Pending') return 'taken';
if (row.ClaimedAt && age(row.ClaimedAt) < 10 * 60000) return 'taken';
if (row.ClaimedAt) return 'unfinished';              // see below
const res = await merge(id, { ClaimedAt: new Date().toISOString() }, { 'IF-MATCH': row['@odata.etag'] });
return res.status === 412 ? 'taken' : 'mine';
```

**Do not resend an unfinished claim.** If the tab was closed mid-send you cannot tell whether the message left. Mark it for a human to check Sent Items instead of sending it again. The same goes for an ambiguous answer (timeout, 5xx) from `/send`: do not fall back to `/sendMail`.

**Classify the error before touching the status.**

| Graph answer | Meaning | Item |
|---|---|---|
| 403 `ErrorSendAsDenied`, `ErrorAccessDenied` | the user lacks Send As / Full Access | release the claim, keep it queued |
| 404 `ErrorItemNotFound` on the shared mailbox | the user lacks Full Access ([details](../graph/shared-mailbox-without-fullaccess-returns-404-inbox-not-found.md)) | release the claim, keep it queued |
| 403 `ErrorMessageSubmissionBlocked`, 400 invalid recipient | the send itself was refused | mark as failed |

Show the team that something is waiting and for which mailbox, otherwise a queue nobody may send stays silent. Remember the refusal for a few minutes so that the tab does not retry every item on every poll.

## Verify

- Two tabs started at the same moment over one queued item: exactly one send.
- The user without Send As runs the loop: the item is still pending and unclaimed. The next user with the permission sends it.
- The behaviour above is covered by unit tests against a fake list with ETags and a fake Graph; the exact error codes per tenant setup should be confirmed on your own mailbox.
