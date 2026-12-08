---
title: Turning "last year" or "this year" into a Write range drops the documents that are about that period
short-title: Date window on Write drops the right documents
summary: "Write is the file's last-modified date, not the period a document covers. Treat a date window taken from the question as a first attempt: if it yields nothing relevant, search again without it and say the source may be from another period."
tags: [search, rag, kql, dates]
applies-to: SharePoint Online
last-reviewed: 2026-12-08
---

# Turning "last year" or "this year" into a Write range drops the documents that are about that period

> **Bottom line.** `Write>=2026-01-01` keeps files *changed* this year, not files *about* this year. A schedule for next year uploaded in December, or last year's policy corrected in March, falls out of the window. Use the window as a first attempt, retry without it when nothing relevant comes back, and tell the reader the source may be from another period.
>
> **Ve zkratce.** `Write>=2026-01-01` nechá soubory letos *změněné*, ne soubory *o* letošku. Rozvrh na příští rok nahraný v prosinci nebo loňská směrnice opravená v březnu z okna vypadnou. Okno ber jako první pokus, když nic k otázce nedá, hledej znovu bez něj a řekni, že podklad může být z jiného období.

## Symptom

A search-backed assistant maps time words in the question to a KQL restriction: "this year" becomes `Write>=<Jan 1>`, "last year" becomes `Write>=<Jan 1 last year> AND Write<=<Dec 31 last year>`. Questions such as "what are the pay dates this year?" or "which drinking-water rule applied last year?" then return nothing, although the right document is in scope:

- the pay-date schedule for the year was uploaded in the previous December;
- last year's rule was corrected in March of this year, so its modified date is this year.

## Why

`Write` (LastModifiedTime) records when the file last changed. Whether a document is *about* a period is in its title or content, and SharePoint Search has no property for it. A window on `Write` is therefore a guess about the document, and a wrong guess silently empties the result.

A second trap kept the bug invisible: the test double that stood in for SharePoint Search accepted every property restriction it did not model, `Write` included. Every "this year" test passed over a document from another year.

## What to do

1. **Window first, then without it.** Run the query with the date window. If nothing relevant survives (count after your relevance checks, not raw rows), run it again without the window, keeping every other scope restriction, and tell the reader that the sources may come from another period.
2. **Do not make the time words mandatory query terms.** "Last year" and its inflected forms decide the window, not which words the document must contain.
3. **Prefer a date from the title or content** when ordering or describing the result; fall back to `Write` only when there is none (see [Sort by Write floods "latest of a series"](sort-by-write-floods-latest-of-a-series.md)).
4. **Make your search stub evaluate every property your code filters on.** A stub that treats `Write` as always true confirms behaviour the tenant does not have. When you start evaluating it, let the old tests fail and read each failure: some are the bug, some are stale expectations.
