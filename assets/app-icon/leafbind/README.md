# Leafbind app icon

<img src="leafbind-rounded-512.png" alt="Leafbind app icon" width="128">

**Concept:** Cobalt Bound Folio — two layered white sheets with a left binding spine, folded top-right corner, and sky-blue bookmark notch on a cobalt field.

| Colour | Hex | Used for |
|---|---|---|
| Cobalt | `#0265DC` | Full-bleed background (matches the app's primary button & accent color) |
| Paper | `#FFFFFF` | Spine, back sheet, front sheet, folded corner |
| Sky Blue | `#60A5FA` | Bookmark notch |

## Files

- `leafbind.svg` — master 1024×1024 full-bleed vector
- `leafbind-rounded.svg` — rounded-square vector for docs and web previews
- `leafbind-1024.png` — 1024×1024 full-bleed raster
- `leafbind-512.png` — 512×512 raster copied into Android `drawable-nodpi/ic_launcher_tile.png` at build time and `fastlane/metadata/android/en-US/images/icon.png`
- `leafbind-rounded-1024.png` / `leafbind-rounded-512.png` — rounded icon previews used in `README.md`

Android adaptive icon layers live in `apps/pdfcraft-android/android/app/src/main/res/`:
- `mipmap-anydpi/ic_launcher.xml`
- `drawable/ic_launcher_foreground.xml`
- `drawable/ic_launcher_monochrome.xml`
