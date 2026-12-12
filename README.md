# খামার বন্ধু (Khamar Bondhu) — AI Poultry Farm Assistant

Bengali-first full-stack AI poultry farm decision-support application featuring:
- **Express + Gemini 4 Hydrogen Backend (`/api/v1/*`)**: Firebase ID token verification, rate limiting, intent routing (voice transcripts never trigger image generation), Google Search grounding, multimodal preliminary health assessment, feed guidance, and allowlisted MCP tools.
- **Firebase Auth & Cloud Firestore**: Owner-isolated collections, atomic flock count transactions, and Eight-Pillar hardened `firestore.rules`.
- **Interactive Web Companion (`src/`)**: Mobile-first 5-tab Bengali/English interface with Dark/Light mode, Web Speech voice input, compressed photo upload, Growth/FCR tracker, Vaccination & Task scheduler, and integer-poisha BDT ledger.
- **Native Android App (`android/`) & GitHub Actions APK Pipeline (`.github/workflows/android.yml`)**: Kotlin + Jetpack Compose + Material 3 project with JUnit tests and automated Debug/Signed Release APK builds.

## Local Verification Commands
- `npm run test:unit` — Run TypeScript math & AI safety unit tests
- `npx eslint firestore.rules` — Audit Firestore security rules
- `npm run lint` — TypeScript type check
- `npm run build` — Production Vite bundle
