# Security design and limits

## Android edition

The Android build has no network permission. A WebView serves bundled assets under one HTTPS origin and restricts navigation. A native bridge handles private atomic files, document selection and biometric prompts. Profile records are protected using the shared authenticated archive format. Android uses private files in place of the desktop SQLCipher layer. For biometric access a separate randomly generated credential wraps the vault key. Android Keystore AES-GCM protects that credential and its wrapped descriptor with per-operation strong biometric authorization. It is excluded from exported archives. The system handles biometric matching. Biometrics are an optional alternative to typing the password on one phone. The device owner must trust all enrolled users. Device compromise, memory exposure and weak passwords remain risks. The design has not undergone independent review.

## Standalone Linux edition

A local profile uses Argon2id and a separate recovery secret to wrap the vault key. Its authenticated envelope protects the random SQLCipher key. The chosen profile name is inside the encrypted archive. Database pages are encrypted by SQLCipher. The inner AES-GCM archive authenticates the format and original wrapped keys. Password changes rewrap the vault key. They cannot revoke existing copies or rotate a compromised key. Profile names are local labels. Local preferences, file metadata and explicit plaintext exports can be visible outside the vault. Protect the OS account, clipboard, swap and external backups. There is no server recovery.

The Linux installer trusts the initial distribution channel. Future updates require a newer version and an Ed25519 signature over platform, version and executable. Keep the issuer private key offline. HTTPS manifest notes are informational. The desktop design has not been independently audited.

## Web edition

Development only. Independent security review is required before production. Use HTTPS and a trusted device. Email is an unverified identifier. The server receives the account password over TLS for Argon2id verification. Use a different, unique vault passphrase. Only the browser derives its wrapping key via hash-wasm Argon2id (64 MiB, three passes, one lane, random 128-bit salt). Web Crypto AES-256-GCM wraps a random 256-bit vault key separately under that key and a random 256-bit recovery secret. Each seal draws a fresh 96-bit random nonce. AAD binds format, purpose and vault, plus ID, operation, device and revision for records. Random nonces have a small collision risk. Review key rotation and usage limits before scaling.

Keep the recovery secret offline. With the wrapped key and ciphertext it grants access independently of the passphrase. Loss of both unlock methods is permanent. Account password changes leave encryption independent. Revoking a session cannot revoke cached copies. A database leak exposes emails, hashes, wrapped keys, sizes, identifiers, timing/order and history. Weak credentials permit offline guessing. Deletion retains encrypted history. Locks discard application references, with no guarantee of immediate memory erasure. Browser eviction can destroy pending edits.

A stolen cookie permits reading and submitting ciphertext. An active server can omit, replay or roll back data. Authentication tags detect tampering with bound fields but cannot prove freshness or completeness. XSS, hostile extensions, compromised builds or delivery and unlocked device access can expose everything. Protect the host, backups and browser profile. No master key, telemetry or remote content processing.

## Operating the foundation

The browser caches the last email, wrapped key bundle, device identifier and theme in local storage. Notes, tombstones and pending operations in IndexedDB are encrypted. A reload requires local unlock. A seven-day HttpOnly SameSite Strict cookie authenticates API requests. The Secure flag and __Host- prefix apply under HTTPS. HTTP is permitted only for loopback development. Use the configured origin exactly. All writes and WebSocket handshakes require a matching Origin. Do not expose the API directly. Only the Caddy deployment provides the production document CSP.

To recover on another device, sign in, choose Use recovery key and enter the saved secret. That secret cannot reset an account password. An encrypted workspace backup can also be opened inside a new account with the old recovery material. Keep backup and recovery material separate. Changing the vault passphrase rewraps the same data key. Old headers and backups remain usable with old credentials. Recovery key replacement and data key rotation remain outstanding. Never reuse the vault secret as an account password.

Phase 2 stores per-vault widget order and notification opt-in as device preferences outside the vault. Search terms, task fields and reminders are never stored there. Generic alerts may reveal app use and approximate reminder timing. The setting applies to one browser only. Alert deduplication is in memory for the unlocked session, so multiple tabs or a later unlock can alert again. Auto-lock prioritises clearing the editor over preserving unsaved input.

Calendar imports are processed locally and validated before bulk insertion. Plaintext ICS export requires a fresh vault unlock. Treat downloaded calendars as sensitive. The calendar library inserts CSS rules through a blank stylesheet. Caddy permits the empty stylesheet hash and self-hosted assets. No general inline script or stylesheet exemption is required.

## Document privacy

New journal entries can opt into an additional passphrase. The client encrypts the full inner entry with Argon2id and AES-GCM using a fresh salt and nonce on each write. The inner AAD includes a journal domain label, entry date and salt. The outer vault record holds a generic title, entry date, update time, archive flag and sealed payload. Inside an unlocked vault these dates and the existence of a lock remain visible. The server still sees only the normal sync envelope. There is no recovery bypass for an entry passphrase. The passphrase and decrypted entry are held in memory during editing. Closing the editor drops those references. Backups preserve the inner lock. Plaintext Markdown exports require fresh vault authentication and remain sensitive after download.

## Custom records

The parser accepts at most 240 characters of arithmetic and resolves only non-formula numeric fields. It has no function lookup, script execution, property access or network operations. Unsupported imported expressions fail when displayed. Text and URLs render as text. Rich fields reuse the restricted document editor. Files stay inline in encrypted records. They are never previewed or executed. Export asks for the vault passphrase and creates an unencrypted binary download. The application does not scan files for malware. Treat downloaded attachments as untrusted.

Hidden sections, retired fields, filters and archive flags are presentation controls. They do not revoke access, remove values from search or purge snapshots. Navigation preferences are encrypted in browser storage and excluded from workspace backups.

## Financial records

Wealth accepts manual entries and local files only. Do not put passwords, PINs, security codes or full banking credentials into account names, descriptions or receipts. CSV input is parsed locally with a fixed header, strict amount and date checks, account and currency validation and a confirmation preview. CSV downloads and receipt downloads require the vault passphrase and save plaintext outside the vault. Treat exported files as sensitive. Spreadsheet applications can reinterpret text after subsequent saves. Use the encrypted snapshot for backups.

Transaction conflicts require explicit selection of one version. The correction list belongs to the selected branch. Server change history retains uploaded revisions. The app does not merge competing corrections. Transactions including their prior values and receipt must fit the existing operation size limit. Resolve conflicts and verify totals after an import or restore.

## Account changes and local processing

Authentication uses a separate account password. Optional TOTP uses six digits with 30-second steps. The server accepts an adjacent step for clock skew and records the last accepted step atomically. It seals the seed with AES-GCM under a separately salted Argon2id key derived from the account password and binds it to the owner. A server that observes the password can recover this seed. Keep an independent copy of the authenticator secret offline. There is no email reset or TOTP bypass.

Account changes compare the stored user version and revoke previous sessions. Revocation cannot recall delivered content or stop an already accepted request. Account deletion removes server records and local vault data in the requesting browser. Other profiles and host backups can retain copies. Sync all devices and test an encrypted snapshot first. Server deletion involves multiple collections. Check for incomplete cleanup after an interruption.

Assistant commands require confirmation. Automated actions instead use previously enabled rules on the selected device. Review the effect before enabling any rule. The app uses local-only recognition and requests microphone access when dictation starts. It does not save audio. Transcripts stay in the editor until changed, saved or discarded. Confirmed changes and activity summaries can contain dictated text and use the usual vault encryption. Older model storage stays outside the vault until removed in Settings. The operating system can observe spoken content and notification text. Title previews are opt-in. Plaintext JSON contains private data including attachments. Separately locked journals retain their inner encryption.

First-party review covered owner checks, credential changes, revocation, encrypted envelopes, replay handling, restore and client data exposure. This review and dependency scanning cannot establish production security. Independent review, deployment isolation and recovery drills remain necessary.

## Production deployment boundary

Use compose.production.yaml through scripts/production for a single owner. HTTPS registration requires a server-generated invitation and an empty user collection. A unique sparse enrollment marker prevents concurrent successful registrations. Run the close command after enrollment so deleting the account cannot reopen sign-up. The server stores no invitation in user documents. Local HTTP development has unrestricted registration and must remain on loopback.

The production API runs as a non-root user with a read-only root filesystem. It receives the nexus database user's secret and has read/write access to the nexus database. Root database credentials stay in the MongoDB container and the protected host directory. Database traffic uses the internal Docker network. This assumes a trusted host, Docker daemon and containers. Compose file secrets are local files. Anyone with host administrator or Docker access can read them. Restrict the host and keep copies encrypted. Review image provenance before release.

Production host backup briefly stops API writes and encrypts a compressed dump to a GPG recipient. It excludes sessions. Keep the decryption key outside the application host and test recovery. See [deployment instructions](docs/production.md).
