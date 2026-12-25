---
title: Polling a mailbox with a "read up to" timestamp — failed attachments get lost and a busy day stalls the loop
short-title: Mailbox polling watermark loses failures and stalls
summary: "`receivedDateTime ge` + `$top` + an overlap window: count only new work, follow nextLink, never move the mark past a failed message"
tags: [graph, mail, polling, paging, watermark, spfx]
applies-to: Microsoft Graph v1.0 /users/{id}/mailFolders/{id}/messages (delegated Mail.Read.Shared); any timestamp-based polling
last-reviewed: 2026-12-25
---

# Polling a mailbox with a "read up to" timestamp

> **Bottom line.** A common intake loop stores "last run", reads `receivedDateTime ge (lastRun − 24 h)` with `$top=25` and skips what it already has. Two silent failures follow. A message whose attachment failed is lost, because the mark moves on and the overlap runs out. And once more than 25 messages arrive within the overlap, a run spends its whole limit on finished ones: if a cut-off run moves the mark only to the last message it read, every next run reads the same 25; if it moves the mark to "now", the rest drops out of the window. Count only **new** work against the limit, follow `@odata.nextLink`, and never move the mark past the oldest failed message.
>
> **Ve zkratce.** Obvyklá smyčka si pamatuje „poslední běh“, čte `receivedDateTime ge (poslední běh − 24 h)` s `$top=25` a přeskakuje, co už má. Tiše se pak stanou dvě věci. Zpráva, jejíž příloha selhala, se ztratí, protože se značka posune a překryv vyprší. A jakmile v překryvu přijde víc než 25 zpráv, běh vyčerpá celý limit na hotových: když se značka po uříznutém běhu posune jen na poslední přečtenou zprávu, čte každý další běh stejných 25; když se posune na „teď“, zbytek z okna vypadne. Do limitu počítejte jen **novou** práci, jděte po `@odata.nextLink` a značku nikdy neposouvejte za nejstarší zprávu, která selhala.

## Fix

```ts
let work = 0, heldFrom: string | undefined, last: string | undefined, truncated = false;
let page = await read(since);                       // orderby receivedDateTime asc
for (;;) {
  for (const m of page.items) {
    if (work >= MAX_NEW) { truncated = true; break; }
    last = m.receivedDateTime;
    const r = await handle(m);                      // 'known' | 'new' | 'failed'
    if (r === 'new') work++;                        // finished messages are free
    if (r === 'failed' && ageInDays(m) <= 14 && !heldFrom) heldFrom = m.receivedDateTime;
  }
  if (truncated || !page.next) break;
  page = await readNext(page.next);                 // full @odata.nextLink URL
}
const mark = truncated && last ? last : runStart;
save(heldFrom && heldFrom < mark ? heldFrom : mark); // compare as dates in real code
```

- Give failures an end (14 days here). Then write them to a log and tell the user to process the file by hand, otherwise one corrupt attachment holds the mark forever.
- Handle each message in its own `try`. Let mailbox-wide errors (401, 403, 429) end the run and keep the old mark.
- Remember what the user **deleted**. If "already seen" comes only from the target library, a rejected document returns with the next overlap. Keep those keys in a separate log.

## Notes

- Found in a code review of an SPFx intake running in the browser. The lost attachment and the stall (mark moved to the last message read) were reproduced in unit tests with a fake mailbox; the returning rejected document was reproduced with a scan-library source that works the same way. Not measured against a live mailbox.
- Paging and query rules per Microsoft Learn: apply the entire `@odata.nextLink` URL, and put a property used in `$orderby` first in `$filter` too, otherwise Graph returns `InefficientFilter` — [List messages](https://learn.microsoft.com/en-us/graph/api/user-list-messages?view=graph-rest-1.0). Reading a shared mailbox with `Mail.Read.Shared`: [Get Outlook messages in a shared or delegated folder](https://learn.microsoft.com/en-us/graph/outlook-share-messages-folders).
