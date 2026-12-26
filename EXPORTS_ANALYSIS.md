# Export Options Analysis

## Scope

This review covers the Android app's PDF export screen and related export capabilities found in the shared PdfCraft project. It distinguishes options a user can choose in the Android UI from formats supported by lower-level project components. TIFF, text/document formats, form-data formats, and basic image settings have now been added to the Android export flow. This is a source-code review and implementation summary; it does not claim runtime or device verification.

## Android export options currently available

The Android export screen has three tabs, **Document**, **Image**, and **Form data**, with **15 selectable output types total**:

| Group | Type shown in the app | File extension | What it does |
|---|---|---:|---|
| Document | Word | `.docx` | Converts PDF content into an editable Word document. |
| Document | Rich Text Format | `.rtf` | Exports document content in RTF. |
| Document | Excel | `.xlsx` | Converts PDF content into an editable spreadsheet. |
| Document | PowerPoint | `.pptx` | Converts PDF content into an editable presentation. |
| Document | HTML | `.html` | Exports styled HTML with inline images. |
| Document | Markdown | `.md` | Exports reading content with Markdown formatting; images are omitted. |
| Document | Plain text | `.txt` | Exports reading-order text with page breaks. |
| Image | JPEG | `.jpg` | Renders selected PDF pages as JPEG images. |
| Image | PNG | `.png` | Renders selected PDF pages as PNG images. |
| Image | TIFF | `.tif` | Renders selected PDF pages as TIFF images using the shared engine encoder. |
| Form data | CSV | `.csv` | Exports fillable form fields as CSV. |
| Form data | XFDF | `.xfdf` | Exports form fields and comments in XFDF. |
| Form data | FDF | `.fdf` | Exports form fields and comments in FDF. |
| Form data | XML | `.xml` | Exports fillable form fields as XML. |
| Form data | Tab-delimited text | `.tsv` | Exports fillable form fields as tab-separated values. |

Document and form-data exports use the existing engine tools. Image exports let the user select pages and then save them to Pictures or share them. Image resolution can be set to 200 or 300 DPI. JPEG quality can be set to 90% or 100%. JPEG and PNG use Android bitmap encoding; TIFF uses the shared engine's TIFF encoder through the mobile bridge. The selected image format is remembered. If a PDF disallows copying, the screen blocks text and form-data export and directs the user toward page images, subject to the document's security behavior.

## Other export capabilities found in the project

These exist in project components but are not choices on the Android export screen reviewed above:

| Capability | Formats or output | Availability note |
|---|---|---|
| Shared engine page-image export | PNG, JPEG, TIFF | TIFF is now exposed in the Android image export screen. |
| Form and comment data exchange | XFDF, FDF, XML, XDP, CSV, tab-delimited text (`TXT`/`TSV`) | Android exposes XFDF, FDF, XML, CSV, and TSV. XDP is not surfaced because the app bridge does not currently identify XFA documents. |
| PDF attachment extraction | Original attachment files | The Android bridge includes an attachment-extraction command/API; this is a separate file extraction action, not a conversion choice in the export screen. |
| Office conversion intermediate | HTML | The shared comparison/export layer includes HTML output, used as an intermediate/fallback path; it is not presented as an Android export option. |
| Measurement data | CSV | The measurement module documents CSV export in its desktop panel and automation. This is a specialized measurement export, not general PDF conversion in Android. |

The project also supports creating, extracting, protecting, and otherwise manipulating PDFs. Those actions produce or modify PDFs, but they are not counted as distinct format choices in the Android **Export as** screen.

## Suggested additional options

Prioritize additions according to user demand and conversion quality:

1. **CSV table extraction** — the current CSV option exports form fields, not tables detected in page content. A separate table-to-CSV feature could help with invoices and reports, but should be described as best-effort because PDFs do not reliably encode rows and columns.
2. **XDP form-data export** — this format exists in the engine but should only be offered for XFA forms. The app needs to detect that condition before showing it.
3. **More DPI presets and size feedback** — the UI now offers 200 and 300 DPI. Consider a screen preset and archival resolution, with a size warning for large page selections.

## Recommendation

The Android app now exposes 15 output choices across documents, images, and form data. CSV and TSV choices are specifically for form fields; table extraction remains a separate feature. The existing image page picker supports choosing individual pages, and the newly added DPI and JPEG quality choices keep the current export flow intact.

## Source locations reviewed

- `apps/pdfcraft-android/android/app/src/main/java/io/github/artcraftandroid/pdfcraft/ui/ToolScreens.kt` — Android export tabs and selectable formats.
- `apps/pdfcraft-android/android/app/src/main/java/io/github/artcraftandroid/pdfcraft/ui/AppViewModel.kt` — Office conversion, image rendering, page selection, saving, and sharing behavior.
- `apps/pdfcraft-android/src/lib.rs` and `crates/engine/src/session/files.rs` — TIFF page export bridge from Android to the shared engine encoder.
- `crates/engine/src/export.rs` — shared image export formats, including TIFF.
- `crates/engine/src/session/files.rs` and `crates/xfdf/README.md` — engine form/comment data export and supported data formats.
- `apps/pdfcraft-android/src/lib.rs` and `crates/organize/src/attachments.rs` — mobile bridge and attachment-related capabilities.
- `crates/measure/README.md` — specialized measurement CSV export.

---

**Implementation status:** TIFF, HTML, Markdown, plain text, CSV, TSV, XML, XFDF, and FDF are wired into the Android export screen. Image export offers 200/300 DPI and 90/100% JPEG quality choices. XDP, table extraction, and higher resolution presets remain future suggestions.
