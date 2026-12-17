---
title: SharePoint Search finds nothing for a question in an inflected language — add prefix-wildcard stems, and never turn zero hits into "latest documents"
short-title: Inflected-language queries hit 0 — use `stem*`, and zero hits is not a listing
summary: KQL is implicit AND and matches exact word forms, so Czech inflected forms miss; add a `stem*` variant in code, relax before giving up, and never serve a date-sorted inventory as sources for a specific question
tags: [search, kql, rag, ai, language]
applies-to: SharePoint Online Search REST (/_api/search/query)
last-reviewed: 2026-12-17
---

# SharePoint Search finds nothing for a question in an inflected language — add prefix-wildcard stems

> **Bottom line.** SharePoint Search joins bare terms with AND and matches each word against the index as written, so a keyword query copied from a Czech question (inflected forms) often matches zero documents. Expect the same in other heavily inflected languages, and test it. Add a variant built from word stems with a trailing `*` in code, relax the query before giving up, and never present a "newest documents" listing as the sources of a specific answer.
>
> **Ve zkratce.** SharePoint Search spojuje slova přes AND a české tvary neskloňuje, takže dotaz složený ze slov otázky často nenajde nic. Do každé sady dotazů přidej v kódu variantu z kmenů s `*`, nulu nejdřív zkus uvolnit a výpis „nejnovějších dokumentů“ nikdy nevydávej za zdroje konkrétní odpovědi.

## Symptom

A RAG assistant over SharePoint answers *"I couldn't find a manual for that"*. Under the answer it shows a list of
sources that have nothing to do with the question (a canteen notice, a benefits page, safety data sheets), and a
counter such as *"4 266 documents searched"*. The right document exists, and a person searching by hand finds it.

## Cause

Two things compound:

1. **Implicit AND, and exact word forms.** Per the KQL reference, free-text expressions without an operator behave
   as AND, and words are matched as exact terms in the full-text index; `*` enables prefix matching. A query such as
   `manuál SAP založení nákupní objednávky` ("manual SAP creation purchase order", with every noun in the genitive)
   requires every term in exactly that form. Measured on a production tenant:

   | Query | Hits | Top results |
   |---|---|---|
   | `manuál SAP založení nákupní objednávky` | 1 | unrelated |
   | same query with a quoted phrase | 0 | – |
   | `manu* SAP založ* nákup* objednávk*` | 55 | the purchase-order guides that were wanted |
   | `schvalovací strop` ("approval ceiling") | 1 | unrelated |
   | `schvalov* (limit* OR strop* OR pravomoc*)` | 178 | the approval-limits directive at position 2 |

   A prefix wildcard (`term*`) matches every term that starts with the stem, so it catches the case endings.

2. **The zero-hit fallback.** A common pattern is: *if keyword search returns nothing, list the most recently
   modified documents in scope* (`querytext='*'` sorted by `Write`). That is useful for "what's new in the
   library?", but for a specific question it puts random recent documents into the prompt **and into the source
   list**, and the "searched" counter then shows the size of the whole scope.

Asking the model that writes the queries to "include synonyms and free-word variants" is not enough: it often
returns phrases and full inflected words anyway.

## Fix

1. **Add a stem variant in code** to every query set the model generates: lowercase, strip punctuation and
   stopwords, cut words longer than about five characters down to a stem and append `*`, then join the stems with
   spaces (AND). Keep the model's own variants as well. The stems are a heuristic; over-matching is fine, because
   ranking and the answer step filter the results.
2. **Relax before you give up:** model queries → stem variant (AND) → stem variant joined with `OR` → only then
   "nothing found".
3. **Zero hits for a specific question means "nothing found", not "show the latest".** Keep the date-sorted listing
   for genuine corpus questions ("what's new", "what documents do we have about…"). Report a "documents searched"
   number only for real keyword matches.
4. **Add domain synonyms** where people use a different word than the documents do (ceiling ↔ limit ↔ authority).
   A short, maintained list beats hoping the model guesses it. KQL's `WORDS(a, b)` matches either term and ranks
   them as one.

## Gotchas

- Wrap each generated query in parentheses before you append scope filters (`Path:"…"`, `IsDocument:1`);
  otherwise a top-level `OR` in the generated text can leave one of its branches outside the scope.
- A wildcard right after a very short stem (`ob*`) matches far too much. Keep at least four or five characters
  before the `*`, and cut only the case ending, not the derivational part of the word. Measured in a later run on
  the same tenant, with the same synonym group and no site scope: `schval* (strop* OR limit* OR pravomoc*)` returned 1 245 hits without the target directive in the
  top five, `schvalov* (strop* OR limit* OR pravomoc*)` returned 169 with it at position 2.
- KQL supports the wildcard only at the end of a term, never in front of it.
- **The query language parameter does not do the inflection for you.** Measured on SharePoint Online on 2026-12-08:
  twelve Czech word forms in six pairs, each sent four ways – no parameter, `culture=1029` (Czech), `culture=1033`
  (English), and `culture=1029&enablestemming=false`. `TotalRows` was identical across all four variants for every
  word, and the inflected form always found fewer documents than the base form (`docházce` 1 vs `docházka` 9,
  `rozpočtu` 6 vs `rozpočet` 21, `nabídce` 10 vs `nabídka` 23, `objednávce` 3 vs `objednávka` 7). The stem variant
  in code is still needed.
- **A supplementary query into a narrower scope must not be stricter than the main search.** If you boost
  preferred places by running an extra query restricted to them (`(query) Path:"https://…/Benefits/*"`) and merging
  its hits in, run it at the same relaxation step at which the main search succeeded. Measured: `domova
  Path:"…/library/*"` returned 2 hits, the full question `Kolik dní můžu pracovat z domova Path:"…/library/*"`
  returned 0. The main search had succeeded only at the OR-of-stems step, but the scoped query sent only the strict
  form, so it added nothing and the "prefer these places" setting silently did nothing. Give the scoped query its
  own relaxation ladder: strict form first, then OR-of-stems when the strict form returns too little. The places
  were chosen for this topic, so a one-word match there is far more likely to be relevant than anywhere in the
  tenant. Do not tie it to the step at which the main search succeeded: the stem AND query can "succeed" across the
  tenant with unrelated hits (here: three app sites), and the scoped OR query is then never sent. If the scoped
  hits make the answer exclusive ("answer only from these places"), base that only on strict hits.
- **Property queries need the stem too, not only the full-text query.** A lookup of a library or site by the name a
  user typed (`Title:<word>* contentclass:STS_List_DocumentLibrary`, `SiteTitle:<word>*`) misses an inflected name
  exactly like a keyword query does. Measured on SharePoint Online on 2026-12-17: `Title:Firemních*` returned 0
  libraries, `Title:Firem*` found the library "Firemní dokumenty"; `SiteTitle:Portálu*` returned 0, `SiteTitle:Portál*` 8.
  Apply the same stem rule to every KQL clause built from user words, search `Title` and `SiteTitle` with `OR`, and
  pick the exact match on the client. The name a user gives may also be a site, not a library – compare it with the
  site titles of the libraries you found before you report "no such place".
- Evaluate on real user conversations, not on demo content. On demo data, titles tend to match the test questions
  word for word, and neither failure shows up.

## Related

- Microsoft Learn: [Keyword Query Language (KQL) syntax reference](https://learn.microsoft.com/sharepoint/dev/general-development/keyword-query-language-kql-syntax-reference)
- [Graph Search returns 0 hits — you passed the user's question as the queryString](graph-search-raw-question-returns-nothing.md)
