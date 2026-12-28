# NEXUS releases

[Choose your platform](https://alim-ansari.github.io/nexus/#downloads) or [browse release files](https://github.com/alim-ansari/nexus/releases/latest). Save an encrypted backup away from the device before upgrading, uninstalling or clearing site data.

| Platform | Package | Installation |
| --- | --- | --- |
| Windows x64 | NEXUS-windows-x64-setup.exe or NEXUS-windows-x64.exe | Per-user installer or portable executable. Requires WebView2. No Authenticode signature. |
| macOS 14+ | NEXUS-macOS-arm64.zip or NEXUS-macOS-x64.zip | Select Apple silicon or Intel. Unzip and move NEXUS to Applications. Ad hoc signed, without Developer ID or notarization. Use the web app if launch is blocked. |
| Linux x86-64 | NEXUS-linux-x86_64.tar.gz | [Linux installation guide](desktop.md). |
| Android 11+ | NEXUS-android.apk | [Android installation guide](android.md). |
| iOS, iPadOS, ChromeOS and other modern browsers | [Installable web app](https://alim-ansari.github.io/nexus/app/) | Open in Safari on Apple mobile devices, choose Share → Add to Home Screen, and launch from the icon while online. Wait for “Ready offline”. |
| Static web hosting | NEXUS-offline-web.zip | Extract to a dedicated HTTPS origin. Preserve all paths. The service worker needs HTTPS or localhost. |

The browser build stores an encrypted vault in IndexedDB. No account server or sync is used. Browser storage can be evicted. Each installed web app, browser profile and origin may have a separate vault. Export a file to transfer data. Hosting providers receive normal requests for static files. Other sites on the same origin share a browser security boundary. For sensitive deployments isolate the app on a trusted, dedicated origin. The offline web app does not include Android biometric unlock.

For Linux in-app updates use the signed .nexus-update file or configure the optional release folder as `https://github.com/alim-ansari/nexus/releases/latest/download`. For other native platforms, download the new package manually. Backups end in .nexus and contain private data. Never upload backups or signing material to GitHub.

## Update announcement

Use the [1.2.0 release notes](release-1.2.0.md) for the GitHub Release after verifying all downloads. The landing page includes a notice for returning users. Standalone installations have no central directory or mailing list. Linux checks require an opted-in feed. Older offline installations cannot receive a broadcast. Existing web installations update on the same origin after all clients close. Never force a reload during editing.

## Maintainer workflow

1. Check the version in desktop/Cargo.toml, desktop/Cargo.lock, android/AndroidManifest.xml, scripts/build-site, site/index.html and site/platforms.js. Bump Android versionCode for each new APK. Use the original private signing keys to maintain upgrade compatibility.
2. Run `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` and `pnpm e2e`. Use [desktop](desktop.md) and [Android](android.md) for local builds. Run the Desktop builds workflow on the release commit for the other native packages. Download the resulting artifacts and check their architecture and integrity. Put the Windows executable in the versioned release directory and run `makensis scripts/windows.nsi` with NSIS 3 to build the per-user installer. Check the version and paths in the NSIS script when bumping releases.
3. Run `scripts/build-site`. The landing page and app are generated in dist/pages. Serve this directory locally, then run `node scripts/test-portable.mjs http://localhost:PORT/app/` using the local port. Zip the contents of dist/portable for independent hosting.
4. Collect the native downloads, linux.json, signed Linux update and web ZIP in dist/releases/vVERSION. Compute SHA256SUMS in that folder. Publish only the reviewed files to the matching GitHub Release. Verify the public downloads against their hashes.
5. Rebuild the download manifest with `scripts/build-site --reuse-assets` after adding the last package. Verify each platform in the resulting page. After validating release links, run `scripts/publish-site` with Git push access. GitHub Pages serves the gh-pages branch root. The publish script commits only dist/pages in a separate Git index. Verify the public page, demo and offline installation again.

Public availability does not imply an independent security audit. Use the fictional demo to evaluate the app and test recovery before relying on it.
