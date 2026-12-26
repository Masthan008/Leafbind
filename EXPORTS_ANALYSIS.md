# Export Options Analysis

## Scope

This review covers the Android app's PDF export screen and related export capabilities found in the shared PdfCraft project. It distinguishes options a user can choose in the Android UI from formats supported by lower-level project components. The reviewed export additions are now implemented in the Android export flow. This is a source-code review and implementation summary; it does not claim runtime or device verification.

## Android export options currently available

The Android export screen has three tabs, **Document**, **Image**, and **Form data**, with **17 selectable output types for XFA documents and 16 for other PDFs**:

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
| Form data | Detected tables CSV | `.csv` | Detects text tables on PDF pages and exports each table as CSV rows. |
| Form data | XFDF | `.xfdf` | Exports form fields and comments in XFDF. |
| Form data | FDF | `.fdf` | Exports form fields and comments in FDF. |
| Form data | XML | `.xml` | Exports fillable form fields as XML. |
| Form data | Tab-delimited text | `.tsv` | Exports fillable form fields as tab-separated values. |
| Form data | XDP (XFA documents only) | `.xdp` | Exports the XFA form data package; shown only when the open document has XFA data. |

Document and form-data exports use the existing engine tools. Image exports let the user select pages and then save them to Pictures or share them. Image resolution can be set to 100, 200, 300, or 600 DPI. The screen estimates uncompressed output size for all pages at the selected DPI and warns when the estimate reaches 100 MB. JPEG quality can be set to 90% or 100%. JPEG and PNG use Android bitmap encoding; TIFF uses the shared engine's TIFF encoder through the mobile bridge. The selected image format is remembered. If a PDF disallows copying, the screen blocks text and form-data export and directs the user toward page images, subject to the document's security behavior.

## Other export capabilities found in the project

These exist in project components but are not choices on the Android export screen reviewed above:

| Capability | Formats or output | Availability note |
|---|---|---|
| Shared engine page-image export | PNG, JPEG, TIFF | TIFF is now exposed in the Android image export screen. |
| Form and comment data exchange | XFDF, FDF, XML, XDP, CSV, tab-delimited text (`TXT`/`TSV`) | Android exposes XFDF, FDF, XML, CSV, TSV, and XDP for XFA documents. |
| PDF attachment extraction | Original attachment files | The Android bridge includes an attachment-extraction command/API; this is a separate file extraction action, not a conversion choice in the export screen. |
| Office conversion intermediate | HTML | The shared comparison/export layer includes HTML output, used as an intermediate/fallback path; it is not presented as an Android export option. |
| Measurement data | CSV | The measurement module documents CSV export in its desktop panel and automation. This is a specialized measurement export, not general PDF conversion in Android. |

The project also supports creating, extracting, protecting, and otherwise manipulating PDFs. Those actions produce or modify PDFs, but they are not counted as distinct format choices in the Android **Export as** screen.

## Recommendation

The Android app now exposes table-to-CSV extraction, XDP for detected XFA documents, and 100/200/300/600 DPI image presets with size estimates and a large-output warning. Form-data CSV and detected-table CSV are separate choices. Table extraction uses the project's existing geometry-based table detector, so results remain best-effort for PDFs whose visual tables have unclear text alignment.

## Source locations reviewed

- `apps/pdfcraft-android/android/app/src/main/java/io/github/artcraftandroid/pdfcraft/ui/ToolScreens.kt` — Android export tabs and selectable formats.
- `apps/pdfcraft-android/android/app/src/main/java/io/github/artcraftandroid/pdfcraft/ui/AppViewModel.kt` — Office conversion, image rendering, page selection, saving, and sharing behavior.
- `apps/pdfcraft-android/src/lib.rs` and `crates/engine/src/session/files.rs` — TIFF page export bridge from Android to the shared engine encoder.
- `crates/export/src/lib.rs` — shared detected-table API used by the Android table-to-CSV export path.
- `crates/engine/src/export.rs` — shared image export formats, including TIFF.
- `crates/engine/src/session/files.rs` and `crates/xfdf/README.md` — engine form/comment data export and supported data formats.
- `apps/pdfcraft-android/src/lib.rs` and `crates/organize/src/attachments.rs` — mobile bridge and attachment-related capabilities.
- `crates/measure/README.md` — specialized measurement CSV export.

---

**Implementation status:** All three remaining suggestions are implemented: detected tables export to CSV, XDP is shown only for XFA documents, and image export has four DPI presets with an all-pages size estimate and large-output warning. JPEG quality remains selectable at 90% or 100%. No items from the three remaining suggestions are outstanding.
