# NEXUS for Linux

Run **NEXUS** from the extracted folder or run `./install` there to add it to the applications menu for your Linux account. No administrator password is required. The installer leaves existing installations alone. The x86-64 build targets Linux Mint 22 and Ubuntu 24.04 with GTK 3, WebKitGTK 4.1 and OpenSSL 3 installed.

## First session

- **Explore demo** opens a temporary fictional workspace. Choose **Lock now** to leave it.
- **Create workspace** asks for a name or nickname and a password or passphrase of at least 12 characters. Daily unlock requires only that password or your recovery key. Each Linux user has one vault. Save the recovery key separately from the computer. There is no password reset service.
- **Restore backup** opens a desktop `.nexus` file on a fresh installation. Enter the original profile name and the password used when the file was created, or its recovery key. Names ignore case and leading or trailing spaces. For backups from 1.0, enter the old identifier in the name field.

## Backups and moving devices

Use **Settings → Backups & restore → Export backup**. Keep a copy on another drive. A local backup alone cannot protect against losing the computer. Daily or weekly snapshots run only while the personal workspace is open and unlocked. NEXUS keeps 14 per schedule. The default storage directory is `~/.local/share/local.nexus.desktop`. Keep the entire directory together, including profile.json and vault.db.

On an existing device, unlock first. Preview the file in Settings. Merge skips identical and older revisions. Review independent edits and potential duplicate transactions before applying. Selective restore includes dependencies. Replace overwrites the current workspace, including newer local edits. NEXUS first saves a safety copy. Existing profiles keep their own credentials. Changing a password leaves older exports protected by their original credential.

The desktop format includes saved records, embedded attachments, revision ancestry, deletions, layout and supported preferences. Unsaved drafts, external model files, notification permission and update configuration stay on the device. Browser exports use a different format. The serialized desktop workspace is limited to 64 MB before encryption. Each save rewrites the encrypted snapshot.

## Updates

Under Settings, choose **Install update from file** and select a newer signed Linux `.nexus-update` file. Confirm and restart. Keep the executable in a user-writable directory. A previous executable is saved alongside it. Save an independent backup before upgrading.

Online checks are disabled by default. They require curl and a publisher-provided HTTPS folder. Checking exposes network metadata such as your IP to the host. No release service is configured. A disconnected machine learns of releases only through a separate announcement or a file brought to it.

## Building from the repository

Install the Tauri 2 Linux development prerequisites, Rust 1.94 or compatible, OpenSSL 3, Node 24 and pnpm 10. Run `pnpm install --frozen-lockfile`, then `pnpm desktop:build`. Run `cargo test --locked --release --manifest-path desktop/Cargo.toml` after building.

For a release, increase the desktop Cargo version, refresh the package version in Cargo.lock, review and rebuild, then run `pnpm desktop:sign`. Set NEXUS_SIGNING_KEY to the offline Ed25519 PEM matching desktop/update.pub or use the private local issuer file. Keep the private key out of source control and releases. Distribute the tarball for first installs. Publish only linux.json and NEXUS-linux.nexus-update in the update folder. Test upgrades on a separate profile first.
