---
title: "Measuring an SPFx web part with Resource Timing: the SharePoint page fills the 250-entry buffer before your web part makes its first request"
short-title: "Resource Timing buffer is full before your web part starts"
summary: "performance.getEntriesByType('resource') on a modern SharePoint page stops at 250 entries, and the page itself uses them up before a web part reads its first list. Your list requests are simply missing, so a measurement looks like 'no data requests'. Call performance.setResourceTimingBufferSize(5000) right after location.reload() (the buffer still holds ~10 entries then). Also: long-animation-frame entries of ~1 s with almost no blocking mean the browser is throttling frames (automation window), so time 'ready' from network phases, not from a setTimeout poll."
tags: [spfx, performance, resource-timing, measurement, long-animation-frame, sharepoint-online]
applies-to: Measuring load time and transferred bytes of an SPFx web part or extension on a modern SharePoint Online page from the browser console or browser automation
last-reviewed: 2026-12-17
---

# Resource Timing buffer is full before your web part starts

> **Bottom line.** A modern SharePoint page loads a few hundred scripts, styles, fonts and telemetry calls before your web part even mounts. The browser's Resource Timing buffer holds **250 entries by default** and then silently drops new ones, so `performance.getEntriesByType('resource')` shows the page but none of your `/_api/.../items` calls. Raise the buffer right after the reload: `performance.setResourceTimingBufferSize(5000)` — injected ~0.8 s after `location.reload()` the buffer held only ~10 entries, so nothing is lost. Second trap: if `long-animation-frame` entries come in at ~1 000 ms each with near-zero `blockingDuration`, the browser is throttling frames (a background or automation window); a `setTimeout` poll for "list is rendered" is throttled with it. Use the end of the network phases as your timing.
>
> **Ve zkratce.** Moderní stránka SharePointu načte stovky skriptů, stylů, písem a telemetrie dřív, než se webpart vůbec připojí. Buffer Resource Timing má **ve výchozím stavu 250 záznamů** a pak nové tiše zahazuje – `performance.getEntriesByType('resource')` ukáže stránku, ale žádné tvoje dotazy `/_api/.../items`. Hned po reloadu zvětši buffer: `performance.setResourceTimingBufferSize(5000)` (~0,8 s po `location.reload()` v něm bylo jen ~10 záznamů, nic se neztratí). Druhá past: snímky `long-animation-frame` po ~1 000 ms s téměř nulovým `blockingDuration` znamenají, že prohlížeč šetří snímky (okno na pozadí nebo automatizace); polling přes `setTimeout` „seznam je vykreslený“ se zpomalí s ním. Čas ber z konce síťových fází.

## Symptom

You reload the page with your web part and, once the list is on screen, group the resource entries by list:

```js
performance.getEntriesByType('resource').length                          // 250
performance.getEntriesByType('resource')
  .filter(e => /\/_api\/web\/.*\/items/.test(decodeURIComponent(e.name))).length  // 0
```

The web part clearly read data (the list is full), yet there is not a single `items` request in the timeline. Only the page's own resources and your loader script are there.

## Cause

The Resource Timing buffer is a fixed-size array (default 250). When it fills, the browser fires `resourcetimingbufferfull` and **drops every later entry** unless someone enlarges or clears the buffer. A SharePoint Online page with suite bar, navigation, telemetry and fonts reaches 250 entries before most web parts start their first REST call, so everything the web part does is lost.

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

Frames of about one second with no real work are not your code — the browser is presenting at ~1 fps because the window is in the background or driven by automation. Timers are throttled the same way, so "ready" from a poll can be seconds late. Compare versions by network phases (first data request, last data response, bytes) or bring the window to the front.

## See also

- `gotchas/spfx/interleaved-computed-style-reads-freeze-the-page.md` — the other start-up cost you find with long-animation-frame entries.
