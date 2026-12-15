---
title: A microphone read through ScriptProcessor loses a third of the audio after about 30 seconds in Chrome
short-title: ScriptProcessor microphone loses audio in a silent AudioContext
summary: An SPFx voice feature that reads the microphone as `MediaStreamSource → ScriptProcessor → destination` produces silent output. Measured in Chrome on Windows, after about 30 seconds that silent AudioContext's clock runs at roughly 0.65× real time. The microphone still delivers 1.0×, so about a third of the samples are dropped. Long sentences survive, but a short "yes" falls under the minimum utterance length and is discarded as a click. Read the track with `MediaStreamTrackProcessor` in Chromium and keep Web Audio only as a fallback.
tags: [spfx, teams, audio, web-audio, microphone, speech]
applies-to: SPFx web parts that capture microphone audio for speech recognition; measured in Chrome on Windows (other Chromium hosts such as Edge and Teams not measured separately)
last-reviewed: 2026-12-15
---

# A microphone read through ScriptProcessor loses a third of the audio after about 30 seconds

> **Bottom line.** If you capture the microphone with `AudioContext` + `createMediaStreamSource` + `ScriptProcessorNode` connected to `destination`, the context outputs silence. In our measurements in Chrome, after about 30 seconds the clock of such a silent context runs at about 0.65× real time. The microphone keeps delivering samples at full speed, so the input FIFO overflows and about a third of the audio is lost. Read the track with `MediaStreamTrackProcessor` (Chromium on the main thread), which delivers at the microphone's pace, and keep Web Audio only as a fallback.
>
> **Ve zkratce.** Mikrofon čtený přes `ScriptProcessor` v `AudioContextu` s tichým výstupem po ~30 s ztrácí třetinu zvuku. Chrome tichý kontext přepne na náhradní výstup s časovačem a jeho hodiny jdou ~0,65× reálného času. Krátké „ano“ pak klesne pod minimum věty a detektor ho zahodí. Čti stopu přes `MediaStreamTrackProcessor`, Web Audio nech jen jako zálohu.

## Symptom

A voice assistant in a web part understands full sentences, but a short "yes" or "ok" is lost at random. It can happen right after the assistant has spoken or five seconds later. The first seconds after the microphone opens are fine.

## Cause

The capture graph never produces audible output: the ScriptProcessor writes zeros to `destination`. What we measured: after roughly 30 seconds of silent output, `context.currentTime` and the `onaudioprocess` rate drop to about 0.65× wall-clock time. Our reading (not confirmed against Chromium source) is that Chrome moves a silent context to a power-saving, timer-driven output. The `MediaStreamAudioSourceNode` is still fed in real time, so the surplus is dropped. A 240 ms word arrives as 140–160 ms of audio. A voice-activity detector with a 180 ms minimum utterance then rejects it.

Measured on a real laptop microphone over 40 seconds (samples delivered per second of wall-clock time):

| Reader | 0–30 s | after 30 s |
|---|---|---|
| ScriptProcessor in a fresh AudioContext | 1.00 | 0.61–0.65 |
| MediaStreamTrackProcessor on the same track | 1.00 | 1.00 |

## Fix

```ts
const track = stream.getAudioTracks()[0];
const Proc = (window as any).MediaStreamTrackProcessor;
if (Proc && track) {
  const reader = new Proc({ track }).readable.getReader();
  (async () => {
    for (;;) {
      const { done, value } = await reader.read();      // AudioData, 10 ms at 48 kHz
      if (done || !value) break;
      const buf = new Float32Array(value.numberOfFrames);
      value.copyTo(buf, { planeIndex: 0, format: 'f32-planar' });
      onChunk(buf, value.sampleRate);
      value.close();                                     // always release AudioData
    }
  })();
} else {
  // fallback for browsers without MediaStreamTrackProcessor on window: AudioContext + ScriptProcessor / AudioWorklet
}
```

Cancel the reader and stop the track when capture ends.

## How to check

- Measure `samples delivered / wall-clock seconds` for at least 40 seconds, not only the first few. A ratio well below 1.0 means audio is being dropped.
- A synthetic test source fed from another AudioContext (`createMediaStreamDestination`) suffers the same throttling. Measure that context too, or your test harness will invent failures of its own.
