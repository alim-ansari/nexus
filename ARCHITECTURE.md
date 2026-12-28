# NEXUS foundation

## Native desktop

The Tauri build embeds a separate Vite entry and shares Workspace and domain schemas. LocalStore persists the authenticated archive as a single SQLCipher row with a conditional generation increment. A process lock serializes access to the profile. Each change carries a revision ID and ancestor IDs. Import compares ancestry and preserves tombstones. Conflicting revisions require an explicit choice. Settings uses native dialogs for encrypted backups and signed updates. See [desktop operations](docs/desktop.md).

## Android

The signed APK embeds the offline Vite assets and uses the same LocalStore, archive format and revision logic. A native Android bridge persists authenticated archives in private atomic files and exports through the system document picker. Android Keystore and BiometricPrompt authorize access to a device-specific wrapped credential. The APK omits Internet permission. See [Android operations](docs/android.md).

## Installable offline web edition

The static build at /app/ uses the offline React entry, Dexie transactions for authenticated snapshots and generation checks, and a scoped service worker for bundled assets. The browser handles download and file selection. The landing page and application assets are published independently of the server deployment.

## Self-hosted web edition

A modular monolith serves a single origin. Caddy terminates TLS and serves a Vite React PWA. Fastify owns accounts and an immutable MongoDB change log. Socket.IO sends invalidations only. Future domains reuse the same sealed payload protocol. Search, analytics and commands belong on the unlocked client.

## Data
Users have a unique normalised email, opaque vault UUID, Argon2id login hash and two wrapped copies of a random key. Sessions have a unique token digest, owner and TTL. Changes have three unique compound indexes per owner covering cursor, operation UUID and (record UUID, revision). Latest revision defines the head. Immutable history costs space but permits standalone MongoDB and atomic compare-and-insert without replica set transactions. No compaction yet.

## Protocol
Dexie stores the latest local envelope and queued operations together. Each save extends a known revision. A per-vault browser lock serialises sync. Upload in revision order. The server allocates the next owner cursor by unique insert and retries contention. Replays return the original acknowledgement. Pull ordered pages after the last committed cursor on startup, reconnect, live signal and periodically. Apply changes and advance cursor atomically. A competing branch blocks uploads for that record. Preserve local and remote versions for explicit resolution. Deletion is a sealed tombstone. See SECURITY.md for trust boundaries.

## Interface and tests
The web and offline entry points share local Inter fonts, neutral surfaces, focus rings and system-aware colour tokens. Indigo is the default accent. Saved Pine, Blue and Plum preferences take precedence. The [interface notes](docs/interface.md) cover responsive layout and local assets. Hide unimplemented domains. Unit test cryptographic boundaries, exercise the HTTP protocol with isolated MongoDB, and test the built service worker and independent browser contexts using Playwright.

## Phase 1 scope

Apps use workspace source imports and a shared TypeScript check. The API runs TypeScript with tsx. The web build bundles the browser code and lazy-loads Argon2. The PWA precaches application files only. The sync package holds transport errors and conflict rules. Dexie and Socket.IO orchestration live with the browser adapter. Zod validates both wire envelopes and decrypted content. Private notes use plain text and explicit save. Backups bind the wrapped vault descriptor as AAD and re-encrypt the snapshot with a fresh nonce.

A single workspace uses component state and a local settings view. Defer routing, global state, form frameworks, component generators and large editor libraries until additional domains need them. The first phase uses Vitest and real-browser tests. No placeholder modules.

## Phase 2 productivity

Keep the envelope and record AAD at version 1. Only decrypted content carries schema 2 and a kind discriminator. The strict legacy note decoder supplies note defaults in memory until the next edit. Tombstones remain null. Workspace backup format 2 authenticates its format and vault descriptor. Format 1 uses its original binding and accepts legacy notes only.

The productivity engine uses local calendar dates for task deadlines and UTC epoch milliseconds for reminders and completion events. Recurrence advances a task and records completion in one revision. Conversion preserves record identity. Search and dashboard summaries derive from unlocked snapshots. Unresolved branches stay out of routine task and alert processing. Quick capture loads the English Chrono parser on demand. The service worker precaches the lazy chunks. No notification payload or scheduling data enters a push service.

## Phase 3 planning

The encrypted schema 2 discriminated union includes events, projects, goals, habits, routines and focus sessions. Optional task estimates and project links keep Phase 2 records readable. Format 3 backups authenticate each item and original identifier inside one encrypted document. Restore allocates fresh IDs, rewrites links consistently, then inserts the new records and outbox entries atomically. Unknown references remain unlinked from existing data. Earlier archive formats remain readable.

FullCalendar Standard and ical.js load with Calendar. Timed events store instants plus an IANA time zone. Repeat expansion uses calendar math in that zone with fixed elapsed duration. Floating all-day dates use UTC midnight boundaries with an exclusive end and render on local dates. The planner merges overlapping busy intervals before suggesting free gaps. A task deadline is distinct from its scheduled blocks.

Habits store per-day amounts or skip reasons. Routines reference habit IDs. A focus session stores accumulated active milliseconds and an optional running timestamp. Ticks derive the display without writing each second. Concurrent edits to a single habit, session or project use the standard conflict review.

## Phase 4 knowledge

Mind extends the schema 2 union. The optional document fields keep old plain notes valid. Document text remains Markdown. React renders source and outline as text. Tiptap and ProseMirror are separate lazy chunks and parse escaped input with links and images disabled. The document editor submits snapshots through the same compare-and-save path as tasks. Debounced writes advance the local revision pointer. Previous title/body snapshots are bounded. Backlinks derive from record IDs. Restore remaps parent, related page and course IDs.

Courses and books contain session logs. Flashcards are separate linked records with review history. Intervals use local calendar dates. Again resets to zero days. Hard, Good and Easy multiply the prior interval by 1.2, 2 and 3, rounded to whole days with minima of 1, 2 and 4 and a ceiling of 3650. This is a deterministic scheduling rule.

## Phase 5 customisation

Schema 2 adds database definitions and rows as separate encrypted records. Definitions hold ordered fields, saved views, an icon and a pin. Rows contain a database ID, creation time, a template flag and cells keyed by stable field UUIDs. Renames and moves preserve values. Retirement hides a field and preserves its cells. Archived definitions are excluded from the active database list. Archiving a definition never cascades writes into rows. Search can still find stored values. Restore remaps database IDs, relationship targets and row references. Field and view IDs are local to each database.

Row edits validate against the open definition. Database and row revisions use the existing conflict workflow independently. Concurrent edits on different devices can leave missing fields or old options. Users can repair these on the next edit. Views and backlinks are computed locally. The arithmetic parser and decimal library load with the database editor. No server query depends on private fields.

Sidebar order, names, hidden sections, landing page and mobile shortcuts are per-device preferences. The encrypted preference object uses a separate navigation context under the vault key. Settings remains available even when other sections are hidden.

## Phase 6 finance

A schema 2 finance item contains a currency and one account, transaction, plan or budget. The encrypted payload contains all business fields. One transfer holds both account IDs, so an operation applies both sides or neither. Balances, net worth, monthly reports and warnings are computed locally. Missing or conflicted accounts exclude the whole affected posting. Totals are marked incomplete during conflicts. No server balances or bank integrations exist.

Amounts are signed decimal strings validated on input. Arithmetic uses BigInt in minor units. Only a bounded integer progress percentage enters a number-based display control. Refunds credit spending, split rows allocate categories and adjustments affect balances separately. Budget periods and payment dates are calculated from the initial date so end-of-month dates recover after a shorter month. Posted future dates count toward schedule completion but affect current balances only when reached.

Normal transaction edits append previous values to a correction list. Void and reinstate are revisions. Generic undo and duplicate conflict copies are disabled for ledger records. Restoring a workspace rewrites account, destination and plan IDs in both current and historical postings. Restores deliberately create new records. Currency choice is part of encrypted device navigation. Older layouts gain the Wealth section and default to INR.

Confirmed scheduled occurrences and CSV imports use stable UUIDs derived using Web Crypto SHA-256, with a private random per-plan or per-account input inside the vault. Replays hit the same item ID. Independent offline posts of one occurrence become a revision conflict. CSV import validates the complete file and prepares sealed operations before adding them to Dexie and the outbox atomically. Each operation then syncs independently.

## Phases 7 and 8 · Life trackers

Body, Career, Deen and Life share the collection engine. The catalog supplies definitions on demand. A stable preset and field metric identify values after display labels change. Rows remain independently editable, syncable and linked using the database protocol. Calculations read the unlocked workspace. A custom database without the matching metadata stays independent.

## Phases 9 and 10 · Assistant and automations

The English command parser produces typed proposals. Search and briefing queries read local data. Explicitly approved mutations pass through domain validation and a revision check. Dexie commits the batch, encrypted activity and queue entries together. The sync protocol delivers individual records, so another client can see a partial batch during transfer. Conflicts still require user review. Dictation passes a single editable transcript to the same local English parser as typed input. The browser adapter requires local recognition and requests a speech pack only after a user action. The Android bridge uses an on-device recognizer on API 31+ and ties its lifecycle to a single session. There is no remote speech fallback. Shared Zod schemas constrain intents. Task and note changes use normalized full titles, reject ambiguous targets and preserve note versions. Spoken results can generate a preview only.

An enabled rule belongs to a device. The unlocked workspace evaluates rules while idle, using stable occurrence IDs to suppress repeats. Restored rules start paused. The activity log and generated items sync like other records. Insights computes range comparisons and drilldowns locally. Postponement counts use cumulative counts on tasks updated in the range.

## Phase 11 · Browser and account boundaries

Store caches decoded items for the lifetime of the unlocked workspace and reuses them only for identical envelopes. Search defers expensive work and lists render in pages. Large vaults still require initial local decryption and in-memory scans. Service worker notifications use the unlocked page to select due records. The server receives no reminder times or notification tokens.

Account settings update a versioned user document. New session issuance rechecks the version after insertion to reject stale authentication. The TOTP seed is account authentication data. The client can rewrap the vault key while preserving the recovery wrapper without uploading the vault passphrase.

## Deployment profiles

The loopback Compose project supports development. The production project has separate volumes, authenticated MongoDB, a single HTTPS origin, a single API instance and a dedicated bootstrap invitation. Secrets are read from mounted files at startup. The health endpoint pings MongoDB. The deployment smoke test checks external HTTPS and response headers. Backend dependencies install separately from the frontend build. See [the production runbook](docs/production.md).
