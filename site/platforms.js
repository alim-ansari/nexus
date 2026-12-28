const available = new Set(window.nexusDownloads ?? []);
const base = "https://github.com/alim-ansari/nexus/releases/download/v1.2.0/";
const devices = {
  Windows: {
    icon: "M3 4h8v8H3z M13 4h8v8h-8z M3 14h8v8H3z M13 14h8v8h-8z",
    title: "Windows · x64",
    steps:
      "Use Setup to add NEXUS to the Start menu, or download the portable app. Both require Windows 10 or 11 with WebView2. These files are unsigned. Check their hashes before opening.",
    links: [
      ["Setup .exe", "NEXUS-windows-x64-setup.exe"],
      ["Portable .exe", "NEXUS-windows-x64.exe"],
    ],
  },
  macOS: {
    icon: "M3 4h18v13H3z M2 21h20 M9 14h6",
    title: "macOS 14 and later",
    steps:
      "Choose the chip listed in About This Mac. Unzip and move NEXUS to Applications. These builds are ad hoc signed and have no Apple notarization. If macOS blocks launch, use the web app.",
    links: [
      ["Apple silicon", "NEXUS-macOS-arm64.zip"],
      ["Intel Mac", "NEXUS-macOS-x64.zip"],
    ],
  },
  Linux: {
    icon: "M3 4h18v16H3z M7 9l3 3-3 3 M13 15h4",
    title: "Linux · x86-64",
    steps:
      "For Ubuntu 24.04 and Linux Mint 22 with WebKitGTK 4.1. Extract the archive and run NEXUS, or run ./install in the extracted folder to add it to your applications menu.",
    links: [
      ["New install", "NEXUS-linux-x86_64.tar.gz"],
      ["Signed update", "NEXUS-linux.nexus-update"],
    ],
  },
  Android: {
    icon: "M3 17a9 9 0 0 1 18 0H3Z M7 9 5 5m12 4 2-4 M8 13h.3m7.4 0h.3 M6 20h12",
    title: "Android 11 and later",
    steps:
      "Download the signed APK on your phone and open it in Files. Install over an existing copy to keep your vault. Fingerprint unlock is optional in Settings.",
    links: [["Download APK", "NEXUS-android.apk"]],
  },
  "iOS & iPadOS": {
    icon: "M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2Z M11 5h2 M11 19h2",
    title: "iPhone and iPad · Web app",
    steps:
      "Open the app in Safari, tap Share and choose Add to Home Screen. Launch from the new icon while online. Wait for “Ready offline” before creating your vault. This is a web app, with no App Store download.",
    links: [["Open in Safari ↗", "./app/"]],
  },
  Web: {
    icon: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2Q4 12 12 22Q20 12 12 2Z",
    title: "Install from your browser",
    steps:
      "Open NEXUS, then choose Install app or Add to Home Screen. Wait for “Ready offline” before disconnecting. Export backups regularly. Browser storage can be cleared or evicted.",
    links: [["Open app ↗", "./app/"]],
  },
};
const tabs = document.querySelector("#platforms");
const actions = document.querySelector("#actions");
function select(name) {
  for (const button of tabs.children)
    button.setAttribute("aria-pressed", String(button.textContent === name));
  const device = devices[name];
  const files = device.links.filter(
    ([, file]) => file.startsWith("./") || available.has(file),
  );
  if (!files.length) {
    document.querySelector("#target").textContent = name + " · Web app";
    document.querySelector("#steps").textContent =
      "This native update is still being prepared. Keep your current installation. The web app uses a separate vault.";
    const a = document.createElement("a");
    a.className = "button";
    a.href = "./app/";
    a.textContent = "Open app ↗";
    actions.replaceChildren(a);
    return;
  }
  document.querySelector("#target").textContent = device.title;
  document.querySelector("#steps").textContent =
    name === "macOS" && files.length === 1
      ? "The " +
        files[0][0] +
        " build is ready. Unzip and move NEXUS to Applications. This build is ad hoc signed and has no Apple notarization. For other Macs, open the web app."
      : device.steps;
  actions.replaceChildren();
  for (const [text, file] of files) {
    const a = document.createElement("a");
    a.className = "button";
    a.textContent = text;
    a.href = file.startsWith("./") ? file : base + file;
    actions.append(a);
  }
}
for (const [name, device] of Object.entries(devices)) {
  const button = document.createElement("button");
  button.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.65"><path d="' +
    device.icon +
    '"/></svg>';
  button.append(name);
  button.addEventListener("click", () => select(name));
  tabs.append(button);
}
const ua = navigator.userAgent;
select(
  /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/.test(ua) ||
        (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
      ? "iOS & iPadOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Macintosh/.test(ua)
          ? "macOS"
          : /Linux.*x86_64/.test(ua)
            ? "Linux"
            : "Web",
);
