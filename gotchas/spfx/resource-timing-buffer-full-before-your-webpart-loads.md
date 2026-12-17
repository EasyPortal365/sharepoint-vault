---
title: "Measuring an SPFx web part with Resource Timing: the SharePoint page fills the 250-entry buffer before your web part makes its first request"
short-title: "Resource Timing buffer is full before your web part starts"
summary: "performance.getEntriesByType('resource') on a modern SharePoint page stops at 250 entries in Chrome, and the page itself uses them up before a web part reads its first list. Your list requests are simply missing, so a measurement looks like 'no data requests'. Call performance.setResourceTimingBufferSize(5000) right after location.reload() (the buffer still holds ~10 entries then). Also: long-animation-frame entries of ~1 s with almost no blocking mean the frame is waiting, not working (most likely a throttled automation window), so time 'ready' from network phases, not from a setTimeout poll."
tags: [spfx, performance, resource-timing, measurement, long-animation-frame, sharepoint-online]
applies-to: Measuring load time and transferred bytes of an SPFx web part or extension on a modern SharePoint Online page from the browser console or browser automation
last-reviewed: 2026-12-17
---

# Resource Timing buffer is full before your web part starts

> **Bottom line.** A modern SharePoint page loads a few hundred scripts, styles, fonts and telemetry calls before your web part even mounts. The browser's Resource Timing buffer holds **250 entries by default in Chrome** (the spec requires at least 250) and, once full, new entries no longer appear, so `performance.getEntriesByType('resource')` shows the page but none of your `/_api/.../items` calls. Raise the buffer right after the reload: `performance.setResourceTimingBufferSize(5000)` — injected ~0.8 s after `location.reload()` the buffer held only ~10 entries, so nothing is lost. Second trap: if `long-animation-frame` entries come in at ~1 000 ms each with near-zero `blockingDuration`, the frame is waiting, not working – most likely the browser throttling an automation or background window; in our runs a `setTimeout` poll for "list is rendered" lagged by seconds at the same time. Use the end of the network phases as your timing.
>
> **Ve zkratce.** Moderní stránka SharePointu načte stovky skriptů, stylů, písem a telemetrie dřív, než se webpart vůbec připojí. Buffer Resource Timing má **v Chromu ve výchozím stavu 250 záznamů** (specifikace žádá aspoň 250) a po zaplnění se nové záznamy už neobjeví – `performance.getEntriesByType('resource')` ukáže stránku, ale žádné tvoje dotazy `/_api/.../items`. Hned po reloadu zvětši buffer: `performance.setResourceTimingBufferSize(5000)` (~0,8 s po `location.reload()` v něm bylo jen ~10 záznamů, nic se neztratí). Druhá past: snímky `long-animation-frame` po ~1 000 ms s téměř nulovým `blockingDuration` znamenají, že snímek čeká, nepracuje – nejspíš prohlížeč šetří okno automatizace nebo na pozadí; polling přes `setTimeout` „seznam je vykreslený“ se v našich bězích současně opožďoval o sekundy. Čas ber z konce síťových fází.

## Symptom

You reload the page with your web part and, once the list is on screen, group the resource entries by list:

```js
performance.getEntriesByType('resource').length                          // 250
performance.getEntriesByType('resource')
  .filter(e => /\/_api\/web\/.*\/items/.test(decodeURIComponent(e.name))).length  // 0
```

The web part clearly read data (the list is full), yet there is not a single `items` request in the timeline. Only the page's own resources and your loader script are there.

## Cause

The Resource Timing buffer has a fixed size (250 in Chrome; the spec requires at least 250). When it fills, the browser fires `resourcetimingbufferfull`; unless a handler enlarges or clears the buffer, later entries do not show up in `getEntriesByType` (in our measurement the count stayed at 250 and no `items` call was listed). A SharePoint Online page with suite bar, navigation, telemetry and fonts reaches 250 entries before most web parts start their first REST call, so everything the web part does is lost.

## Fix

Enlarge the buffer as early as possible after the navigation, before the page fills it:

```js
// 1) in the page
setTimeout(() => location.reload(), 50);

// 2) immediately after the reload, as the first thing you run in the new document
performance.setResourceTimingBufferSize(5000);
performance.getEntriesByType('resource').length;   // ~10 – nothing lost yet
```

Then measure as usual (`encodedBodySize` for bytes over the wire after compression, `startTime`/`responseEnd` for the phases). From a browser automation tool this means two separate calls: one that triggers the reload, one that runs right after it.

If you cannot run code that early, use a `PerformanceObserver({ type: 'resource', buffered: true })` registered as soon as possible — but `buffered` only returns what is still in the (full) buffer, so it does not recover entries already dropped.

## Frame throttling makes "ready" lie

When you also time "list rendered" by polling the DOM with `setTimeout`, check the frames first:

```js
const frames = await new Promise(r => { const l = []; const po = new PerformanceObserver(x => l.push(...x.getEntries()));
  po.observe({ type: 'long-animation-frame', buffered: true }); setTimeout(() => { po.disconnect(); r(l); }, 300); });
frames.map(f => [Math.round(f.duration), Math.round(f.blockingDuration)]);
// [[1067, 315], [950, 119], [997, 6], [986, 0]]  ← ~1 s frames, almost no blocking
```

Frames of about one second with almost no blocking are not your code: the frame is waiting, not working. The likely cause is the browser throttling a window driven by automation or sitting in the background (`document.visibilityState` still said `visible` in our case). In the same runs the "ready" time from a `setTimeout` poll came seconds after the last data response. Compare versions by network phases (first data request, last data response, bytes) or bring the window to the front.

## See also

- `gotchas/spfx/interleaved-computed-style-reads-freeze-the-page.md` — the other start-up cost you find with long-animation-frame entries.
- MDN: [Performance.setResourceTimingBufferSize()](https://developer.mozilla.org/en-US/docs/Web/API/Performance/setResourceTimingBufferSize), [resourcetimingbufferfull event](https://developer.mozilla.org/en-US/docs/Web/API/Performance/resourcetimingbufferfull_event), [PerformanceLongAnimationFrameTiming](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongAnimationFrameTiming).
