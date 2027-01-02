---
title: The SPFx rig collects Jest coverage by default, and a large project runs out of memory after every test has passed
short-title: Default Jest coverage exhausts the build's memory
summary: "`collectCoverage: true` in the SPFx web build rig keeps the source text of every module each test file loaded in the main Heft process; turn it off when nobody reads the report"
tags: [spfx, heft, jest, build, memory]
applies-to: SharePoint Framework 1.22 (Heft), heft-jest-plugin 1.x, Jest 29
last-reviewed: 2027-01-02
---

# All tests are green, then the build dies with "JavaScript heap out of memory"

> **Bottom line.** The Jest configuration your SPFx project inherits from `@microsoft/spfx-web-build-rig` switches code coverage on. Every test file then sends the full text of all the modules it loaded to the main process, which holds everything until the end of the run. In a big project that alone can exceed Node's heap limit. If nobody reads the coverage report, turn it off – raising the heap limit only postpones the crash.
>
> **Ve zkratce.** Konfigurace testů, kterou SPFx projekt dědí, zapíná měření pokrytí kódu. Každý testový soubor pak posílá hlavnímu procesu celý text všech načtených modulů a ten ho drží až do konce. U velkého projektu stavba spadne na paměť, i když všechny testy prošly. Když výsledek nikdo nečte, měření vypněte, vyšší strop paměti problém jen odloží.

## Symptom

```
[test:jest] Tests finished:
[test:jest]   Failures: 0
<--- Last few GCs --->
FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory
```

The crash comes right after the summary, or somewhere in the middle of the run when the machine is busier. Running a few tests on their own always works, so it looks like a leak in one of the tests.

## Cause

`profiles/default/config/jest.config.json` in the rig contains:

```jsonc
"collectCoverage": true,
"coverageProvider": "v8"
```

With the V8 provider, Jest's worker returns the coverage ranges **and** the transformed and original source of each module for every test file. `CoverageReporter` pushes all of it into one array and merges it when the run completes. Nothing is shared between test files: a module imported by 200 test files is stored 200 times. The Heft process is also the one that has just finished TypeScript, ESLint and webpack, so it enters the test phase with little headroom.

## What to do

Turn coverage off in the project's own `config/jest.config.json`; it overrides the rig:

```jsonc
{
  "extends": "@microsoft/spfx-web-build-rig/profiles/default/config/jest.config.json",
  "collectCoverage": false
}
```

Or pass the switch on the command line:

```
heft test --clean --production --disable-code-coverage
```

Mind where it lands. If your npm script is a chain such as `heft test … && heft package-solution …`, then `npm run ship -- --disable-code-coverage` appends the switch to the **last** command, not to the tests.

## Measured

One project with 335 test files, 3,443 tests and two workers, on the same laptop:

| | Coverage on | Coverage off |
|---|---|---|
| Main process during the test phase | hit the 4 GB heap limit | flat at 2.7 GB |
| Test phase | 550 s (an earlier build that fitted) | 214 s |
| Tests run / failed | 3,443 / 0 | 3,443 / 0 |

Part of the speed-up may come from the laptop running at a different clock speed. The flat memory line does not.

## Notes

- Before turning it off, search your pipeline for `jest-output/coverage`, `cobertura` and coverage thresholds. If something reads them, collect coverage in a separate run.
- To tell this apart from a real leak, sample the memory of the main Heft process, not the workers: with coverage on it climbs with every finished test file, without it the line is flat.
