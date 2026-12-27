---
title: The first sound after about ten seconds of silence starts 1–2 seconds late in Chrome, even when the audio is already downloaded
short-title: First sound after silence starts late
summary: A spoken reply in a web part felt slow although the MP3 was ready. After 12 seconds of silence the next clip started 1.4–2.2 seconds late in our measurement, most likely because the browser has to reopen the audio output; `playing` fires before playback moves. Play a short silent clip while the user is still talking, stream the reply with MediaSource, and measure the start by the first change of `currentTime`.
tags: [spfx, audio, text-to-speech, speech, performance]
applies-to: Web parts that play short audio (text-to-speech replies, alerts); measured in headless Chrome on Windows with muted output, other browsers and audio devices not measured
last-reviewed: 2026-12-27
---

# The first sound after silence starts late in Chrome

> **Bottom line.** When a page has been silent for a while, the next `audio.play()` can start late: `currentTime` stays at 0 although the element is playing. We measured 1.4–2.2 seconds after 12 seconds of silence and under 0.2 seconds after 3 seconds. Our reading, not confirmed against Chromium source, is that the browser releases the audio output when idle and has to reopen it. If you know a sound is coming, play a quarter of a second of silence first, for example when the user starts talking. Do not trust the `playing` event as the moment the user hears something.
>
> **Ve zkratce.** Po delším tichu může první `play()` začít pozdě: `currentTime` stojí na nule, naměřeno 1,4–2,2 s po 12 s ticha. Prohlížeč nejspíš uvolní výstup zvuku a musí ho znovu otevřít (náš výklad, ne ověřený ve zdrojovém kódu). Když víš, že zvuk přijde, přehraj předem čtvrt vteřiny ticha, třeba když uživatel začne mluvit. Událost `playing` neznamená, že už je něco slyšet.

## Symptom

A voice assistant answers with text-to-speech. The network tab shows the MP3 arriving quickly, but the first syllable comes noticeably later. Sentences that follow immediately start without delay, so the problem looks random.

## Measurement

The same 0.35 s WAV, played from a blob URL, with different pauses before it:

| Silence before | Time until the clip ended |
|---|---|
| 12 s | 2.5 s and 1.8 s |
| 0 s | 0.5 s |
| 3 s | 0.5 s |

During the slow starts `currentTime` stayed at 0 for 1.4–2.2 s, although the element was playing. The test ran in headless Chrome on one Windows machine. A real output device, especially a Bluetooth headset, may behave differently, so measure on your own hardware.

## Fix

In our voice feature the clip that woke the output started after 1.3 s, and the next ones within about 0.1–0.2 s. Wake the output while the user is still talking or while you wait for the server:

```ts
// 0.25 s of silence as an 8-bit, 8 kHz WAV
function silentWav(): Blob {
  const n = 2000;
  const b = new Uint8Array(44 + n);
  const v = new DataView(b.buffer);
  const put = (at: number, s: string): void => { for (let i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i); };
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  put(36, 'data'); v.setUint32(40, n, true);
  b.fill(128, 44);                       // 128 = silence in unsigned 8-bit PCM
  return new Blob([b], { type: 'audio/wav' });
}

export function wakeAudio(): void {
  const url = URL.createObjectURL(silentWav());
  const a = new Audio(url);
  a.onended = () => URL.revokeObjectURL(url);
  a.play().catch(() => URL.revokeObjectURL(url));   // autoplay blocked: nothing to wake
}
```

Two more things shorten the wait:

- **Do not wait for the whole file.** Text-to-speech services send the first bytes long before the last. With an Azure HD voice we saw the first chunk after about 0.3 s and the complete sentence after 0.6–1.8 s. Where `MediaSource.isTypeSupported('audio/mpeg')` is true, append the chunks as they arrive; otherwise play the whole file.
- **Request the audio as soon as the text is known**, not after a filler sentence such as "Let me check" has finished.

## How to check

Poll `currentTime` every few milliseconds after `play()` and record when it first moves. Test with at least 12 seconds of silence before the sound; a test that plays clips back to back never shows the problem.
