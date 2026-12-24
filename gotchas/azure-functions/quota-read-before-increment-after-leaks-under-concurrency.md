---
title: A quota that is read before the call and incremented after it leaks under plain concurrency
short-title: Read-then-increment quotas leak under concurrency
summary: "N parallel requests all read the same count just under the limit and all pass; reserve the unit first with a conditional Table write (`If-Match`), refund it when the call fails, and answer a persistent collision with its own 429 code"
tags: [azure-functions, table-storage, rate-limiting, openai, spfx-backend]
applies-to: Azure Functions (any plan) with a per-user counter in Azure Table Storage
last-reviewed: 2026-12-24
---

# A quota that is read before the call and incremented after it leaks under plain concurrency

> **Bottom line.** If the limit is *checked* before the expensive call and the usage is *written* after it, every request sent in parallel reads the same number and passes. Reserve the unit before the call with an ETag-conditional write, give it back when the call did not deliver, and test with real concurrency.
>
> **Ve zkratce.** Když se limit před drahým voláním jen přečte a spotřeba se zapíše až po něm, všechny souběžné požadavky přečtou stejné číslo a projdou. Jednotku rezervuj před voláním zápisem podmíněným ETagem, při nedokončení ji vrať a testuj skutečným souběhem.

A backend that fronts a paid API (Azure OpenAI, a metered third-party service) usually keeps a
per-user daily counter. The obvious implementation is wrong in a way no sequential test shows.

## Symptom

A user's counter ends the day above the daily limit. Nothing was forged: a client simply sent a
burst of requests while the counter stood just under the limit, and every one of them was answered.

## Cause

```
read count (under the limit → allow)   ──►   call the model (seconds)   ──►   write count + 1
```

The check and the write are separated by the slowest step of the whole request. Every request
that arrives inside that window reads the same count. A second, quieter hole often sits next to it: the
gate guards one branch of one endpoint, while helper calls that reach the same paid resource
(planning, re-ranking, image or PDF pre-processing) are never counted at all.

## Fix

Reserve first, with optimistic concurrency. Table Storage gives you everything needed:
a `PUT` with `If-Match: <etag>` fails with **412** (`UpdateConditionNotSatisfied`) when someone
else wrote in between, and an insert (`POST`) of an existing row fails with **409**
(`EntityAlreadyExists`) — see [Table Storage error codes](https://learn.microsoft.com/rest/api/storageservices/table-service-error-codes).

```ts
async function reserve(day: string, user: string, limit: number): Promise<'ok' | 'limit' | 'busy' | 'failed'> {
  for (let attempt = 0; attempt < 8; attempt++) {
    if (attempt) await sleep(5 + Math.random() * 25 * attempt);      // spread the colliding writers
    const row = await readRow(day, user);                            // 404 → { count: 0, etag: '' }
    if (!row) return 'failed';                                       // storage down: decide fail-open/closed HERE
    if (row.count >= limit) return 'limit';
    const res = row.etag
      ? await putRow(day, user, { count: row.count + 1 }, { 'If-Match': row.etag })
      : await insertRow(day, user, { count: 1 });
    if (res.ok) return 'ok';
    if (res.status !== 412 && res.status !== 409) return 'failed';   // anything else is not a race
  }
  return 'busy';                                                     // still colliding after retries
}
```

Then, around the expensive call:

- **`ok`** → call the model. If it fails or is cancelled before anything reached the user,
  **refund** the unit with the same read–conditional-write loop. Once output has been sent, the
  unit stays spent — otherwise closing the connection early becomes the bypass.
- **`limit`** → `429` with the code your client shows to the user (“daily limit reached”).
- **`busy`** → `429` with a **different** code and a short `Retry-After`. The client should retry
  this one silently; it must not be mistaken for an exhausted quota, and it must not be let
  through uncounted.

## Notes

- **An unconditional upsert or a merge does not help.** Last writer wins and increments are
  lost — the counter then *under*-reports, which is the same bug seen from the other side.
- **List every path to the paid resource** before you call the limit done: branches selected by
  the request body, neighbouring endpoints, background helpers. What should not consume the
  user-visible quota gets its own counter.
- **Ship a new cap in measure-only mode first** (record the overrun, let the request pass) and
  enforce it once real numbers exist. A hard cap guessed at a desk degrades honest users.
- **The test has to be concurrent.** Fire N requests with `Promise.all` against a fake table
  that really enforces ETags and assert that exactly `limit` succeed (for example 20 parallel
  requests against a limit of 5 — exactly 5 may pass). A sequential test is green for the broken
  and the fixed version alike.
- The reservation adds one read and one write before every call. Measure the added latency on
  the first response rather than assuming it is free.
