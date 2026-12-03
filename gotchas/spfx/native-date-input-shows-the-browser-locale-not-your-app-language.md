---
title: A native date input shows the browser's date format, not your app's language
short-title: Native date input follows the browser locale
summary: "`<input type=\"date\">` formats the date by the browser locale (in our Chrome test `lang` changed nothing), so a Czech user with an English Chrome reads 12/04/2026 as 12 April when it holds 4 December"
tags: [spfx, react, forms, dates, i18n]
applies-to: SharePoint Framework web parts and any web app with a non-English UI
last-reviewed: 2026-12-03
---

# A native date input shows the browser's date format, not your app's language

> **Bottom line.** `<input type="date">` (and `datetime-local`) formats its value by the browser locale (MDN). In our Chrome test the `lang` attribute, the SharePoint site language and CSS changed nothing. In a non-English app, users with an English browser see `12/04/2026` and read it day-first — 12 April — while the field holds 4 December. Show dates in your own text field and keep the native control only as the picker.
>
> **Ve zkratce.** Nativní pole pro datum ukazuje formát jazyka prohlížeče, ne aplikace, a atribut `lang` to v našem testu v Chromu nezměnil. Uživatel české aplikace s anglickým Chromem vidí „12/04/2026“ a čte 12. dubna, i když je v poli 4. prosince. Datum zobrazuj ve vlastním textovém poli a nativní pole nech jen jako kalendář.

## Symptom

A user reports that the dates are "completely wrong": an AI step was told "by the end of the week" in a meeting held on Tuesday 1 December, and the task shows `12/04/2026`. The stored value is `2026-12-04` — Friday, exactly right. The user reads it as 12 April.

Nothing in the data, the date maths or the AI output is wrong. The bug looks like one, so it tends to get debugged in the wrong place.

## Cause

The display format of the native date control comes from the browser's locale – MDN: the displayed date "is formatted based on the locale of the user's browser", while the value is always `yyyy-mm-dd` ([MDN, `<input type="date">`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/date)). Chrome with English UI shows `MM/DD/YYYY`. In our test (Chrome, December 2026) neither `lang="cs"` on the element or the page, nor the SharePoint regional settings, changed it. Your code reads and writes ISO, so it never sees the problem.

## Fix

Render the date yourself and use the native control only as the calendar popup:

```tsx
// Visible: a text field in the app language ("Fri 4 Dec 2026", "pá 4. 12. 2026").
<input type="text" value={formatted} onChange={e => setText(e.target.value)} onBlur={commit} />
<button type="button" onClick={() => nativeRef.current?.showPicker?.()} aria-label="Pick from calendar" />
// Hidden: the native control, used only for its picker.
<input ref={nativeRef} type="date" value={iso} tabIndex={-1} aria-hidden="true"
  style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: 1, opacity: 0, pointerEvents: 'none' }}
  onChange={e => commitIso(e.target.value)} />
```

Things that matter in practice:

- **Commit on blur, Enter or picker change — not on every keystroke.** Parsing while the user types can turn a half-typed `4.12.2` into the year 2002.
- **Parse day-first for numeric input** in European languages, accept ISO, and reject impossible dates (`30.2.`) instead of letting `Date` roll them over.
- **Show the weekday.** "Fri 4 Dec" lets a user check "by the end of the week" at a glance.
- **Keep the same contract as the native field** — emit `YYYY-MM-DD` or `''`, and pass an object with `target.value` to `onChange` — so replacing dozens of fields is a mechanical find-and-replace.
- `showPicker()` is available across current browsers ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/showPicker)), but only inside a user gesture – call it from the button's click handler, not after an `await`. Fall back to `focus()` + `click()` where it is missing or throws.
- **Date and time fields have the same problem, plus a 12-hour clock.** `datetime-local` and `type="time"` also follow the browser locale (MDN), so an English Chrome shows `12/04/2026, 02:30 PM`. Use the date field above plus a plain text field for the time in 24-hour form (accept `14:30`, `14.30`, `1430`, reject `2:30 PM`), and emit `YYYY-MM-DDTHH:mm` only when both parts are filled – `''` otherwise, as the native field does.
- **Tests written against the native field can silently pass the wrong date.** A helper that only sets `value` and fires `input` no longer saves anything, because the text field commits on blur – the form then submits its default day. Fire `focusout` after typing, in a separate `act()` (with React 17 the blur handler otherwise still sees the old text). Tests that set the hidden native input and fire `input`/`change` keep working.

## When someone reports wrong dates

Before you debug the calculation, check how the user reads the field: work out the weekday of the stored value and ask whether they read the date month-first or day-first.
