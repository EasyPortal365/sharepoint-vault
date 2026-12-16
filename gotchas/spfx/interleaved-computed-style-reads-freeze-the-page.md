---
title: "Reading computed style between writes to <html> freezes a SharePoint page for seconds"
short-title: Read, then write – computed-style reads between writes cost seconds on a SharePoint page
summary: Copying theme tokens to document.documentElement with a read-write loop forces a full style recalculation per token; on the measured modern page (199 style tags, ~9 100 rules) each one cost ~20 ms, so 51 tokens × 3 effect runs = 2.4–2.9 s of frozen start-up
tags: [spfx, performance, css, react, theming]
applies-to: SharePoint Online (SPFx web parts and extensions on modern pages)
last-reviewed: 2026-12-16
---

# Reading computed style between writes to `<html>` freezes a SharePoint page for seconds

> **Bottom line.** Never interleave `getComputedStyle(...).getPropertyValue()` with `style.setProperty()` on `<html>` or `<body>`. Each write invalidates style for the whole page and the next read forces a full recalculation – on a modern SharePoint page that is ~20 ms each, so a 50-token loop run three times is ~3 s of frozen UI. Read everything first, then write everything.
>
> **Ve zkratce.** Nikdy neprokládej čtení `getComputedStyle(...).getPropertyValue()` se zápisem `style.setProperty()` na `<html>` nebo `<body>`. Každý zápis zneplatní styly celé stránky a další čtení vynutí jejich přepočet – na moderní stránce SharePointu ~20 ms na jedno čtení, takže smyčka přes 50 tokenů spuštěná třikrát zamrazí UI na ~3 s. Nejdřív všechno přečti, pak všechno zapiš.

## Symptom

The web part takes several seconds to show anything, independent of data volume – a test site
with 90 list items is as slow as a production site with thousands. DevTools or a `longtask`
observer shows 0.5–1.2 s tasks right after the first SharePoint REST responses arrive. A Long
Animation Frame entry reports most of that time as `forcedStyleAndLayoutDuration`, attributed to
`sp-pages-assembly` (the HTTP client's promise callback) – your own bundle does not appear.

Typical probes find nothing: `getBoundingClientRect`, `offsetWidth`, `innerText` and
`getComputedStyle()` itself are all cheap.

## Cause

A common pattern for making theme tokens reach portaled overlays (dialogs, command palettes
rendered into `document.body`) is to copy the resolved custom properties from the app root to
`document.documentElement`:

```ts
// ❌ one full-page style recalculation per token
const cs = getComputedStyle(appRoot);
for (const k of TOKENS) {
  const v = cs.getPropertyValue(k).trim();      // forces style recalc if anything is dirty
  if (v) document.documentElement.style.setProperty(k, v); // dirties the whole page
}
```

`getComputedStyle` returns a *live* declaration. The expensive part is reading a property from it:
if style is dirty, the browser recalculates first. A write to `<html>` makes style dirty for every
element on the page, so every iteration pays a full recalculation. The modern page we measured
carried 199 `<style>` elements and ~9 100 rules, which put one recalculation at ~20 ms. Measured:
51 tokens × 3 effect runs = 153 reads during one start-up = 2.4–2.9 s, on two different tenants.

## Fix

```ts
// ✅ one recalculation, however many tokens
const cs = getComputedStyle(appRoot);
const values = TOKENS.map(k => cs.getPropertyValue(k).trim());   // all reads first
TOKENS.forEach((k, i) => { if (values[i]) document.documentElement.style.setProperty(k, values[i]); });
```

Leave a comment at the loop saying *why* the reads come first – the one-loop version looks like a
harmless simplification.

## How to find it when the profiler blames SharePoint

1. In the console, register `new PerformanceObserver(l => …).observe({ type: 'long-animation-frame', buffered: true })` and look at `scripts[].forcedStyleAndLayoutDuration`.
2. If the attribution ends in SharePoint's bundle, wrap the suspects and group by stack. Install the probe right after `location.reload()` (within ~2 s), or the start-up is already over:

```js
window.__agg = {};
const add = (name, d) => { if (d < 1) return; const k = name + ' :: ' + new Error().stack.split('\n').slice(3, 6).join(' | ');
  const a = window.__agg[k] || (window.__agg[k] = { n: 0, ms: 0 }); a.n++; a.ms += d; };
const gpv = CSSStyleDeclaration.prototype.getPropertyValue;
CSSStyleDeclaration.prototype.getPropertyValue = function (p) { const t = performance.now(); const r = gpv.call(this, p); add('getPropertyValue', performance.now() - t); return r; };
const gcs = window.getComputedStyle;   // property reads like cs.transform go through the proxy
window.getComputedStyle = (...a) => new Proxy(gcs.apply(window, a), { get(t, p) { const s = performance.now(); const v = t[p];
  if (typeof v === 'function') return v.bind(t); add('cs.' + String(p), performance.now() - s); return v; } });
// …after load:
Object.entries(window.__agg).sort((a, b) => b[1].ms - a[1].ms).slice(0, 5);
```

3. On one of the two tenants the buffered LoAF observer returned a single entry (cause not
   investigated); `longtask` plus the probe above was enough to locate the loop there.

## Related

- [A theme override on your app root can't reach tokens declared on `:root`](theme-override-cant-reach-root-declared-tokens.md) – why tokens get copied to `<html>` in the first place.
- [Measuring a page in a hidden tab](../tooling/measuring-a-page-in-a-hidden-tab.md)
