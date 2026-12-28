# NEXUS for Android 1.2

Install `dist/NEXUS-android.apk` on Android 11 or newer with a current Android System WebView. Transfer the APK to your phone, open it in Files and approve installation for that source if Android asks. You can turn that permission off afterward. Future releases need the same Android signing key and a higher version code. Install over the existing app to retain the vault.

## Access

Choose **Create workspace**, enter a name or nickname and choose a password or passphrase of 12–128 characters. Store the recovery key separately. After setup you only need the password or recovery key. The name identifies backups and is visible inside the unlocked app.

For biometric unlock, first register a fingerprint in Android settings. Unlock NEXUS and go to **Settings → Device unlock**. Confirm your password and choose **Enable biometric unlock**. Follow the system prompt. Lock NEXUS and tap **Unlock with biometrics**. Android selects an available strong biometric, which may include face recognition. Anyone enrolled on the device can potentially unlock the vault. Disable the option in the same settings to remove the device key. A password change also removes it. If enrollment changes, use your password and set up biometrics again.

Biometrics unlock the app on that device only. They cannot unlock a Linux computer or restore a backup. The APK has no Internet permission. It uses an encrypted archive in private app storage. Keep a separate copy before uninstalling, clearing app storage or switching devices. The activity blocks screenshots. Lock manually before handing someone your phone.

## Assistant in 1.2

On Android 12 or newer with an on-device speech recognizer, open **Assistant → Start dictation**. Grant microphone permission when prompted. Speak an English command such as “Add a task to buy milk tomorrow”. Check the transcript, edit it if necessary and confirm the preview to save. Cancelling, leaving the screen or backgrounding the app stops dictation. If no local recognizer is available, use the message box. Android 11 supports typed commands. Microphone permission is optional. The build has no Internet permission. The 1.1 APK predates this feature.

## Backups

Use **Settings → Backups & restore → Export backup**. Save the encrypted file locally or transfer it to another device. Your chosen file provider may itself be online. On the destination choose **Restore backup** or open Settings in a matching profile. Enter the original name and the password from the export date or the recovery key. Scheduled copies stay inside the app. Choose **Browse device backups** to select one. Large backups can require substantial memory. Test a restore before deleting any originals.

## Build

Use JDK 17 or 21, Android SDK platform 35, Build Tools 35 on PATH, zip and the repository's pnpm dependencies. Set ANDROID_HOME or ANDROID_JAR. Provide NEXUS_ANDROID_KEY and NEXUS_ANDROID_PASS_FILE pointing to the private signing keystore and password file. Run `pnpm android:build`. Keep the signing material private, including the defaults under .local/issuer. Distribute the signed APK only. Verify it with `apksigner verify --verbose dist/NEXUS-android.apk`.
