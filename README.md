# TeleVault Drive

Zero-server-storage, encrypted Telegram Cloud Storage & File Manager built with **Flutter**, **Dart**, **Riverpod**, **GoRouter**, **TDLib FFI**, **Drift (SQLite)**, and **AES-256-GCM + PBKDF2-HMAC-SHA256**, paired with a live Glassmorphism Web Preview & Flutter Source Inspector.

## Repository Contents
- `televault_drive/` — Complete Clean Architecture Flutter & Dart Android application (`lib/`, `android/`, `test/`, `pubspec.yaml`, `.env.example`).
- `.github/workflows/flutter-android.yml` — Automated GitHub Actions CI/CD workflow using `subosito/flutter-action@v2` + Temurin JDK 17 to run `flutter analyze`, `flutter test`, build `TeleVaultDrive-debug.apk` / signed `TeleVaultDrive.apk`, and publish GitHub Releases.
- `src/` & `server.ts` — Live interactive Glassmorphism preview running on port 3000 with real WebCrypto AES-256-GCM Vault, client-side chunk planning, SHA-256 duplicate detection, and Flutter source export.

## Verification Commands
- `npm run test:unit` — Run TeleVault Drive core chunking, FLOOD_WAIT, Trash, and AES-256-GCM unit tests
- `npm run lint` — TypeScript type check
- `npm run build` — Production Vite bundle
