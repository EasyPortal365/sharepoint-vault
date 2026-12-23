---
title: An unparenthesized OR in a KQL query escapes a scope filter joined with AND
short-title: "An unparenthesized `OR` escapes a scope filter joined with `AND`"
summary: "Explicit AND binds tighter than OR, so `a OR b AND Path:…` returns every `a` in the tenant; the same query with a space instead of AND stayed in scope when measured. Wrap the query in parentheses either way, balance them, and never let an empty path list fall back to the whole tenant"
tags: [search, kql, rag, security, scope]
applies-to: SharePoint Search REST (/_api/search/query), Query API, KQL
last-reviewed: 2026-12-23
---

# An unparenthesized `OR` in a KQL query escapes a scope filter joined with `AND`

> **Bottom line.** In KQL an explicit `AND` binds tighter than `OR`. If you append the scope as `… AND Path:"…" AND IsDocument:1`, the first `OR` branch of an unparenthesized query escapes it and searches everything the user can read. Joined with a space, the same filter held in our test. Wrap the user/AI query in parentheses in both cases, so the scope doesn't depend on which separator somebody uses later.
>
> **Ve zkratce.** V KQL váže výslovné `AND` silněji než `OR`. Když rozsah připojíš jako `… AND Path:"…" AND IsDocument:1`, první větev `OR` neuzávorkovaného dotazu z něj unikne a hledá ve všem, co uživatel smí číst. Stejný filtr připojený mezerou v našem měření držel. Dotaz uživatele nebo AI dej do závorek v obou případech, ať rozsah nezávisí na tom, jaký oddělovač někdo příště použije.

## Symptom

You build a search-backed assistant (RAG). An admin confines it to a scope — one site,
a list of paths, or "authoritative sources only" — by appending a `Path:` filter to every
query. It works for single-word queries. Then a user asks something that expands into an
`OR` of synonyms, and results start coming back **from outside the configured scope** —
documents the admin deliberately kept the assistant away from show up in answers and citations.

No error. ACL trimming still holds (nobody sees a file they lack rights to), so it doesn't
look like a security bug — but the *scope confinement* the admin relied on is gone.

## Cause

You assembled the query as string concatenation with explicit `AND`:

```
${queryText} AND ${scopeFilter} AND IsDocument:1
```

`queryText` comes from the user (or from an LLM instructed to broaden with `OR`), e.g.
`contract OR invoice`. The engine reads the result as:

```
contract OR (invoice AND Path:"…/sites/hr/*" AND IsDocument:1)
```

The first branch — `contract` — carries **neither the Path filter nor `IsDocument`**. It matches
anything in the tenant the user can read, including items that are not documents.

### Measured: a space and `AND` are not the same here

SharePoint Online, 2026-12-23, one account. The scope `P` is one site: 6 documents match the first
word there and 2 match the second. In the whole tenant the first word has 61 hits, the second 20.
`D` is `IsDocument:1`.

| Query | Rows | Outside the site |
|---|---|---|
| `(contract OR invoice) P D` | 8 | 0 |
| `contract OR invoice P D` | 8 | 0 |
| `contract OR invoice P AND D` | 8 | 0 |
| `contract OR invoice AND P D` | 44 | 36 |
| `contract OR invoice AND P AND D` | **63** | **55** |
| `FileExtension:pdf OR FileExtension:docx P D` | 33 | 0 |
| `FileExtension:pdf OR FileExtension:docx AND P AND D` | 139 | 106 |

With spaces, the engine applied the filter to the whole `OR` group. With `AND`, it applied it to
the last branch only. Swapping the words or using a phrase did not make the space version leak, and a
second site behaved the same way.

Microsoft's KQL reference says that a space between different properties is "the same as using the
**AND** Boolean operator" and doesn't describe precedence, so treat this as observed behavior, not a
contract. An earlier version of this article claimed that the version with spaces leaks. It didn't
in this test. All queries went through `querytext` in the Search REST API; `querytemplate` and
Microsoft Graph search were not measured.

## Fix

Parenthesize the user/AI-supplied query, and join the scope with `AND`:

```
(${queryText}) AND ${scopeFilter} AND IsDocument:1
```

Now every branch is inside the scope, whichever separator is used. Don't "fix" the leak by switching
to spaces: two `Path` restrictions separated by a space are OR-ed, which
[widens the scope in a different way](kql-same-property-restrictions-are-ored.md).

If you also wrap the base in `XRANK` for ranking boosts, wrap the *already-parenthesized* base. If
the query text can be empty, leave the parentheses out together with it, because `()` isn't a query.

## Parenthesizing is necessary but NOT sufficient

Wrapping the query fixes precedence. It does **not** stop the query text from breaking *out of*
the parentheses you just added. Given `foo) OR (bar`, your template produces:

```
(foo) OR (bar) AND Path:"…" AND IsDocument:1
```

and the `foo` branch again has neither the path filter nor `IsDocument` (measured: 55 of 63 rows from
outside the site). An odd number of `"` breaks the query too: in our test an unclosed phrase returned
nothing at all.

This matters because the query text is often **not** typed by a human: assistants generate
synonym variants with `OR` and quoted phrases, and fallback paths tend to push the raw user
question straight into KQL.

Balance the structural characters before assembling. Do **not** escape everything — quoted
phrases and groups improve recall; drop only what breaks structure (surplus `)`, unclosed `(`,
a trailing odd `"`):

```js
function balanceKql(queryText) {
  const s = String(queryText || '');
  let depth = 0; const keep = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s.charAt(i);
    if (ch === '(') { depth++; keep.push(ch); continue; }
    if (ch === ')') { if (depth === 0) continue; depth--; keep.push(ch); continue; }
    keep.push(ch);
  }
  let out = keep.join('');
  while (depth > 0) { out += ')'; depth--; }          // close from the right; deleting inner "(" would change grouping
  if ((out.split('"').length - 1) % 2 === 1) {        // odd quote count → drop the last one
    const last = out.lastIndexOf('"');
    out = out.substring(0, last) + out.substring(last + 1);
  }
  return out.trim();
}
```

`foo) OR (bar` → `foo OR (bar)`; `(a OR b)` and `"exact phrase"` pass through untouched.

## An empty custom path list must not mean "everywhere"

Related failure in the same function, and arguably worse because nothing looks wrong:

```js
if (scope === 'custom') {
  const paths = (customPaths || '').split('\n').map(p => p.trim()).filter(Boolean);
  if (paths.length === 0) return '';   // ← no Path: filter at all = the whole tenant
  …
}
```

An admin who selected "search only these locations" and left the box empty (or emptied it later)
gets the exact opposite of the setting. **A restriction that falls back to the full set when its
input is empty is not a restriction.** Fail closed — the tightest safe reading of "custom scope,
but you listed nothing" is the current site, never a widening:

```js
if (paths.length === 0) return prefix(webUrl);
```

## Why it's easy to miss

- It only surfaces when the query contains `OR` — single-term queries look perfectly scoped, so it
  passes casual testing.
- It depends on the separator. A template that uses spaces can look safe for months and start leaking
  the day somebody tidies it up with `AND`.
- It's **not** OData/KQL injection: doubling `'`→`''` in the OData string literal is still correct and
  necessary. This is operator *precedence*, one layer up, and escaping does nothing for it.
- ACL trimming masks it: because users never see files they can't access, the leak reads as
  "search is a bit broad" rather than "scope is bypassed."

## See also

- Microsoft: [KQL syntax reference](https://learn.microsoft.com/sharepoint/dev/general-development/keyword-query-language-kql-syntax-reference) — operators and property restrictions.
- [Two restrictions on the same property separated by a space are OR-ed](kql-same-property-restrictions-are-ored.md)
- `gotchas/search/search-api-needs-odata-version-3.md` — the header behind mysterious 500s.
- Same class of "confinement you assumed isn't there": always test scope filters with an `OR` query.
