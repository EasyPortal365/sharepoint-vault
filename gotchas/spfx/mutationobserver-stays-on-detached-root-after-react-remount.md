---
title: A MutationObserver set up in a React hook keeps watching a detached tree after a parent remounts
short-title: MutationObserver on a detached root after React remount
summary: When a parent element re-mounts its subtree (for example `key={lang}` after the UI language loads), an observer that a child hook attached to the old root keeps watching nodes that are no longer in the document. It reports nothing, so the DOM work it was doing silently stops. Watch `document.body` for the root being replaced and re-attach when `isConnected` turns false.
tags: [spfx, react, dom, mutationobserver, hooks]
applies-to: SPFx web parts with React 17 (any React that re-mounts on key change)
last-reviewed: 2026-12-12
---

# A MutationObserver keeps watching a tree that React already threw away

> **Bottom line.** A `MutationObserver` that a hook attaches to `document.querySelector(root)` does not move along when a parent re-mounts the subtree, for example with `key={lang}` after the UI language has loaded. The observer stays on the old, detached nodes and never fires again. The hook's own dependencies do not change, so the effect never re-runs. Keep a second, cheap observer on `document.body`: when the observed node's `isConnected` is false, look the root up again and re-attach.
>
> **Ve zkratce.** `MutationObserver`, který hook připojí na `document.querySelector(kořen)`, se s kořenem nepřestěhuje. Když předek přemontuje podstrom (třeba `key={lang}` po načtení jazyka), pozorovatel zůstane na starých odpojených uzlech a už nikdy nevystřelí. Efekt hooku se znovu nespustí, protože se jeho závislosti nezměnily. Přidej druhý, levný pozorovatel na `document.body`: když má sledovaný uzel `isConnected === false`, najdi kořen znovu a pozorovatele připoj.

## Symptom

A hook decorates the DOM after render. Typically it copies table header text into `data-label` attributes, so that rows can be shown as cards on a phone. On the first load it works for a split second, and then the labels are gone and never come back. After you navigate to another screen and back, everything works.

## Cause

The app root carries a `key` that changes once, early: the UI language (or currency, theme…) is read asynchronously and the root re-mounts with the new key. React creates a brand-new DOM subtree. The hook's effect, however, depends only on things like `[narrow, view]`, which did not change, so it does not re-run. Its observer is still attached to the old subtree. That subtree is out of the document and receives no mutations, so the observer is silent forever.

Changing the hook's key to include the language fixes one app. It breaks again in the next app whose root key includes something else.

## Fix (class, not instance)

```ts
useEffect(() => {
  if (!enabled) return;
  let node: Element | null = null;
  const obs = new MutationObserver(() => apply(node));
  const attach = (n: Element) => {
    obs.disconnect();
    node = n;
    apply(n);
    obs.observe(n, { childList: true, subtree: true });
  };
  const first = document.querySelector(ROOT_SELECTOR);
  if (first) attach(first);
  // Re-attach when the root is replaced by a re-mount higher up.
  const guard = new MutationObserver(() => {
    if (node && node.isConnected) return;
    const n = document.querySelector(ROOT_SELECTOR);
    if (n && n !== node) attach(n);
  });
  guard.observe(document.body, { childList: true, subtree: true });
  return () => { obs.disconnect(); guard.disconnect(); };
}, [enabled, viewKey]);
```

The guard's callback costs one `isConnected` read per mutation batch while the root is alive.

## Test

In jsdom: render the root, run the hook, then replace the root element (remove it and insert a fresh one with the same selector) and add rows. The old implementation leaves the new rows without labels; the fixed one labels them.
