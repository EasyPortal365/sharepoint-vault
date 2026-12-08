---
title: Sorting search by modified date to find "the latest X" floods the results with unrelated fresh files
short-title: Sort by Write floods "latest of a series"
summary: "For 'the latest minutes / price list / version', do not sort the search itself by Write. Retrieve a wider sample by relevance, re-order that sample by date, then cut. Prefer the date in the title over the file's modified date."
tags: [search, rag, sorting, kql]
applies-to: SharePoint Online
last-reviewed: 2026-12-08
---

# Sorting search by modified date to find "the latest X" floods the results with unrelated fresh files

> **Bottom line.** A search sorted by `Write` descending replaces relevance with recency before the row limit applies, so tenant-wide it returns whatever was edited today and merely contains your words. Retrieve a wider sample by rank, sort that sample by date, then cut.
>
> **Ve zkratce.** Hledání seřazené podle `Write` sestupně nahradí relevanci datem dřív, než se použije limit řádků – nad celým tenantem tak vrátí to, co se dnes upravilo a slova dotazu jen obsahuje. Vezmi širší vzorek podle relevance, ten seřaď podle data a teprve pak ořízni.

## Symptom

A question such as "when did the management last meet?" was answered from an older set of minutes, although a newer one existed in scope. The search tool had been told to return "newest first", did so with `SortList = Write:descending`, and passed on six results.

## What was measured

One tenant, one evening, a tenant-wide scope that contains four sets of meeting minutes:

- Three single-word queries (the words for "management" and "meeting") sorted by `Write` descending returned six unrelated documentation files edited the same day. None was a set of minutes.
- The newest minutes never made it into the six results, so the model that reads them never saw the document. The first guess, "the model picked the wrong document", was wrong.
- Four of those queries **without** sorting, 20 rows each: the newest minutes sat at rank 3 to 5.
- With sorting, one run out of four answered correctly. After the change below, both runs in which the tool searched answered from the newest minutes.

A second trap sits in the same case. The newest minutes had been uploaded almost three months after the meeting. The file's modified date says when the file changed, not when the event took place.

## Why

`SortList` is applied to the whole match set, and the row limit cuts afterwards. With loose words and a tenant-wide scope the match set is large, and there are always enough freshly edited documents in it to fill the first rows. Sorting by date does not refine relevance. It discards it.

## What to do

1. **Retrieve by rank, re-rank by date, then cut.** Ask for about three times as many rows as you will pass on (18 to 20 here), sort that sample by date, and keep the first N. Relevance picks the series, the date orders it.
2. **Take the date from the title or the content first**, and fall back to the modified date only when there is none.
3. **Use `SortList` by date only when the query itself pins the series down**: a library path, a content type, an exact title phrase. Not for free words across the tenant.
4. **When "latest X" answers are wrong, capture exactly what the reader of the results received** and compare it with the same query unsorted. Otherwise you tune the model for a document it never saw.

```ts
// candidates by relevance, order by date, then cut
const wide = Math.min(20, limit * 3);
const hits = await search(queries, wide /* no SortList */);
const dated = hits
  .map(h => ({ h, d: dateFromTitle(h.title) ?? Date.parse(h.lastModified) }))
  .sort((a, b) => b.d - a.d)
  .slice(0, limit)
  .map(x => x.h);
```

## It came back the next morning on a second code path

The change above went into only one of the code paths that pass `SortList` to the search. The main path kept sorting by `Write`. One run in the evening still found the minutes. The next morning that path found nothing in three runs out of four. Measured for one of its queries (47 matches, eight rows requested): sorted by `Write`, all eight rows were unrelated documents from another site, edited the day before; unsorted, the minutes were ranks 1 to 3. A word-match filter after the search dropped the unrelated rows, and nothing was left to answer from.

Why the evening run got through was not measured to the end. What is known: each query variant is given only a few rows (three at the least), and the planner writes different variants on every run.

Two things follow:

- **Fix every sender of the parameter.** Search the code for the sort value and change each place that sends it, not only the path where the symptom showed.
- **A fake search index in tests has to implement the sort.** Order all matches by date first and apply the row limit afterwards, as the service does. Ours ignored the parameter, so the regression test for this exact question passed on an ordering the real search did not return. The test that now catches it adds ten freshly modified documents that contain the query words only deep in their text.

A single passing run against a live tenant proves little for this kind of fault: the result depends on which files happen to be fresh. Behaviour that depends on what was edited when belongs in a test with a controlled index, and live checks need repeating.

A related point for assistants that judge whether their evidence is sufficient: one document of a series does not prove that no newer one exists. For "latest / current / last" questions, always run the newest-first search, even when the evidence already at hand looks like an answer.
