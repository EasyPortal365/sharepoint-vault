---
title: SharePoint Search finds text in image files, but not in scanned PDFs or pictures inside a PDF
short-title: Search reads image files, not scans and pictures inside PDFs
summary: "Measured: words from standalone PNG/JPG files were searchable, a value that exists only in a picture inside a PDF was not, and scanned PDFs had no searchable text. A search-then-read RAG pipeline can't find such a document by that value; turn on SharePoint OCR (pay-as-you-go) or transcribe the pages into a crawled column"
tags: [search, rag, images, ocr, ai, pdf]
applies-to: SharePoint Online Search (crawler, /_api/search/query) and RAG pipelines grounded on it
last-reviewed: 2026-12-23
---

# SharePoint Search finds text in image files, but not in scanned PDFs or pictures inside a PDF

> **Bottom line.** Search found the words in standalone image files (PNG, JPG) in our tenant. It did not find a value that exists only in a picture inside a PDF, and it had no text for scanned PDFs. A search-then-read RAG pipeline can't find such a document by that value, and an LLM re-ranker may drop it because it scores text-layer snippets. Turn on SharePoint's OCR service (pay-as-you-go) or transcribe the pages into a crawled column.
>
> **Ve zkratce.** Slova v samostatných obrázcích (PNG, JPG) hledání v našem tenantu našlo. Hodnotu, která je jen na obrázku uvnitř PDF, nenašlo a u naskenovaných PDF nemělo žádný text. RAG pipeline „vyhledej a přečti“ takový dokument podle té hodnoty nenajde a LLM re-ranker ho může zahodit, protože hodnotí úryvky z textové vrstvy. Zapněte službu OCR v SharePointu (platí se podle využití), nebo přepište text stránek do sloupce, který se crawluje.

## Symptom

A user asks about something that demonstrably *is* in a document — a discount code on a
flyer inside a PDF, a number on a scanned page. Search returns nothing useful, and an AI
assistant grounded on Search answers "I could not find that", **while listing the very
document among its sources**.

## What was measured

SharePoint Online, one tenant, 2026-12-23:

| Where the text is | Result |
|---|---|
| Standalone PNG/JPG files | 83 of 83 tested files were found by a word taken from the picture (not from the file name or title). SharePoint had filled the `MediaServiceOCR` field on 87 of 90 image files |
| Picture inside a PDF that also has a text layer | The code printed only in the picture: **0 hits**. A word from the text layer of the same file: found |
| Scanned PDF (no text layer) | Two scans: the file is in the index, but the result has no text snippet, and common words from such documents don't match it |

Not measured: pictures embedded in Word, PowerPoint and Excel files. We also didn't check whether
the tenant has pay-as-you-go OCR turned on, so test your own tenant before you rely on any row.

## Cause

For a PDF, the index had only the **text layer**. A scanned page or a flyer placed in a PDF is
pixels, so:

- keyword search cannot match on words that appear only in the picture;
- a RAG pipeline that (a) searches by keyword and (b) reads the top hits is therefore
  in a **closed loop**: the document it could read is one it can never find by that value.

Image files are different: SharePoint runs its own text recognition on them after upload and stores
the result with the file. Microsoft lists OCR among the
[post-processing steps, which can take up to 24 hours](https://learn.microsoft.com/troubleshoot/sharepoint/lists-and-libraries/file-post-processing-takes-up-to-24-hours).

The trap is that the PDF *does* surface for unrelated reasons (recency listings,
fallback result sets, another matching phrase), so the failure reads as "the AI is bad at
reading", not as "the index does not contain that text".

## What to do

**1. Do not let the fallback path skip deep reading.** If keyword search returns nothing
and you fall back to "most recent documents in scope", read the top few **in full**
(including image transcription) instead of showing snippets. That covers the ad-hoc case.

**2. Get the text into the index.** There are two ways:

- **SharePoint's own OCR service.** It covers images, scanned and hybrid PDFs, and pictures embedded
  in Word, PowerPoint and Excel, and the text goes into the search index. It is billed as you go and
  only processes files [uploaded after you turn it on](https://learn.microsoft.com/microsoft-365/documentprocessing/ocr-overview).
- **Your own transcription.** Extract the images, transcribe them (OCR or a vision model), and write
  the result into a **crawled managed property** on the item, e.g. a plain text column you provision
  yourself:

```
Doc → extract embedded images (pdfjs-dist / OOXML unzip)
    → transcribe (vision / OCR)
    → write into a text column on the list item  ← this IS indexed
```

Site columns are crawled, so from the next crawl the words in the picture are searchable
like any other text. This also fixes scanned PDFs that are already in the library.

**3. Beware the re-ranker.** If you use an LLM to pick which hits to read in depth, it
scores them from **search snippets** — which come from the text layer. A document whose
answer lives only in an image looks irrelevant and gets dropped exactly when it matters.
On the fallback path, rank by date (or another content-independent signal) instead.

## Do not reach for

- **The paid OCR service** as an assumption. It needs pay-as-you-go billing, so a product that
  relies on it won't work in a tenant that hasn't turned it on. Own extraction keeps it available
  everywhere.
- **"Just tell users to attach the file."** It works, but only for users who already know
  which document holds the answer — the ones who need search the least.

## How to confirm it in two minutes

Take a PDF whose key value exists only in a picture, then compare:

```
/_api/search/query?querytext='"<value from the image>"'   → no hit
/_api/search/query?querytext='"<phrase from the text>"'   → hit
```

Two queries against the same file settle whether you are looking at an indexing gap or a
retrieval bug — and stop you from tuning the retriever for a problem it cannot solve.
