<div align="center">

<img src="assets/app-icon/leafbind/leafbind-rounded-512.png" alt="Leafbind app icon" width="116" />

# Leafbind

**A fast, private, local-first PDF reader, annotator, signer, and editor for Android.**

Built with a **Kotlin / Jetpack Compose** UI powered by the open-source [**PdfCraft**](https://github.com/storytold/pdfcraft) Rust engine.  
*No accounts. No cloud uploads. Everything stays on your device.*

<p>
  <a href="https://github.com/Masthan008/Leafbind/releases">
    <img src="https://img.shields.io/badge/Releases-GitHub-0265DC?style=for-the-badge&logo=github&logoColor=white" alt="Get it on GitHub" />
  </a>
</p>

<p>
  <img alt="Engine: Rust" src="https://img.shields.io/badge/engine-Rust-0F172A?style=flat-square&logo=rust&logoColor=white" />
  <img alt="UI: Kotlin and Jetpack Compose" src="https://img.shields.io/badge/UI-Kotlin%20%C2%B7%20Compose-0265DC?style=flat-square&logo=kotlin&logoColor=white" />
  <img alt="Min SDK: Android 10 (API 29)" src="https://img.shields.io/badge/min-Android%2010%20(API%2029)-1E40AF?style=flat-square" />
  <img alt="Target SDK: Android 16 (API 36)" src="https://img.shields.io/badge/target-Android%2016%20(API%2036)-1E40AF?style=flat-square" />
  <img alt="License: MIT OR Apache-2.0" src="https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-0F766E?style=flat-square" />
  <img alt="Status: Beta" src="https://img.shields.io/badge/status-beta-60A5FA?style=flat-square&labelColor=0F172A" />
</p>

<p>
  <a href="#highlights">Highlights</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#features">Features</a> ·
  <a href="#build--releases">Build &amp; Releases</a> ·
  <a href="#translating">Translating</a> ·
  <a href="#credits--license">License</a>
</p>

</div>

---

## Highlights

| | |
|---|---|
| **🔒 100% On-Device** | Zero accounts, telemetry, or cloud sync. Documents open locally and save incrementally back to the file. |
| **📖 Comfortable Reading** | Continuous, single-page, or two-page spreads, reflowed Reading Mode, Night Mode, E-ink mode, and background Read Aloud with live word highlighting. |
| **✍️ Annotate, Fill & Sign** | Notes, voice comments, highlights, markup, drawing with shape snapping & eraser, JS-capable forms, Fill & Sign, and `.p12`/`.pfx` digital signatures. |
| **🛠️ Full PDF Toolkit** | Edit text & images, organize & crop pages, compress, combine, password-protect, scan with preview, run offline OCR, and export to Office/image formats. |

---

## Screenshots

### Home & Themes

<div align="center">
<table>
  <tr>
    <td align="center"><img src="docs/images/home.png" alt="Leafbind Home screen in dark theme with the cobalt Leafbind logo, quick tool tiles, and Recent files" width="220" /></td>
    <td align="center"><img src="docs/images/light-home.png" alt="Leafbind Home screen in light theme" width="220" /></td>
    <td align="center"><img src="docs/images/tools.png" alt="Leafbind Tools tab categorized into All, Read, Create, Edit, and Convert" width="220" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Home (Dark theme)</sub></td>
    <td align="center"><sub>Home (Light theme)</sub></td>
    <td align="center"><sub>All tools, grouped by task</sub></td>
  </tr>
</table>
</div>

### Reading & Navigation

<div align="center">
<table>
  <tr>
    <td align="center"><img src="docs/images/viewer.png" alt="Leafbind viewer displaying the Leafbind Showcase cover" width="220" /></td>
    <td align="center"><img src="docs/images/scripts.png" alt="Twelve writing systems, vertical Japanese, mixed-direction text, and color emoji rendered in Leafbind" width="220" /></td>
    <td align="center"><img src="docs/images/light-viewer.png" alt="Leafbind viewer in light theme" width="220" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Viewer &amp; quick toolbar</sub></td>
    <td align="center"><sub>World scripts, vertical CJK &amp; emoji</sub></td>
    <td align="center"><sub>Light viewer theme</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/reading-mode.png" alt="Reflowed Reading Mode on Leafbind" width="220" /></td>
    <td align="center"><img src="docs/images/night-mode.png" alt="Night Mode inverting page colors for dark-room reading" width="220" /></td>
    <td align="center"><img src="docs/images/pages.png" alt="Pages thumbnail grid showing the Leafbind Showcase cover and pages" width="220" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Reading Mode (reflowed text)</sub></td>
    <td align="center"><sub>Night Mode</sub></td>
    <td align="center"><sub>Pages thumbnail grid</sub></td>
  </tr>
</table>
</div>

<div align="center">
<table>
  <tr>
    <td align="center"><img src="docs/images/bookmarks.png" alt="Bookmarks and Table of Contents sheet over the Leafbind Showcase cover" width="220" /></td>
    <td align="center"><img src="docs/images/read-aloud.png" alt="Read aloud highlighting words inline while reading" width="220" /></td>
    <td align="center"><img src="docs/images/read-aloud-player.png" alt="Full Read aloud player showing leafbind-showcase" width="220" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Contents &amp; custom bookmarks</sub></td>
    <td align="center"><sub>Read aloud with word tracking</sub></td>
    <td align="center"><sub>Full audio player</sub></td>
  </tr>
</table>
</div>

### Comments, Forms & Editing

<div align="center">
<table>
  <tr>
    <td align="center"><img src="docs/images/comment-panel.png" alt="Comment panel showing a threaded note by Leafbind Reviewer" width="220" /></td>
    <td align="center"><img src="docs/images/comment-list.png" alt="Full-screen comment list grouped by page" width="220" /></td>
    <td align="center"><img src="docs/images/forms.png" alt="Interactive PDF form fields tinted blue in Leafbind" width="220" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Threaded comment panel</sub></td>
    <td align="center"><sub>Comment list by page</sub></td>
    <td align="center"><sub>Interactive forms &amp; JS</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/fill-sign.png" alt="Fill & Sign with a drawn signature placed in a signature field" width="220" /></td>
    <td align="center"><img src="docs/images/edit-pdf.png" alt="Edit PDF text selection and formatting bar in Leafbind" width="220" /></td>
    <td align="center"><img src="docs/images/more-tools.png" alt="More tools sheet with toolbar customization" width="220" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Fill &amp; Sign</sub></td>
    <td align="center"><sub>Edit PDF text &amp; layout</sub></td>
    <td align="center"><sub>Customizable quick toolbar</sub></td>
  </tr>
</table>
</div>

<div align="center">
<img src="docs/images/compress.png" alt="Compress PDF tool showing leafbind-showcase with High, Medium, and Low levels" width="230" />
<br /><sub>Compress PDF — one of several tools that generate new files locally</sub>
</div>

---

## Architecture

```mermaid
flowchart TB
    subgraph Android["Android App (Kotlin · Jetpack Compose)"]
        UI["Home, Files, Tools &amp; Search<br/><i>HomeScreen.kt · Tabs.kt</i>"]
        Viewer["Viewer, Pages &amp; Reading Mode<br/><i>ViewerScreen.kt · PageCanvas.kt</i>"]
        Tools["Comments, Forms, Sign &amp; Edit<br/><i>CommentPanel.kt · FillSign.kt · Edit.kt</i>"]
        TTS["Read Aloud Service<br/><i>ReadAloudService.kt</i>"]
        VM["App State &amp; Storage<br/><i>AppViewModel.kt · DocumentFiles.kt</i>"]
        Bridge["Engine Dispatcher<br/><i>Engine.kt</i>"]
    end

    subgraph FFI["Native Bridge (apps/pdfcraft-android)"]
        Uniffi["UniFFI 0.32.2 + JNA<br/><i>MobileSession · libpdfcraft_android.so</i>"]
    end

    subgraph Engine["Rust PDF Engine (crates/ + vendor/)"]
        Auto["Automation Tools<br/><i>pdfcraft-automation</i>"]
        Render["Page &amp; Tile Renderer<br/><i>pdfcraft-render · hayro · vello_cpu</i>"]
        Core["Parser, Edit, Annot, Forms, JS,<br/>Sign, OCR, Create, Export &amp; Optimize"]
    end

    UI --> VM
    Viewer --> VM
    Tools --> VM
    TTS --> VM
    VM --> Bridge
    Bridge --> Uniffi
    Uniffi --> Auto
    Uniffi --> Render
    Auto --> Core
    Render --> Core
```

---

## Features

Leafbind is in **beta**.

| Area | Status |
|---|---|
| Open PDFs from files, other apps & Recent; Starred, On device, Files & Search | ✅ |
| Continuous, single-page & two-page spreads (with optional cover), Reading Mode, Night Mode, E-ink mode | ✅ |
| Find, text selection, links, bookmarks, table of contents & attachments | ✅ |
| Read aloud with device TTS, live word highlighting & background media player | ✅ |
| Notes, voice comments, highlight, underline, strikethrough, drawing (snap-to-shape + eraser), text & stylus scrolling | ✅ |
| Forms & Fill & Sign (drawn/imported signatures, form JS calculations/checks/buttons) | ✅ |
| Digital signatures (`.p12` / `.pfx` import or create in-app), verification & trusted signers | ✅ |
| Edit PDF: edit text, add text/images, move, resize & rotate images | ✅ · image crop ⬜ |
| Organize & crop pages, compress, combine, set password, create PDF, scan with crop/filter preview | ✅ |
| Export to Word, RTF, Excel, PowerPoint, JPEG & PNG | ✅ · Word 97 ⬜ |
| On-device OCR (`ocrs` models committed in `assets/models/`) | ✅ (Latin without accents) |
| Customizable quick toolbar, portrait/landscape, light/dark/E-ink themes, mouse/keyboard shortcuts | ✅ · tablet layout ⬜ |
| Extra Features in Preferences (status bar in documents, search count, two pages on phones, Document properties) | ✅ |
| Translations (8 languages ready in `values*/strings.xml`) | ✅ `en`, `ar`, `de`, `es`, `fr`, `it`, `pt-rBR`, `sk` |
| AI assistant, cloud storage, cloud review | 🚫 Local-only by design |

<sub>✅ works today · ⬜ planned · 🚫 not planned</sub>

---

## Build & Releases

### Option A — Cloud Build via GitHub Actions *(recommended, no local Rust or NDK required)*

This repository ships [`.github/workflows/release.yml`](.github/workflows/release.yml), which compiles the Rust engine and produces two release APKs (`arm64-v8a` for most phones and `armeabi-v7a` for 32-bit ARM devices) directly on GitHub's Linux runners:

1. Go to **Actions → Release → Run workflow** to trigger a dry-run build and download debug-signed APK artifacts.
2. For signed releases, add these repository secrets under **Settings → Secrets and variables → Actions**:
   - `PDFCRAFT_KEYSTORE_BASE64` — base64-encoded `.p12` release keystore
   - `PDFCRAFT_KEYSTORE_PASSWORD`
   - `PDFCRAFT_KEY_ALIAS`
   - `PDFCRAFT_KEY_PASSWORD`
3. Update `pdfcraft.version` and `pdfcraft.versionCode` in [`apps/pdfcraft-android/android/gradle.properties`](apps/pdfcraft-android/android/gradle.properties), commit, and push a matching `v<version>` tag (e.g., `v0.0.8-beta`). GitHub Actions builds and creates a draft release with `leafbind-<version>.apk` and `leafbind-<version>-armeabi-v7a.apk`.

### Option B — Local Build

<details>
<summary>Show local build requirements &amp; commands</summary>

Requirements (3+ GB free disk space):
- `rustup` (automatically installs the toolchain and Android targets declared in [`rust-toolchain.toml`](rust-toolchain.toml))
- `cargo install cargo-ndk --version 4.1.2 --locked`
- Android SDK (API 37) and NDK `29.0.14206865`
- JDK 17 or newer

The OCR models (12 MB, CC-BY-SA-4.0) are already committed in `assets/models/`.

```powershell
cd apps/pdfcraft-android/android
.\gradlew.bat assembleRelease "-Ppdfcraft.abis=arm64-v8a"
```

Or open `apps/pdfcraft-android/android` in Android Studio and press **Run**.

</details>

---

## Translating

All UI strings live in [`apps/pdfcraft-android/android/app/src/main/res/values/strings.xml`](apps/pdfcraft-android/android/app/src/main/res/values/strings.xml).

1. Copy it to `res/values-<language>/strings.xml` (e.g., `values-hi/strings.xml` or `values-es/strings.xml`).
2. Translate the text between tags while keeping each `name`, placeholders (`%1$s`, `%2$d`), and escapes (`\'`).
3. Omit untranslated entries (they automatically fall back to English) and open a pull request.

On Android 13+, Leafbind's language can be changed independently via **Settings → Apps → Leafbind → Language**.

---

## Credits & License

Licensed under [**MIT**](LICENSE-MIT) OR [**Apache-2.0**](LICENSE-APACHE), at your option.

- **PDF Engine:** Built on [**PdfCraft**](https://github.com/storytold/pdfcraft) by `storytold` and contributors (`MIT OR Apache-2.0`).
- **UI & Assets:** [Inter](assets/fonts/OFL-Inter.txt) & [Dancing Script](assets/fonts/OFL-DancingScript.txt) (`OFL-1.1`), [Lucide](assets/icons/LICENSE-lucide.txt) icons (`ISC`), [`ocrs` models](assets/models/ATTRIBUTION.txt) (`CC-BY-SA-4.0`).
- **Bridge & Fonts:** [UniFFI](https://github.com/mozilla/uniffi-rs) (`MPL-2.0`), [JNA](https://github.com/java-native-access/jna) (`Apache-2.0`), Foxit standard-14 substitute fonts & Adobe CMaps (`BSD-3-Clause`). See [`NOTICE`](NOTICE) and [`ATTRIBUTION.md`](ATTRIBUTION.md) for the complete list.

*Leafbind is not affiliated with or endorsed by Adobe. Acrobat is a trademark of Adobe Inc.*
