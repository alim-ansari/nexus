import "../src/style.css";
import "../src/productivity/styles.css";
import { installedWeb } from "./browser";
import { android } from "./android";
import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ShieldCheck,
  HardDrive,
  FolderOpen,
  Play,
} from "lucide-react";
import { Brand, Field, Theme } from "../src/controls";
import Workspace from "../src/Workspace";
import { appearance } from "../src/Device";
import { Backups, useBackups } from "./Backups";
import { useUpdates } from "./Updates";
import {
  create,
  enter,
  initialize,
  inspectFile,
  installDownloads,
  invoke,
  profileId,
  type LocalStore,
} from "./local";
import "./style.css";

declare const __NEXUS_VERSION__: string;
appearance();
installDownloads();
type Mode = "loading" | "start" | "new" | "open" | "restore";
function App() {
  const [store, set] = useState<LocalStore>();
  const [secret, show] = useState("");
  const [busy, working] = useState(false);
  const [mode, select] = useState<Mode>("loading");
  const [recovery, toggle] = useState(false);
  const [biometric, ready] = useState(false);
  const [header, remember] = useState("");
  const [message, report] = useState(sessionStorage.getItem("restored") ?? "");
  const [availability, status] = useState("Preparing offline access…");
  useEffect(() => {
    if (!installedWeb) return;
    if (!("serviceWorker" in navigator)) {
      status("Offline access unavailable in this browser.");
      return;
    }
    const timer = setTimeout(
      () => status("Offline setup incomplete. Reconnect and reload."),
      60000,
    );
    let alive = true;
    let detach = () => {};
    void navigator.serviceWorker.ready.then((registration) => {
      if (!alive) return;
      const { active } = registration;
      let installing: ServiceWorker | null = null;
      function watch() {
        installing?.removeEventListener("statechange", check);
        installing = registration.installing;
        installing?.addEventListener("statechange", check);
        check();
      }
      function check() {
        if (!alive) return;
        if (registration.waiting && navigator.serviceWorker.controller) {
          clearTimeout(timer);
          status(
            "Update ready. Save your work, close all NEXUS tabs and reopen the app.",
          );
          return;
        }
        if (active?.state === "activated") {
          clearTimeout(timer);
          status("Ready offline · Keep an external backup");
        }
      }
      active?.addEventListener("statechange", check);
      registration.addEventListener("updatefound", watch);
      watch();
      detach = () => {
        active?.removeEventListener("statechange", check);
        installing?.removeEventListener("statechange", check);
        registration.removeEventListener("updatefound", watch);
      };
    });
    return () => {
      alive = false;
      detach();
      clearTimeout(timer);
    };
  }, []);
  const backupError = useBackups(secret ? undefined : store);
  const update = useUpdates(!installedWeb && !!store && !store.demo && !secret);
  function change(next: Mode) {
    select(next);
    toggle(false);
    report("");
  }
  useEffect(() => {
    if (android)
      void invoke<boolean>("bio_status")
        .then(ready)
        .catch(() => ready(false));
    sessionStorage.removeItem("restored");
    invoke<string | null>("profile")
      .then((value) => {
        remember(value ?? "");
        select(value ? "open" : "start");
        if (installedWeb && location.hash === "#demo") {
          history.replaceState(null, "", location.pathname);
          void run(async () =>
            set((await create("Samira", crypto.randomUUID(), true)).store),
          );
        }
      })
      .catch((e) => report(e.message));
  }, []);
  const demoButton = (
    <button
      disabled={busy}
      className="secondary"
      onClick={() =>
        run(async () =>
          set((await create("Samira", crypto.randomUUID(), true)).store),
        )
      }
    >
      <Play size={16} />
      Explore demo
    </button>
  );
  function lock() {
    set(undefined);
    change(header ? "open" : "start");
    location.reload();
  }
  useEffect(() => {
    if (!store || secret) return;
    let timer: number;
    const reset = () => {
      clearTimeout(timer);
      const min = Number(localStorage.lockMinutes);
      timer = window.setTimeout(
        lock,
        ([1, 5, 10, 15, 30, 60].includes(min) ? min : 15) * 60000,
      );
    };
    const events = ["input", "pointerdown", "keydown", "lock-setting"];
    reset();
    events.forEach((e) => window.addEventListener(e, reset));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [store, secret]);
  async function run(action: () => Promise<void>) {
    working(true);
    report("");
    try {
      await action();
      appearance();
    } catch (e) {
      report(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Check the backup file format.",
      );
    } finally {
      working(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      const name = mode === "open" ? "" : profileId(String(fields.get("name")));
      const pass = String(fields.get("pass"));
      if (mode === "new") {
        if (pass !== fields.get("again"))
          throw Error("Passwords do not match.");
        if (pass.trim().length < 12) throw Error("Use at least 12 characters.");
        const made = await create(name, pass);
        set(made.store);
        show(made.secret);
      } else if (mode === "restore") {
        const file = fields.get("file");
        if (!(file instanceof File)) throw Error("Choose your .nexus file.");
        const { data, v, k } = await inspectFile(file, name, pass, recovery);
        if (
          confirm(
            "Restore " +
              data.rows.filter((r) => r.value).length +
              " records for " +
              name +
              " on this device?",
          )
        )
          set(await initialize(data, v, k));
      } else set(await enter(header, pass, recovery));
    });
  }
  if (store && !secret)
    return (
      <>
        {backupError && (
          <div role="alert" className="local-alert">
            {backupError}
          </div>
        )}
        {update && (
          <div className="local-alert">{update} · Open Settings → Updates</div>
        )}
        <Workspace
          store={store}
          user={{ email: store.data.name, vault: store.v }}
          lock={lock}
          logout={async () => lock()}
          desktopSettings={
            store.demo ? (
              <p className="box">
                This temporary demo clears on exit. Lock the workspace to leave.
              </p>
            ) : (
              <Backups store={store} />
            )
          }
        />
      </>
    );
  return (
    <main className="gate offline">
      <section className="scene">
        <Brand />
        <div className="caption">
          <div className="eyebrow">
            <span /> PERSONAL LIFE OS
          </div>
          <h1>
            Your life,
            <br />
            <em>in one place.</em>
          </h1>
        </div>
      </section>
      <section className="access">
        <header>
          <Brand />
          <Theme />
        </header>
        <div className="panel">
          {secret ? (
            <>
              <h2>Save your recovery key</h2>
              <p className="sub">
                Keep this separate from your backups. Anyone with the profile
                name, file and key can open the vault.
              </p>
              <code>{secret}</code>
              <button
                className="secondary mt-4"
                onClick={() =>
                  navigator.clipboard.writeText(secret).then(
                    () => report("Copied. Clear the clipboard after saving."),
                    () => report("Select the key and copy it manually."),
                  )
                }
              >
                Copy key
              </button>
              <button className="primary w-full" onClick={() => show("")}>
                I saved my key
              </button>
            </>
          ) : mode === "loading" ? (
            <h2>Opening NEXUS…</h2>
          ) : mode === "start" ? (
            <>
              <h2>Welcome to NEXUS</h2>
              <p className="sub">
                Everything stays on this device. Start a private workspace or
                open an encrypted backup.
              </p>
              <div className="grid gap-3">
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => change("new")}
                >
                  <HardDrive size={18} />
                  Create workspace
                </button>
                <button
                  disabled={busy}
                  className="secondary"
                  onClick={() => change("restore")}
                >
                  <FolderOpen size={18} />
                  Restore backup
                </button>
                {demoButton}
                <small>
                  The demo contains fictional data. Changes disappear when you
                  leave.
                </small>
              </div>
            </>
          ) : (
            <>
              <h2>
                {mode === "new"
                  ? "Create workspace"
                  : mode === "open"
                    ? "Unlock your vault"
                    : "Restore backup"}
              </h2>
              <p className="sub">
                {mode === "new"
                  ? "Choose a name for your backups and a password or passphrase of at least 12 characters."
                  : mode === "open"
                    ? "Unlock with your password or passphrase."
                    : "Use the profile name and original password or recovery key. For older backups, use the original account identifier."}
              </p>
              <form key={mode + String(recovery)} onSubmit={submit}>
                {mode === "restore" && (
                  <label className="field">
                    Encrypted file
                    <input
                      type="file"
                      name="file"
                      accept={android || installedWeb ? undefined : ".nexus"}
                      required
                    />
                  </label>
                )}
                {mode !== "open" && (
                  <label className="field">
                    Profile name
                    <div className="input flex items-center gap-3">
                      <input
                        type="text"
                        name="name"
                        placeholder="Your name or nickname"
                        required
                        maxLength={254}
                        autoComplete="off"
                      />
                    </div>
                  </label>
                )}
                <Field
                  label={recovery ? "Recovery key" : "Password or passphrase"}
                  name="pass"
                  autoComplete="off"
                  placeholder={
                    recovery ? "Paste your saved key" : "At least 12 characters"
                  }
                />
                {mode === "new" && (
                  <Field
                    label="Confirm password"
                    name="again"
                    autoComplete="off"
                    placeholder="Repeat master password"
                  />
                )}
                <button className="primary w-full" disabled={busy}>
                  {busy
                    ? "Opening…"
                    : mode === "new"
                      ? "Create workspace"
                      : mode === "open"
                        ? "Unlock vault"
                        : "Restore backup"}{" "}
                  <ArrowRight size={16} />
                </button>
              </form>
              {mode === "open" && biometric && !recovery && (
                <button
                  className="secondary w-full mt-4"
                  disabled={busy}
                  onClick={() =>
                    run(async () => set(await enter(header, "", false, true)))
                  }
                >
                  Unlock with biometrics
                </button>
              )}
              <div className="switch flex justify-between">
                {mode === "open" && demoButton}
                {mode !== "open" && (
                  <button disabled={busy} onClick={() => change("start")}>
                    Back
                  </button>
                )}
                {mode !== "new" && (
                  <button disabled={busy} onClick={() => toggle(!recovery)}>
                    {recovery ? "Use password" : "Use recovery key"}
                  </button>
                )}
              </div>
              {mode === "open" && (
                <small>
                  To merge or replace data, unlock and go to Settings → Backups
                  & restore.
                </small>
              )}
            </>
          )}
          {message && <p role="alert">{message}</p>}
        </div>
        <footer className="flex items-center gap-2">
          <ShieldCheck size={16} />
          <span>
            NEXUS {__NEXUS_VERSION__} ·{" "}
            {installedWeb ? availability : "Encrypted on this device"}
          </span>
        </footer>
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
