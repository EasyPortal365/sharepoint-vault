---
title: "`@jest-environment node` at the top of a test changes nothing in an SPFx / Heft project — the compiled file starts with `\"use strict\"`"
short-title: "`@jest-environment` docblock ignored in SPFx / Heft"
summary: Heft runs Jest on the compiled lib-commonjs output, where TypeScript puts `"use strict"` and the module header before your comment, so the per-file environment docblock is never read and the test stays in jsdom (no `crypto.subtle`); polyfill what you need from Node in the test file instead
tags: [tooling, jest, jsdom, testing, spfx, heft, webcrypto]
applies-to: SPFx 1.22 projects that test through Heft (`heft test`, `build:ship` with tests as a release gate) and the rig's jsdom environment; any setup where Jest runs compiled CommonJS rather than the TypeScript source
last-reviewed: 2026-12-12
---

# `@jest-environment node` at the top of a test changes nothing in an SPFx / Heft project — the compiled file starts with `"use strict"`

> **Bottom line.** Jest reads the per-file environment from a docblock that must be the **first** thing in the file. In an SPFx / Heft project Jest does not run your `.ts` file — it runs the compiled `lib-commonjs/**/*.test.js`, and there TypeScript has already put `"use strict";`, `Object.defineProperty(exports, "__esModule", …)` and `require("tslib")` above your comment. The docblock is ignored without any warning and the test keeps running in jsdom. Do not rely on it: fill the missing API from Node at the top of the test file (or in `setupFiles`).
>
> **Ve zkratce.** Jest bere prostředí testu z docblocku, který musí být **úplně první** v souboru. V projektu SPFx / Heft ale jest nespouští tvůj `.ts`, nýbrž přeložený `lib-commonjs/**/*.test.js` – a tam nad tvým komentářem už stojí `"use strict";`, `Object.defineProperty(exports, "__esModule", …)` a `require("tslib")`. Docblock se tiše ignoruje a test dál běží v jsdomu. Nespoléhej na něj: chybějící API doplň z Node na začátku testu (nebo v `setupFiles`).

## Symptom

A test that signs a request with WebCrypto (`crypto.subtle.importKey` / `sign`) fails under `heft test`. The code under test turns the missing API into its own error (here an `auth` error: "the browser cannot sign the request"), so the assertion shows a wrong *result*, not a `ReferenceError`:

```
expect(received).toEqual(expected)
- Array []
+ Array [
+   "auth",
+ ]
```

You add the documented fix to the top of the `.ts` test —

```ts
/**
 * @jest-environment node
 */
```

— rebuild, and the same tests fail the same way.

## Cause

- Jest extracts the docblock with `jest-docblock`, whose pattern is anchored to the start of the file (`/^\s*(\/\*\*?(.|\r?\n)*?\*\/)/` in jest-docblock 29) – only a comment preceded by nothing but whitespace counts.
- Heft compiles `src` to `lib-commonjs` and the rig's Jest config points at the compiled `*.test.js`. The head of the compiled file is:

  ```js
  "use strict";
  Object.defineProperty(exports, "__esModule", { value: true });
  var tslib_1 = require("tslib");
  /**
   * @jest-environment node
   ```

  The comment is no longer first, so the file has no docblock as far as Jest is concerned, and the project-wide environment (jsdom) applies.
- jsdom's `crypto` has only `getRandomValues` – no `crypto.subtle` (checked in jsdom 20.0.3, the version the SPFx 1.22 rig brings with Jest 29.5) – so anything that hashes or signs fails. `TextEncoder` is missing too (see the related article).

## Fix

Fill the gap from Node at the top of the test file — it runs in the compiled output just as well:

```ts
// eslint-disable-next-line @typescript-eslint/no-var-requires
const nodeCrypto = require('crypto') as { webcrypto: Crypto };
// eslint-disable-next-line @typescript-eslint/no-var-requires
const nodeUtil = require('util') as { TextEncoder: typeof TextEncoder };
const g = globalThis as unknown as { crypto?: Crypto; TextEncoder?: typeof TextEncoder };
if (!g.crypto || !g.crypto.subtle) Object.defineProperty(globalThis, 'crypto', { value: nodeCrypto.webcrypto, configurable: true });
if (!g.TextEncoder) g.TextEncoder = nodeUtil.TextEncoder;
```

- `Object.defineProperty` rather than plain assignment: in jsdom `crypto` already exists (with `getRandomValues` only), so define the property instead of relying on assignment to replace it.
- If the module under test touches the API at **import** time, move these lines into a separate module imported first, or into the project's `setupFiles` (see the related article on `TextEncoder`).
- If many suites need a different environment, set `testEnvironment` per project in the Jest config instead of per file.

## How to check you are affected

Open the compiled test (`lib-commonjs/…/<name>.test.js`) and look at its first lines. If anything precedes your `/** @jest-environment … */` comment, the docblock does nothing.

## Related

- [`TextEncoder is not defined` before your first test runs](textencoder-missing-in-jsdom-breaks-a-dependency-at-import.md)
- [Setting `process.env.TZ` inside Jest does not change the time zone](jest-process-env-tz-does-not-change-the-time-zone.md)
