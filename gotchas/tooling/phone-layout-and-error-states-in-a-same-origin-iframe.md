---
title: "Check an SPFx page at phone width, and its error states, inside a same-origin iframe"
short-title: Phone layout and error states in a same-origin iframe
summary: Desktop Chrome will not shrink its window to phone width, and squeezing one element leaves the media queries on desktop. Put the SharePoint page into a 390 px iframe on another page of the same tenant - media queries, sign-in and DOM access all work, several apps fit side by side, and you can fake a single response inside the frame to see an error state a healthy site never shows
tags: [tooling, debugging, spfx, responsive, iframe, testing, devtools]
applies-to: Any SharePoint Online page you can open in a desktop browser (Chrome/Edge); test tenants only
last-reviewed: 2026-12-23
---

# Check an SPFx page at phone width, and its error states, inside a same-origin iframe

> **Bottom line.** Open any page of your tenant, inject an `<iframe>` 390 px wide that points at the page you want to test, and read it through `contentDocument`. The frame has its own viewport, so the real phone layout renders. The same frame lets you replace one response and see an error state without breaking a site.
>
> **Ve zkratce.** Otevřete libovolnou stránku tenantu, vložte do ní `<iframe>` široký 390 px s testovanou stránkou a čtěte ho přes `contentDocument`. Rám má vlastní viewport, takže se vykreslí skutečné rozvržení pro telefon. Ve stejném rámu jde podvrhnout jedna odpověď a uvidíte chybový stav, aniž byste web rozbili.

## Symptom

You want to know whether a banner wraps on a phone. The desktop browser window stops shrinking well above phone width, and if you set `width: 358px` on the banner itself, `@media` rules and `window.innerWidth` still describe a desktop. You measured something, but not the phone layout.

The second half of the problem: the banner appears only when something fails, and on your healthy test site nothing does.

## Phone width

Run this in the console of any page on the same tenant:

```js
const f = document.createElement('iframe');
f.src = location.origin + '/sites/your-test-site';
f.style.cssText = 'position:fixed;top:0;left:0;z-index:99999;width:390px;height:844px;background:#fff';
document.body.appendChild(f);
```

Then, once the web part has rendered:

```js
const d = f.contentDocument, w = f.contentWindow;
({ width: w.innerWidth, overflow: d.documentElement.scrollWidth - w.innerWidth, chars: d.body.innerText.length });
```

- `innerWidth` must say 390. That is the proof that media queries see a phone.
- `overflow` above zero means something sticks out sideways.
- **Look at `chars` before you conclude that something is missing.** A page that is still loading has a few hundred characters or fewer; "the banner is not there" and "the app is not there yet" look the same to a selector. Poll for the content instead of trusting one fixed delay.

Two or three frames fit side by side, so you can check several apps in one go. Each frame is a complete page with its own memory cost.

This is a layout check. It does not emulate touch, the user agent or the device pixel ratio.

## An error state on a healthy site

Replace `fetch` in the frame before the web part calls it, and change just the one response you care about:

```js
const timer = setInterval(() => {
  const cw = f.contentWindow;
  if (!cw || cw.location.href === 'about:blank' || cw.__patched) return;
  cw.__patched = true;
  const real = cw.fetch.bind(cw);
  cw.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : (input.url || String(input));
    const method = ((init && init.method) || input.method || 'GET').toUpperCase();
    // Safety net: whatever the app does about the faked state must not reach the server.
    if (method !== 'GET' && /roleassignments|roleinheritance/i.test(url)) {
      return new cw.Response('{}', { status: 429 });
    }
    const res = await real(input, init);
    if (!/\/_api\/web\/lists\?/.test(url) || !res.ok) return res;
    const json = await res.json();
    json.value.forEach(l => { l.HasUniqueRoleAssignments = false; });
    return new cw.Response(JSON.stringify(json), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
}, 5);
setTimeout(() => clearInterval(timer), 8000);
```

- **Block the writes the faked state could trigger.** An app that believes a list is unprotected may try to repair it. Adjust the pattern to what your app writes, and log the blocked calls so you know whether it tried.
- Log how many times you faked the response. Zero means that the patch came too late or the URL did not match, and the clean screen proves nothing.
- Finish with a normal load in a fresh frame. It shows whether the app recovers by itself, which is worth testing too.

## Rules

- Use a test tenant. The app in the frame runs with your account and does everything it does in a tab, including any provisioning.
- If you change a "seen" flag in `localStorage` to bring a dismissed notice back, change only the exact key and restore it afterwards.
- Check `document.visibilityState` first: [a hidden tab gives worthless measurements](measuring-a-page-in-a-hidden-tab.md).
