---
title: Your ZIP size guard and the library that parses the file do not read the same archive
short-title: A ZIP guard and the parsing library read different archives
summary: "A guard that walks the central directory and sums parts matching a path pattern measures less than SheetJS, mammoth or JSZip actually inflate; stop chasing parser differences and hand the library a re-packed copy built from streamed, counted entries"
tags: [security, office-files, zip, azure-functions, spfx-backend]
applies-to: Node.js services (and browser clients) that extract text from .docx / .xlsx / .pptx
last-reviewed: 2026-12-24
---

# Your ZIP size guard and the library that parses the file do not read the same archive

> **Bottom line.** A decompression-bomb guard is only as good as its agreement with the parser behind it. If the guard reads the archive one way and the library another, every difference is a bypass. Give the library a copy you re-packed yourself from entries you inflated in a stream and counted.
>
> **Ve zkratce.** Ochrana proti nafouknutému archivu platí jen tam, kde čte archiv stejně jako knihovna za ní. Každý rozdíl mezi dvěma čteními je obchvat. Knihovně proto nedávej původní soubor, ale kopii složenou znovu z položek, které jsi rozbalil proudem a spočítal.

Office files are ZIP archives. A service that extracts their text (search enrichment, an AI
assistant reading attachments) typically checks the declared uncompressed size of the XML parts
before it lets a library touch the file. That check is necessary and, on its own, not enough.

## Symptom

A crafted `.docx` / `.xlsx` passes the size guard and still inflates to hundreds of megabytes
inside the parsing library, taking the worker — and every other request on the instance — with it.

## Cause

The guard and the library parse the same bytes with different rules:

| The guard assumed | What the library really does |
|---|---|
| only parts under `xl/` matter in a workbook | **SheetJS inflates every entry** in the archive |
| the main document is `word/document.xml` | **mammoth resolves it through the relationships part** — it may live anywhere under any name, e.g. `word/media/image1.png` |
| the end-of-central-directory record is at the very end | **JSZip finds it behind kilobytes of trailing padding** |
| the declared entry count is the entry count | JSZip keeps reading central headers **while the signature matches**, whatever the count says |
| ZIP64 means “too big, reject” | the library reads ZIP64 happily if your scan missed the sentinel |

Each row is an independent way to put an oversized part where the guard does not look. Patching
them one by one is a race against the next library release.

## Fix

Do not send the original file to the library. Send an archive **you** wrote:

```ts
import JSZip from 'jszip';

async function repack(buf: Buffer, xmlLimit: number): Promise<Buffer | null> {
  const zip = await JSZip.loadAsync(buf);              // one reader of the original; libraries only ever see the copy
  const out = new JSZip();
  let used = 0;
  for (const name of Object.keys(zip.files)) {
    const entry = zip.files[name];
    if (entry.dir) continue;
    const r = await inflateCounted(entry, xmlLimit - used);   // stream, stop when over
    if (r.kind === 'over') return null;                // reject the document
    if (r.kind === 'xml') { used += r.data.length; out.file(name, r.data, { binary: true }); }
    else out.file(name, Buffer.alloc(0), { binary: true });   // images, embeddings: keep the name, drop the bytes
  }
  return out.generateAsync({ type: 'nodebuffer', compression: 'STORE' });
}
```

`inflateCounted` reads `entry.nodeStream('nodebuffer')`, adds up chunk lengths, and settles as
soon as the running total exceeds the remaining room (pause and destroy the stream — do not wait
for `end`). It classifies the entry by **content**: if the first non-whitespace byte is `<`, it
is XML and counts against the cap; anything else is written to the copy empty.

Why this closes the class rather than one case:

- the cap applies to bytes **actually produced**, not to sizes the archive claims;
- there is one cap for the **whole archive**, so it does not matter which path the payload hides under;
- the library can only inflate what you already inflated — its parsing quirks no longer matter.

Keep a cheap pre-check in front (count central-directory signatures and refuse archives with an
absurd number of entries) so that the re-pack itself cannot be turned into the expensive step.

## Notes

- **Decide by content, never by file name or extension.** `image1.png` that starts with `<` is
  a document part as far as the library is concerned.
- **Mark an over-cap file as permanently unreadable** in whatever queue feeds the extractor;
  otherwise a scheduled job retries the same bomb every hour.
- **Tests should build the bypasses**, not just a large file: a payload outside the expected
  folder, a main document under a foreign name, padding after the end record, a lying entry count.
- Text extraction rarely needs the binary parts. If yours does (image OCR), give those their
  own, separate budget instead of exempting them.
- Client-side variant of the same family: [a guard that reads a private JSZip field fails open](../spfx/zip-bomb-guard-reading-a-private-jszip-field.md).
