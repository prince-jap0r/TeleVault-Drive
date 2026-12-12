# TeleVault Drive (Flutter)

Zero-server, encrypted Telegram Cloud Storage & File Manager built with **Flutter**, **Riverpod**, **GoRouter**, **TDLib FFI**, **Drift (SQLite)**, and **AES-256-GCM + PBKDF2-HMAC-SHA256**.

## Setup Telegram API Credentials
1. Create an application at `https://my.telegram.org` to obtain `api_id` and `api_hash`.
2. Never commit credentials to Git. Pass them at build time:
   ```bash
   flutter run --dart-define=TG_API_ID=123456 --dart-define=TG_API_HASH=your_hash
   ```
3. For automated GitHub Actions APK builds, configure repository secrets `TG_API_ID` and `TG_API_HASH` (plus optional release keystore secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
