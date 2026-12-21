---
title: Green locally, red in CI – a new npm workspace missing from the lockfile, and tests that read a sibling repository
summary: "In an npm workspaces monorepo (for example shared SPFx packages), a new workspace works locally without a lockfile entry, but `npm ci` in GitHub Actions fails with 'Missing: … from lock file'. Tests that read a sibling repository next to the monorepo pass on your machine and fail in CI, where only one repo is checked out. Catch both before push in a few seconds: `npm ci --dry-run` over the pushed commit's manifests, and run sibling-reading tests through a junction in an empty folder with `--preserve-symlinks`"
tags: [npm, workspaces, package-lock, npm-ci, github-actions, ci, git-hooks, pre-push, tooling, spfx]
applies-to: npm workspaces monorepos built in GitHub Actions (or any CI that checks out a single repository); measured with npm 11.13 / Node 24 on a Windows developer machine and npm 10 / Node 22 on the GitHub runner
last-reviewed: 2026-12-21
---

# Green locally, red in CI – a new npm workspace missing from the lockfile, and tests that read a sibling repository

> **Bottom line.** Two everyday changes pass every local build and test and still break CI. (1) You add a package under `packages/` and do not commit the root `package-lock.json`: locally npm finds the workspace through its symlink, but `npm ci` in CI fails with `Missing: @scope/new-pkg@0.1.0 from lock file`. (2) A test reads a file from a repository *next to* the monorepo (`../other-repo`): it exists on your disk, not in the CI checkout. A full CI run is too slow for a pre-push hook, so measure only these two differences: run `npm ci --dry-run` over the manifests of the commit being pushed, and run sibling-reading tests through a junction in an empty temp folder with `node --preserve-symlinks --preserve-symlinks-main` and `CI=true`. Both checks take seconds.
>
> **Ve zkratce.** Dvě běžné změny projdou lokálním buildem i testy, a přesto shodí CI. (1) Přidáš balíček pod `packages/` a necommitneš kořenový `package-lock.json`: lokálně ho npm najde přes symlink workspace, ale `npm ci` v CI skončí `Missing: @scope/new-pkg@0.1.0 from lock file`. (2) Test čte soubor z repa *vedle* monorepa (`../other-repo`): na tvém disku je, v checkoutu CI ne. Celý běh CI je na hook před pushem moc pomalý, proto měř jen tyhle dva rozdíly: `npm ci --dry-run` nad manifesty pushovaného commitu a testy, které čtou sousední repo, přes junction v prázdné dočasné složce s `node --preserve-symlinks --preserve-symlinks-main` a `CI=true`. Obě kontroly trvají sekundy.

## Symptom

- The CI workflow on `main` fails right after `npm ci`, while `npm run build` and `npm test` passed on your machine minutes earlier.
- The log says: `npm ci can only install packages when your package.json and package-lock.json are in sync … Missing: @scope/new-pkg@0.1.0 from lock file`.
- After fixing the lockfile, the next run fails in a test that reports a missing path such as `../../../../other-repo/…` – a folder that exists on every developer machine but not on the CI runner.

## Cause

- With npm workspaces, a new folder under `packages/` is linked into `node_modules` by a plain `npm install`, and your local tooling resolves it whether or not the lockfile mentions it. `npm ci` is strict: every workspace declared by `package.json` must be in `package-lock.json`, or it refuses to install.
- CI checks out one repository. Any test that climbs out of it (`path.resolve(__dirname, '..', '..', '..', '..', 'other-repo')`) sees nothing there. If the test treats a missing sibling as a failure instead of a skip, it is green only on machines that have the sibling.
- Neither difference shows up in a local run, and repeating the whole CI pipeline before each push (often 10+ minutes) is not realistic.

## Fix

1. **Commit the lockfile with every new workspace.** After adding `packages/new-pkg`, run `npm install` in the monorepo root and commit `package-lock.json` in the same commit.
2. **Tests that read a sibling repo must skip when it is absent** – check `fs.existsSync(...)` (and, if you want the check to stay strict on developer machines, only skip when `process.env.CI` is set).
3. **Pre-push check A – lockfile in sync with the pushed commit.** Copy `package.json`, `package-lock.json` and every `packages/*/package.json` from the commit being pushed (`git show <sha>:<path>`) into a temp folder and run:

   ```sh
   npm ci --dry-run --ignore-scripts --no-audit --no-fund
   ```

   It runs the same sync validation as `npm ci` and fails with the same `Missing: …` message, without touching your real `node_modules`.
4. **Pre-push check B – run sibling-reading tests as CI would see them.** Create an empty temp folder, put a junction (Windows) or symlink to the monorepo inside it, and run each test that climbs out of the repo through that link:

   ```js
   const fs = require('fs'), os = require('os'), path = require('path');
   const { spawnSync } = require('child_process');
   const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-sim-'));
   const link = path.join(tmp, 'my-monorepo');
   fs.symlinkSync(REPO_ROOT, link, 'junction');           // the type is used on Windows only
   const r = spawnSync(process.execPath,
     ['--preserve-symlinks', '--preserve-symlinks-main', path.join(link, relTestPath)],
     { cwd: path.join(link, relPackageDir), env: { ...process.env, CI: 'true' }, encoding: 'utf8' });
   fs.unlinkSync(link);                                   // remove the link FIRST, non-recursively
   fs.rmSync(tmp, { recursive: true, force: true });
   ```

   Without `--preserve-symlinks` Node resolves `__dirname` to the real path and the test still "finds" the sibling repos. Find the tests to run with a pattern that matches four `..` segments (`/(['"]\.\.['"]\s*[,)]\s*){4}|\.\.\/\.\.\/\.\.\/\.\./`).
5. **Wire both into a `pre-push` hook**, keep the hook source in the repository (for example `scripts/hooks/pre-push`) with a small install script, and allow a bypass only with a stated reason in an environment variable.

## Rule of thumb

When local green and CI red keep diverging, do not try to run CI locally – list how your machine differs from the runner (lockfile strictness, what else is on disk, environment variables) and check exactly those differences before push. Self-test the check against the real commits that broke CI: it must reject them and accept the fix.
