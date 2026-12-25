---
title: One import from a CommonJS package index pulls the whole package into your extension bundle
summary: "`import { oneHelper } from '@contoso/utils'` cannot be tree-shaken when the package ships CommonJS; import the module file directly in code that loads on every page, and guard it with a test over the compiled output"
tags: [spfx, webpack, tree-shaking, bundle-size, application-customizer, commonjs]
applies-to: SPFx extensions and library components that consume in-house npm packages compiled to CommonJS (verified on SPFx 1.22.2, webpack 5)
last-reviewed: 2026-12-25
---

# One import from a CommonJS package index pulls the whole package into your extension bundle

> **Bottom line.** An Application Customizer loads on every page, so its bundle size is everybody's page load. If a shared package is compiled to CommonJS, importing one helper from its index makes webpack keep every module the index re-exports. In our case fifteen small helpers cost about 400 kB: importing the module files directly took the shipped bundle from 523 kB to 114 kB minified (136 kB to 37 kB over the wire).
>
> **Ve zkratce.** Application Customizer se načítá na každé stránce, takže velikost jeho bundlu platí každý návštěvník. Když je sdílený balíček přeložený do CommonJS, import jedné funkce z jeho indexu donutí webpack nechat v bundlu všechno, co index vyváží. Patnáct malých funkcí nás stálo asi 400 kB: po přímých importech souborů modulů klesl vydaný bundle z 523 kB na 114 kB (při přenosu ze 136 kB na 37 kB).

## Symptom

A "thin shell" extension that should be a few dozen kilobytes is several hundred. Nothing in its own source explains it, and every import looks harmless.

## Cause

Tree shaking works on ES module syntax (see the [webpack guide](https://webpack.js.org/guides/tree-shaking/)). A package built with `"module": "commonjs"` exposes an `index.js` full of `require()` calls and getters. Webpack can analyse some CommonJS exports, but it has to keep modules whose side effects it cannot rule out, and a re-exporting index references all of them. If that package requires a second one through *its* index, you get both.

## Fix

- In code that loads on every page, import the file, not the index:

  ```ts
  // before – the whole package
  import { listApiBase } from '@contoso/utils';
  // after – one module, same instance as the index would give you
  import { listApiBase } from '@contoso/utils/lib/spHelpers';
  ```

- Type-only imports are free: TypeScript removes them.
- Check what the module file itself requires. A deep import does not help when that file pulls in a big sibling: one of our "write a log entry" modules imported a small read helper from a service that in turn loaded a 117 kB data table. Moving the helper to its own file fixed it.
- Long term, ship ES modules and `"sideEffects": false` in the package. Deep imports are the fix that does not require touching every consumer.

## Keep it fixed

One new import is enough to bring everything back, and nobody notices. A unit test can walk the compiled entry file:

```ts
// top-level require() calls only – dynamic import() compiles to a require inside a function
const re = /^(?:(?:var|const|let) \w+ = )?(?:\w+\.__\w+\()?require\(["']([^"']+)["']\)/gm;
```

Follow the relative paths from the entry point and fail when you meet `@contoso/<package>` without a path behind it. Run it over the **compiled** output: over the sources it reports every type-only import as a false positive.

## Measure without a full build

Compile once with `tsc --module esnext --outDir <temp>` and run webpack in production mode over the single entry file with `@microsoft/*`, `react` and `react-dom` as externals. It takes seconds and is good enough to compare before and after, but it is an estimate: it reported 467 kB and 87 kB where the shipped files were 523 kB and 114 kB. Quote the shipped size, not this one.
