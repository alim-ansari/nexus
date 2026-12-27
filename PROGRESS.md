# Development checkpoint · 2026-12-28

The local implementation has reached Phase 11, the final roadmap phase. The remaining work is release validation and gaps against the detailed brief. Use test data until independent review.

## Public release · 1.1.0

Published the [source](https://github.com/alim-ansari/nexus), [downloads](https://github.com/alim-ansari/nexus/releases/tag/v1.1.0) and [platform landing page](https://alim-ansari.github.io/nexus/). Release files are collected locally in dist/releases/v1.1.0. The release includes a Windows x64 installer and portable executable, Mac app bundles for Apple silicon and Intel, Linux x86-64, a signed Android APK and a static installable offline web edition for Safari and other browsers. See [release operations](docs/releases.md). The main branch includes a Windows Tauri lockfile correction and NSIS recipe added after the original tag.

Verified all ten published asset hashes, the Windows installer's embedded binary, both Mac architectures and bundle metadata, desktop runner tests, Linux Rust tests, 40 unit tests and 10 Chromium scenarios. Tested live Chromium offline setup, unlock, snapshots, encrypted export and demo, plus vault creation and reopening in Linux WebKit. No Windows or macOS GUI test on physical devices, native iOS package, Authenticode signing, Apple notarization or independent audit. Private signing keys, credentials, development profiles and local tools remain outside Git.

## Offline 1.1.0 · Linux and Android

Standalone profiles now use a chosen name, a password or passphrase, and a recovery key. Everyday unlock needs no name. Legacy vaults open with their prior credentials. The web account system is unchanged. Android 11+ adds opt-in strong biometric unlock using Android Keystore. See [Android setup](docs/android.md).

Verified the signed 1.0 to 1.1 Linux update on a test copy, legacy and new vault access, wrong-password rejection, and a backup exported from Android restored on Linux. The signed release APK ran on the Android 14 x86-64 emulator. Tested creation, enrollment, restart, rejection of a different fingerprint and unlock with the enrolled fingerprint. No physical handset test or independent security audit. Typecheck, lint, builds, 40 unit tests, two Rust tests and 10 Chromium scenarios passed.

## Standalone Linux 1.0.0

Built the x86-64 Tauri executable, portable installer, checksums and signed update package. The personal vault uses SQLCipher, encrypted desktop archives, password and recovery access, local scheduled copies and selective or full restore. Revision history drives merge previews and explicit conflict choices. The fictional demo runs separately. No sync or configured release feed. See [desktop guide](docs/desktop.md).

Typecheck, lint, production builds, 40 Vitest tests and two Rust tests passed. Chromium passed all 10 scenarios on rerun after one notification timeout. Isolated Linux WebKit tests exercised the demo, save and reopen, encrypted file export, wrong email refusal, fresh restore, repeat import preview, password change, recovery and signed same-version rejection. Verified archive installation and checksums. A real version upgrade, online distribution, other platforms and independent security review remain unverified.

## Delivered

- Phases 0–2 established architecture, authentication, client-side encryption, offline sync, conflict resolution, recovery, notes, capture, search, tasks and reminders.
- Phases 3–5 added planning, calendars, projects, goals, routines, focus, Mind, locked journals, linked documents, custom databases and navigation.
- Phase 6 added Wealth with integer minor units, transfers, budgets, corrections, schedules and CSV. 27 tests and six Chromium scenarios passed.
- Phase 7 added Body trackers, nutrition and training totals, sleep and care logs. 28 tests and seven Chromium scenarios passed.
- Phase 8 added Deen, Career and Life collections, manual prayer schedules and a job board. 29 tests and seven browser scenarios passed.
- Phase 9 added local retrieval, validated multi-action commands, undo, encrypted activity, optional GGUF and local voice adapters. 31 tests and eight browser scenarios passed.
- Phase 10 added device-bound automations, previews, briefing and range analytics. 32 tests and nine scenarios passed including a corrected selector rerun.
- Phase 11 added session management, optional authenticator codes, vault rewrapping, account controls, notification privacy, additional reminders, saved searches, display preferences, JSON export, paged lists, decryption reuse and recovery drills. See README.md, SECURITY.md and ARCHITECTURE.md.

## Verification

Typecheck, lint, production build and 36 Vitest tests passed. Ten Chromium scenarios passed with both Vite preview and native Caddy on loopback with local backend and static paths. Coverage includes offline task delivery to another browser, conflict resolution, generic service worker notification text, assistant undo and fresh-profile snapshot recovery. Home and Settings passed the selected axe WCAG A/AA checks. The Vite development assistant smoke test passed with online reload.

The separate pnpm test:restore drill passed using MongoDB 8.0.40 and Database Tools 100.20.1. It excluded sessions, rejected the old cookie and decrypted a restored record on a second isolated server. Compose configuration validated. pnpm audit reported no known vulnerabilities.

## Production candidate

Added a separate authenticated Compose stack, restricted single-owner registration, HTTPS configuration, credential generation, operational checks, GPG backups and fresh-host restore safeguards. Follow [the production runbook](docs/production.md). Development stays on loopback.

Verified the production dependency subset, web build inputs and API imports in clean directories. Validated both Compose files and checked the enrollment configuration before and after closing it. Tested the production API with an authenticated MongoDB instance and native Caddy on loopback HTTPS using a disposable local CA. Certificate verification, response headers, browser enrollment, encrypted save and authenticated dump passed. The separate restore drill used an ephemeral GPG key and authenticated source and destination databases. The live Docker lifecycle and public certificate issuance remain untested.

## Release checks and remaining scope

- Next, run the Compose stack on a Docker host and rehearse a private HTTPS deployment. The local host lacked a Docker daemon. Verify upgrades and rollback on fresh volumes. Repeat security review independently.
- Validate installed PWA behaviour, voice packs and notifications on physical phones, plus screen readers and other browsers. Alerts and automations require an unlocked app. No reliable closed-app push. Test a trusted compatible GGUF on target hardware. No model weights ship with NEXUS.
- Commands use English parsing. Full regional settings and localisation, automatic prayer calculations, broad model compatibility and large-vault performance benchmarks remain open. Life trackers use editable database presets. Banking data is manual. Snapshots add copies and can double ledger totals. Existing credentials can still open older backups.
- Start with pnpm dev:local for persistent loopback development. Stop it before browser tests. Offline reload needs the built PWA. Preserve .local/mongodb and pending encrypted browser data.

## Standalone presentation demo

Run `pnpm demo` for a disposable workspace at http://127.0.0.1:5180/. Its launcher generates demo-only credentials and uses a temporary MongoDB process. It seeds 400 fictional records through the encrypted protocol, including every tracker, with paused rules and rolling dates. No personal or production database is seeded. Never expose this automatic login server externally. See README.md for a suggested walkthrough.

The demo build, lint, typecheck and 37 tests passed, including demo snapshot restoration with relationship checks. A Chromium walkthrough opened the populated modules, verified the job board and pinned supplies, and checked reload and a 375px Home layout. Fixed a flaky inbox conversion assertion that assumed two clock reads always returned the same millisecond.
