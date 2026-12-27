# Deploying a single-owner NEXUS server

This is a private deployment candidate. Rehearse with disposable data before moving a real vault. The production stack uses separate Docker volumes from local development. It does not upload your local database.

## Decisions and prerequisites

| You supply | What it is used for |
|---|---|
| A trusted Linux host with Docker Engine and Compose v2, Bash, Node 24, curl, GnuPG and persistent storage | Runs Caddy, one API and MongoDB. Builds download images and packages. |
| A DNS name such as nexus.example.org and a host IPv4 address | Caddy serves HTTPS. Point DNS at the server. Publish only required ports. Remove stale AAAA records. |
| A firewall and access policy | Keep access private. Permit certificate validation on 80 or 443. Test from an outside network. Keep ports 3000 and 27017 private. |
| An existing off-host backup directory and trusted GPG encryption public key | Protects backups. Keep the matching private key separately on a trusted recovery system. |
| Account email, account password, different vault passphrase and optional authenticator | Enter these directly in NEXUS. Save the recovery key and authenticator backup offline. |

No paid API, cloud database, SMTP account or AI model is required. The host, storage and DNS may incur fees. See [Caddy certificate requirements](https://caddyserver.com/docs/automatic-https/) and [Docker Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/). A private-only hostname requires a separate certificate plan. The provided configuration assumes public DNS and reachable certificate challenges.

## First deployment

Copy the clean project to the host. Keep it in an owner-only directory. Replace the example DNS name and address below with your DNS name and the interface address on the server. Behind NAT use the host's local interface address. Omitting the address binds loopback only.

```sh
scripts/production init nexus.example.org 192.0.2.20
scripts/production check
scripts/production up
scripts/production status
scripts/production smoke
```

The init command creates random credentials under `.local/production` and refuses to overwrite that directory. It creates no account. The check command validates local files, Compose syntax and Docker availability. The smoke command checks HTTPS health and the document policy. Allow time for DNS and certificate issuance. Verify browser access from another device. If startup fails, inspect service status and protected logs locally. Do not publish diagnostics containing credentials.

1. Read `.local/production/invitation` privately on the host. Choose **Create account** on the HTTPS site and paste the invitation. Save your recovery key offline.
2. Run `scripts/production close` after successful registration. This recreates the API without an active invitation. Run `scripts/production smoke` again. A populated database already rejects additional registrations.
3. Verify sign-in, revocation and two-device sync with a test note. Check an offline edit and reconnect. Test with your actual browser and phone. Verify a snapshot restore in a disposable workspace before moving personal data.
4. For an existing development vault, sync it and resolve conflicts. Export an encrypted snapshot in Settings. Restore it once into the newly created empty production vault using the original snapshot credentials. Verify counts, linked records and balances. Re-enable rules deliberately. Retain the original until recovery is proven.

Keep the owner-only permissions on `.local/production`. Secret files are readable inside their assigned containers across different user IDs. The directory is mode 0700 on the host. Keep an encrypted copy of this directory separate from the database dump. Never commit it, send it in chat or regenerate it against existing volumes. MongoDB initializes accounts only on a new volume.

## Backups and recovery

Import and verify the backup recipient's public key in the deployment user's GPG keyring. Use its complete fingerprint. Run during a maintenance window. The script stops the API, excludes sessions, streams the compressed dump into GPG and requests API restart on exit. It needs write access to an existing directory outside the project.

```sh
scripts/production backup /mnt/protected-backups "$GPG_FINGERPRINT"
scripts/production status
scripts/production smoke
```

Schedule this command on the host after a successful manual drill. Monitor exit codes, backup age, disk space, service health and certificate expiry. Keep multiple dated copies and test restoration regularly. If the host loses power during backup, check API status and restart with `scripts/production up`. The host archive includes password hashes, emails, encrypted history and account authentication data. A browser snapshot covers the current vault contents and has different recovery requirements.

Restore only on a fresh recovery host with a trusted archive and access to the decryption key. Initialize new database credentials first. Use a separate staging DNS name for a rehearsal. The restore command refuses an existing production database volume, checks for collections and closes enrollment. It never drops a volume.

```sh
scripts/production init restore.example.org 192.0.2.21
scripts/production check
scripts/production restore /mnt/protected-backups/selected.archive.gz.gpg
scripts/production up
scripts/production smoke
```

Sign in with the original account and authenticator in a clean browser profile. Unlock with the vault passphrase or recovery key. Verify a known note and a recent transaction. A failed restore can leave partial data. Investigate before retrying on a fresh isolated project. Preserve pending offline edits before switching DNS.

For upgrades, save the prior source, lockfile and container image digests. Verify the backup first. Retain the configuration directory and volumes, then run `scripts/production up` and repeat the smoke test. Roll back using the previous build and an isolated restore if schemas changed. The image tags track release families. Review changes and pin approved digests before a controlled release.

## Release evidence

See [PROGRESS.md](../PROGRESS.md) for local tests and remaining checks. The current machine lacked a Docker daemon. Run the actual stack and complete a recovery drill on the target host. A local TLS test does not validate public certificate issuance, your firewall or mobile browser support. Arrange independent review before entrusting sensitive records.
