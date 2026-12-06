---
title: "SPFx build:ship from a folder whose path contains a dot directory (.worktree, .cache) finds zero Jest tests and still exits 0"
short-title: "Zero tests from a dot folder"
summary: "An SPFx 1.22 (heft) project built from a git worktree placed in a folder starting with a dot ran Jest with '0 test suites', 'Total: 0', and the build exited 0 with a fresh .sppkg. The same commit in a folder without the dot ran all 739 tests. Heft does not treat zero tests as a failure, so a test gate in the build silently stops gating. Keep repositories and worktrees out of dot folders and assert the test count, not just the exit code."
tags: [spfx, heft, jest, git-worktree, build, testing, ci]
applies-to: SPFx 1.22+ projects built with heft (spfx-web-build-rig) whose release build runs Jest; any repo, worktree or CI checkout path that contains a directory starting with a dot
last-reviewed: 2026-12-06
---

# Zero Jest tests when the project path contains a dot folder

> **Bottom line.** Building an SPFx (heft) project from a path like `D:\work\.wt-myapp\` gave `Run start. 0 test suites` and `Total: 0`, yet `heft test --clean --production` and packaging finished with exit code 0. The identical commit in `D:\work\wt-myapp\` ran 63 suites / 739 tests. If your release build relies on tests as a gate, a dot directory anywhere in the path turns that gate off without a single warning. Never place repos or worktrees in dot folders, and make the build fail when Jest reports zero tests while `src` contains `*.test.*` files.
>
> **Ve zkratce.** SPFx projekt (heft) postavený ze složky, v jejíž cestě je adresář začínající tečkou (`.wt-app`, `.cache`), spustil Jest s nulou testů a build skončil zeleně i s `.sppkg`. Tentýž commit ve složce bez tečky prošel všemi 739 testy. Heft nulu testů za chybu nepovažuje, takže testy jako brána vydání tiše přestanou platit. Repa a worktree nedávej do tečkových složek a hlídej počet testů, ne jen exit kód.

## Symptom

```
[test:jest] Run start. 0 test suites
[test:jest] Tests finished:
[test:jest]   Successes: 0
[test:jest]   Failures: 0
[test:jest]   Total: 0
---- package-solution finished ----
```

Exit code 0, `sharepoint/solution/*.sppkg` and the release assets are produced. Nothing in the log looks like an error.

## What was measured

Same commit, same machine, both builds from a `git worktree` with `node_modules` as a junction to the main checkout:

| Worktree folder | Jest result | Exit |
|---|---|---|
| `...\.wt-myapp` | 0 suites, 0 tests | 0 |
| `...\wt-myapp` | 63 suites, 739 tests | 0 |

So neither the worktree nor the `node_modules` junction is the problem; the dot directory in the path is. The SPFx rig's Jest config uses `roots: ["<rootDir>/lib-commonjs"]` and `testMatch: ["<rootDir>/lib-commonjs/**/*.test.js"]`. Where exactly the dot-folder path gets dropped inside Jest/heft was not traced (likely path matching without the `dot` option).

## Fix

1. Keep repositories, worktrees and CI checkouts out of folders whose name starts with a dot (`.worktrees`, `.cache`, `.tmp`, `.build`).
2. Assert the test count in your build wrapper. A minimal check after a green run:

```js
// out = captured build output, cwd = project folder
const zero = /Run start\.\s*0 test suites|\[test:jest\]\s+Total:\s*0\b/.test(out);
const hasTests = countFiles(path.join(cwd, 'src'), /\.test\.[cm]?[jt]sx?$/) > 0; // skip node_modules
if (zero && hasTests) { console.error('Jest found no tests although src has some - failing the build'); process.exitCode = 1; }
```

3. If you build from a worktree with a `node_modules` junction, remove the junction first (`fs.unlinkSync` or `rmdir` on the link) and only then run `git worktree remove --force`, as a precaution, so no recursive delete can follow the link into the main checkout's `node_modules`.
