---
title: "HitHighlightedSummary is an excerpt – a missing word is not proof of absence"
summary: Search drops text between highlighted terms (<ddd/>), so a relevance filter over the summary discards the right document; verify the word with a Path-scoped count query instead
tags: [search, kql, rag, relevance]
applies-to: SharePoint Online Search REST
last-reviewed: 2026-12-05
---

# HitHighlightedSummary is an excerpt – a missing word is not proof of absence

> **Bottom line.** `HitHighlightedSummary` keeps the highlighted terms and drops text between them (`<ddd/>`). A client-side filter that requires every question word in title + summary will throw away the right document. When the summary is elided, treat a missing word as "unknown" and check it with a count query on that one document: `(<word>*) AND Path:"<document url>"`.
>
> **Ve zkratce.** Úryvek z hledání vynechává text mezi zvýrazněnými slovy. Filtr, který chce všechna slova otázky v názvu a úryvku, zahodí správný dokument. U zkráceného úryvku je chybějící slovo „nevím“ – ověř ho dotazem na ten jeden dokument.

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
