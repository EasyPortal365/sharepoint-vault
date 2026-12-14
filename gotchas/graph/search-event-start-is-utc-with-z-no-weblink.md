---
title: Search API events come back in UTC with a trailing Z and no webLink — normalise before merging with calendarView
short-title: Search events are UTC with Z and no webLink
summary: "`/search/query` event `start.dateTime` ends in `Z`, all-day events are local midnight with `Z`, and there is no `webLink` – merging with `calendarView` by link or raw time doubles every meeting"
tags: [graph, search-api, calendar, calendarview, time-zones, deduplication]
applies-to: "Microsoft Graph v1.0 POST /search/query (entityTypes: event) combined with GET /me/calendarView (Prefer: outlook.timezone)"
last-reviewed: 2026-12-14
---

# Search API events are UTC with a trailing Z and have no webLink

> **Bottom line.** If you combine full-text hits from `POST /search/query` (`entityTypes: ["event"]`) with the same meetings read from `/me/calendarView`, you can't match them by `webLink` (Search returns none) or by the raw start string. Search returns `start.dateTime` in UTC **with** a trailing `Z` (`"2026-09-09T06:00:00Z"`), while calendarView with `Prefer: outlook.timezone` returns local time with seven decimals (`"2026-09-09T08:00:00.0000000"`). Convert the Search time to local, but leave all-day events alone: they come back as local midnight with a `Z` (`isAllDay: true`). Then match by subject + local start to the minute.
>
> **Ve zkratce.** Když spojujete výsledky fulltextu z `POST /search/query` (`entityTypes: ["event"]`) s týmiž schůzkami z `/me/calendarView`, nespárujete je podle `webLink` (Search ho nevrací) ani podle surového času začátku. Search vrací `start.dateTime` v UTC **se** „Z“ (`"2026-09-09T06:00:00Z"`), calendarView s `Prefer: outlook.timezone` místní čas se sedmi desetinnými místy (`"2026-09-09T08:00:00.0000000"`). Čas ze Search převeďte na místní, ale celodenní události nechte: chodí jako místní půlnoc se „Z“ (`isAllDay: true`). Pak párujte podle předmětu a místního začátku na minutu.

## Symptom

An assistant answers "which meetings on topic X did I have in the last 5 years?" by merging Search hits (good recall on body text) with a calendarView window (complete within the period). Every meeting appears twice and the computed totals are doubled (6 meetings / 240 min instead of 3 / 120). A first fix that matched on "subject + start to the minute" did not help.

## What the two APIs actually return (captured live, Europe/Prague)

| Meeting | Search `start` | calendarView `start` (Prefer: Europe/Prague) |
|---|---|---|
| Summer meeting | `2026-09-09T06:00:00Z`, `timeZone: "UTC"` | `2026-09-09T08:00:00.0000000` (+2 h) |
| Winter meeting | `2026-12-16T12:00:00Z`, `timeZone: "UTC"` | `2026-12-16T13:00:00.0000000` (+1 h) |
| All-day event | `2026-09-04T00:00:00Z`, `isAllDay: true` | `2026-09-04T00:00:00.0000000` (same day, no shift) |

The Search hits also had **no `webLink`**. The documented sample response for event search shows the same shape (`"dateTime": "2020-06-16T03:30:00Z", "timeZone": "UTC"`) and no link.

## Why it breaks

- Matching by `webLink` never matches, because the Search hit has none.
- Any converter that assumes "UTC without a Z" and passes strings that already contain a `Z` or an offset through unchanged leaves the Search time in UTC. It is then 1–2 h off the calendarView time, and a time-based key never matches.
- A blanket "convert Z to local" shifts all-day events from 00:00 to 01:00/02:00 and creates a new duplicate.
- Side effect: anything that shows the Search start time to a user (or to a model) is off by the UTC offset.

## Fix

```ts
function searchEventLocalStart(start: { dateTime?: string; timeZone?: string } | undefined, isAllDay?: boolean): string {
  const raw = String(start?.dateTime || '');
  if (!raw) return '';
  if (isAllDay) {                       // local midnight sent with a Z – don't shift the day
    const day = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?)/.exec(raw);
    return day ? day[1] : raw;
  }
  const abs = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?)(?:\.\d+)?(Z|[+-]\d\d:?\d\d)$/i.exec(raw);
  if (abs) {                            // explicit UTC / offset → local wall-clock string
    const off = abs[2].toUpperCase() === 'Z' ? 'Z' : abs[2].replace(/^([+-]\d\d)(\d\d)$/, '$1:$2');
    const d = new Date(abs[1] + off);
    return isNaN(d.getTime()) ? raw : toLocalIso(d);   // YYYY-MM-DDTHH:mm:ss in local time
  }
  // no Z/offset: treat "UTC" (or missing zone) as UTC, leave other named zones alone
  if (String(start?.timeZone || 'UTC').toUpperCase() !== 'UTC') return raw;
  const d = new Date(raw.slice(0, 19) + 'Z');
  return isNaN(d.getTime()) ? raw : toLocalIso(d);
}

// Same meeting from both sources: subject + local start to the minute
const key = (title: string, localStart: string) =>
  title.trim().toLowerCase().replace(/\s+/g, ' ') + '|' + localStart.slice(0, 16);
```

Pass `isAllDay` from the Search resource (`resource.isAllDay`) and mark the hit as all-day too, so duration totals can skip it.

## How to verify before you fix

Don't guess which difference matters. In the browser, wrap `window.fetch` for one turn and log only `subject`, `start.dateTime`, `start.timeZone` and `isAllDay` from both `search/query` and `calendarView` responses. Compare the same meeting in summer, in winter and as an all-day event. Write the unit tests on those captured shapes, including the trailing `Z` and the missing `webLink`.

## Related

- [Use the Microsoft Search API to search Outlook calendar events](https://learn.microsoft.com/en-us/graph/search-concept-events) – the sample response shows `"dateTime": "2020-06-16T03:30:00Z", "timeZone": "UTC"` and no `webLink`.
- `/me/calendarView` rejects a range longer than 1825 days in one request (observed error: "Maximum number of days: 1825"). Read long periods in chunks of a year or less.
