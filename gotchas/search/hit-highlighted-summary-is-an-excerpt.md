---
title: "HitHighlightedSummary is an excerpt – a missing word is not proof of absence"
summary: Search drops text between highlighted terms (<ddd/>), so a relevance filter over the summary discards the right document; verify the word with a Path-scoped count query, and send summarylength=1000 to get up to 1,000 characters per hit instead of about 175 – but a summary without <c0> tags is just the start of the document, so cap what filters read from it
tags: [search, kql, rag, relevance]
applies-to: SharePoint Online Search REST
last-reviewed: 2026-12-09
---

# HitHighlightedSummary is an excerpt – a missing word is not proof of absence

> **Bottom line.** `HitHighlightedSummary` keeps the highlighted terms and drops text between them (`<ddd/>`). A client-side filter that requires every question word in title + summary will throw away the right document. When the summary is elided, treat a missing word as "unknown" and check it with a count query on that one document: `(<word>*) AND Path:"<document url>"`. Send `summarylength=1000` with the query: the summary grows from about 175 to up to 1,000 characters for free – but a summary with no highlight tag is the start of the document, and filters must not read more of it than they were tuned on.
>
> **Ve zkratce.** Úryvek z hledání vynechává text mezi zvýrazněnými slovy. Filtr, který chce všechna slova otázky v názvu a úryvku, zahodí správný dokument. U zkráceného úryvku je chybějící slovo „nevím“ – ověř ho dotazem na ten jeden dokument. K dotazu posílej `summarylength=1000`: úryvek naroste ze zhruba 175 až na 1 000 znaků bez požadavku navíc. Úryvek bez zvýraznění je ale jen začátek dokumentu – filtr z něj smí číst jen tolik, na kolik je seřízený.

## Symptom

A question about warehouse working hours returns the warehouse operating rules first in search, yet the RAG pipeline answers "nothing found". Replaying the same filter offline passes.

## Why

The live summary was `Pracovní <ddd/> skladu` ("Working <…> warehouse") – the word for "hours" sat in the elided part. The offline replay used the full sentence, so it could not show the problem.

## Fix

```text
(doba* OR dob*) AND Path:"https://contoso.sharepoint.com/sites/x/Docs/Operating rules.docx"
```

- `TotalRows` 1 = the word is in that document, 0 = it is not (measured: the right word gave 1, an unrelated word 0).
- Only verify hits whose **title** already carries part of the topic, and only when the summary is actually elided – otherwise one query per hit adds up. Cap the number of checks.
- Skip the check for a word with zero hits in the whole scope – it cannot be in any one document.
- Feed your test fixtures summaries with gaps, the way Search returns them.

## Ask for a longer summary first

The default summary is short, and the request can change that at no extra cost. Measured on SharePoint Online
(`GET /_api/search/query`, 2026-12-08, nine rows across two queries):

| Request | Length of `HitHighlightedSummary` (tags stripped) |
|---|---|
| no length parameter | 172–179 characters |
| `&summarylength=1000` | 253, 994, 992, 618 / 523, 261, 1000, 993, 998 |
| `&maxsnippetlength=1000&desiredsnippetlength=600` | 172–179 (no change) |

So `summarylength` is the parameter that changed the result; the two snippet parameters changed nothing, alone
or combined with it. That is the opposite of what the parameter descriptions in the
[Search REST API overview](https://learn.microsoft.com/sharepoint/dev/general-development/sharepoint-search-rest-api-overview)
suggest (they tie `DesiredSnippetLength` and `MaxSnippetLength` to the hit-highlighted summary), so measure it on
your tenant before you rely on it. A longer summary gives a relevance filter, a re-ranker and the prompt more text
per hit (737 characters on average in this run, against 176). It is still an excerpt with gaps, so the count-query
check above stays.

## The other direction: a long summary without highlights is just the start of the document

When Search cannot build snippets around the query terms, `HitHighlightedSummary` carries **no `<c0>` tag at
all** and is simply the beginning of the document – about 175 characters by default, up to 1,000 with
`summarylength=1000`. A filter that accepts "a topic word anywhere in title + summary" now reads five times
more random text from such hits and lets weak documents through.

Measured on a RAG pipeline (2026-12-09): with the long summary, a sales handbook whose first 1,000 characters
mention "three services" passed as a hit for "service price lists", was read in depth and took 92 % of the
prompt's source text; the answer lost the actual price list in 4 of 7 runs. Across builds, weak documents were
in the prompt in 7 of 7 runs with the parameter and 0 of 4 without it; on one build with only the parameter
removed, 2 of 2 against 0 of 2.

- Keep the excerpt type with the hit: no `<cN>` tag = start of document.
- Let relevance filters read only the length they were tuned on (a named constant, e.g. 180 characters) from
  start-of-document summaries; read highlighted summaries in full. Re-rankers and the prompt can still get the
  whole text.
- When the same document comes from several queries, keep the highlighted summary rather than the start of the
  document.
- Changing what a filter reads is a change to the filter: test it at the filter level.
