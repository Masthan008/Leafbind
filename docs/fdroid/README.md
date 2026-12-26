# F-Droid

This repository ([Masthan008/Leafbind](https://github.com/Masthan008/Leafbind)) keeps reproducible-build settings so it can be submitted to F-Droid later with Leafbind's own application ID and signing key.

The previous upstream F-Droid recipe (`io.github.artcraftandroid.pdfcraft.yml`) was removed because it referenced the old repository and signing key fingerprint.

## Reproducible build settings

- **One Rust release** (`rust-toolchain.toml`), **one cargo-ndk** (4.1.2) and **one NDK** (29.0.14206865) in CI (`.github/workflows/release.yml`).
- **No build paths in the Rust library** (`--remap-path-prefix` in Gradle).
- **No AGP metadata extras**: VCS info, dependency metadata block, and baseline profile are disabled.
- **Committed OCR models**: `assets/models/` (CC-BY-SA-4.0) are stored directly in the repo.
