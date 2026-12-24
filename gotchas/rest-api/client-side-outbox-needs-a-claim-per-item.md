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

Both were found by reading the code and reproduced in unit tests, not reported from production:

- A recipient can get the same reply twice when sending takes longer than the lock lives, for example with larger attachments.
- A reply ends up as "failed" although nothing is wrong with it, because a colleague without rights on the shared mailbox had the app open.

## Cause

1. The lock expires while the first tab is still uploading attachments. The second tab takes the lock, reads the queue, and the item is still "pending".
2. The processing loop catches every error the same way and marks the item as failed, so the first tab without permissions takes the message out of the queue for everybody.

## Fix

**Claim before sending.** Read the item fresh, then write a timestamp with the ETag you just read. Only one tab gets a success; the other gets 412 [1].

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
| 403 `ErrorSendAsDenied` [2] | the user has neither Send As nor Send on Behalf | release the claim, keep it queued |
| `ErrorAccessDenied` [3] | the account lacks the rights for the action | release the claim, keep it queued |
| 404 `ErrorItemNotFound` on the shared mailbox | the user lacks Full Access ([measured when reading the inbox](../graph/shared-mailbox-without-fullaccess-returns-404-inbox-not-found.md), assumed for sending) | release the claim, keep it queued |
| `ErrorInvalidRecipients`, `ErrorSubmissionQuotaExceeded` [3] | the send itself was refused | mark as failed |

Sending through `/users/{shared}/…` needs Full Access in addition to Send As or Send on Behalf [2]. The codes marked [3] are documented for Exchange Web Services; check which HTTP status Graph pairs them with in your tenant, and decide by the code rather than by the status alone.

Show the team that something is waiting and for which mailbox, otherwise a queue nobody may send stays silent. Remember the refusal for a few minutes so that the tab does not retry every item on every poll.

## Verify

- Two tabs started at the same moment over one queued item: exactly one send.
- The user without rights on the mailbox runs the loop: the item is still pending and unclaimed. The next user with the permission sends it.
- The behaviour above is covered by unit tests against a fake list with ETags and a fake Graph; it has not been run against a live mailbox yet.

## Sources

1. [Working with lists and list items with REST – ETag values](https://learn.microsoft.com/sharepoint/dev/sp-add-ins/working-with-lists-and-list-items-with-rest)
2. [Send Outlook messages from another user](https://learn.microsoft.com/graph/outlook-send-mail-from-other-user)
3. [Exchange Web Services ResponseCode](https://learn.microsoft.com/exchange/client-developer/web-service-reference/responsecode)
