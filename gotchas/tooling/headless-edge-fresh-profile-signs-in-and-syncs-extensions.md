---
title: "Headless Edge with a fresh profile is not clean: it signs in with the Windows account and syncs extensions into your test"
short-title: "A fresh Edge test profile signs itself in"
summary: "Edge started with --headless=new and a brand-new --user-data-dir can sign in with the Windows work account on its own and turn on sync, extensions included. An extension's welcome page can then replace the tab under test. Of 42 leftover test profiles, 23 were signed in and 18 synced everything. Add --disable-sync and --disable-extensions to every direct launch; Playwright and Puppeteer already pass both. The profile stays signed in, so it is still not an anonymous visitor."
tags: [edge, chrome, headless, testing, automation, playwright, extensions]
applies-to: Scripts that start msedge.exe directly (screenshots, PDF export, DevTools-driven tests) on a Microsoft Entra joined Windows machine; Chrome was not measured
last-reviewed: 2026-12-27
---

# Headless Edge with a fresh profile signs in and syncs extensions

> **Bottom line.** A new `--user-data-dir` does not give you a clean Edge. On a Windows machine with a work account, Edge can sign in to the new profile on its own and switch sync on, including extensions. Pass `--disable-extensions --disable-sync` on every direct launch. Playwright and Puppeteer already do; a plain `spawn("msedge.exe", …)` does not.
>
> **Ve zkratce.** Nový `--user-data-dir` neznamená čistý Edge. Na počítači s pracovním účtem se Edge může v novém profilu sám přihlásit a zapnout synchronizaci včetně rozšíření. Ke každému přímému spuštění přidej `--disable-extensions --disable-sync`. Playwright a Puppeteer je dávají samy, prosté spuštění `msedge.exe` ne.

## Symptom

A test drives headless Edge over the DevTools protocol with a new temporary profile. Mid-run, the tab under test shows the welcome page of a browser extension that nobody installed there. The test waits for an element that will never appear.

## What we measured

We read the `Preferences` file of 42 temporary Edge profiles left over from earlier scripts (Edge 155 to 159, Windows 11, Entra joined):

| Check | Profiles |
|---|---|
| Signed in with the work account | 23 |
| Sync set up, "sync everything" on | 18 |

No policy or registry key on the machine forced an Edge extension. One new profile started with both switches (Edge 159) had no sync and no extensions after 75 seconds. It was still signed in.

We did not catch the exact extension install in a surviving profile, so the last step (sync delivered it) is an inference from the settings above.

## Fix

```js
spawnSync(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run',
  '--disable-extensions', '--disable-sync',
  '--user-data-dir=' + tempDir,          // always your own folder, never omit it
  '--screenshot=' + png, url
]);
```

- **Keep the switches in one module** that every script imports, and add a test that fails when a script launches a browser without it.
- **Hold on to the tab you created.** Do not take the first entry from `/json`; another page may have opened.
- **Wait for the output file, not for the process.** On our machine msedge.exe returned exit code 0 after about half a second, and the screenshot appeared 3 to 4 seconds later.
- **Need an anonymous visitor?** The switches do not sign the profile out. Use a new Playwright browser context instead.

## Check a profile yourself

Open `<user-data-dir>/Default/Preferences` (JSON). `account_info` is a non-empty array when an account is signed in. `sync.has_setup_completed` and `sync.keep_everything_synced` show whether sync is on.
