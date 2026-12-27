import { installedWeb } from "./browser";
import { android } from "./android";
import { useEffect, useState, type FormEvent } from "react";
import type { Data, Version } from "../../../packages/schemas/desktop";
import {
  canEdit,
  canCopy,
  preview,
  resolve,
  subset,
  type Conflict,
} from "./history";
import { inspectFile, invoke, exportBlob, type LocalStore } from "./local";
import { names } from "../src/productivity/engine";
import { Updates } from "./Updates";

const intervalKey = "interval";
export function useBackups(store?: LocalStore) {
  const [error, set] = useState("");
  useEffect(() => {
    if (!store || store.demo) return;
    let busy = false;
    async function run() {
      const interval = localStorage.getItem(intervalKey) ?? "daily";
      if (!store || busy || interval === "off") return;
      const stamp = "snapshot-" + store.owner;
      const at = Number(localStorage.getItem(stamp) ?? 0);
      if (Date.now() - at < (interval === "weekly" ? 7 : 1) * 86400000) return;
      busy = true;
      try {
        await store.backup(interval);
        localStorage.setItem(stamp, String(Date.now()));
        set("");
      } catch {
        set(
          "Automatic backup failed. Check your disk and export a backup in Settings.",
        );
      } finally {
        busy = false;
      }
    }
    const timer = setInterval(run, 60000);
    const first = setTimeout(run, 4000);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
      set("");
    };
  }, [store]);
  return error;
}
function Diff({ version, title }: { version?: Version; title: string }) {
  const value = version?.value;
  return (
    <section>
      <strong>{title}</strong>
      {value ? (
        <>
          <h4>{value.title}</h4>
          <small>{new Date(value.updated).toLocaleString()}</small>
          <p className="whitespace-pre-wrap">{value.body}</p>
          <details>
            <summary>Record fields</summary>
            <pre>
              {JSON.stringify(
                value,
                (k, v) =>
                  ["data", "ciphertext"].includes(k)
                    ? "[protected content]"
                    : v,
                2,
              )}
            </pre>
          </details>
        </>
      ) : (
        <p>Deleted</p>
      )}
    </section>
  );
}
type Preview = {
  data: Data;
  generation: number;
  plan: ReturnType<typeof preview>;
};
export function Backups({ store }: { store: LocalStore }) {
  const [enabled, enable] = useState(false);
  const [copies, list] = useState<string[]>([]);
  const [folder, path] = useState("");
  const [message, report] = useState("");
  const [busy, loading] = useState(false);
  const [file, setFile] = useState<Data>();
  const [generation, capture] = useState(0);
  const [mode, choose] = useState("merge");
  const [picked, pick] = useState(new Set<string>());
  const [filter, search] = useState("");
  const [view, show] = useState<Preview>();
  const [interval, frequency] = useState(
    localStorage.getItem(intervalKey) ?? "daily",
  );
  useEffect(() => {
    if (android)
      void invoke<boolean>("bio_status")
        .then(enable)
        .catch(() => enable(false));
    void invoke<string>("backup_folder")
      .then(path)
      .catch(() => path("Unavailable"));
  }, []);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    loading(true);
    report("");
    try {
      await fn();
    } catch (e) {
      report(e instanceof Error ? e.message : "Cannot complete this action.");
    } finally {
      loading(false);
    }
  }
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      d = new FormData(form);
    void run(async () => {
      const copy = String(d.get("copy") ?? "");
      const blob = copy
        ? new File(
            [await invoke<string>("snapshot_read", { name: copy })],
            copy,
          )
        : d.get("file");
      if (!(blob instanceof File)) throw Error("Select a backup.");
      const { data } = await inspectFile(
        blob,
        store.data.name,
        String(d.get("password")),
        !!d.get("recovery"),
      );
      form.reset();
      capture(store.generation);
      setFile(data);
      pick(new Set());
      choose("merge");
      show(undefined);
    });
  }
  function analyze() {
    if (!file) return;
    const selected =
      mode === "selected" ? subset(file.rows, picked) : file.rows;
    const data = { ...file, rows: selected };
    show({ data, generation, plan: preview(store.data.rows, data.rows) });
  }
  function decide(i: number, patch: Partial<Conflict>) {
    if (!view) return;
    show({
      ...view,
      plan: {
        ...view.plan,
        conflicts: view.plan.conflicts.map((c, index) =>
          index === i ? { ...c, ...patch } : c,
        ),
      },
    });
  }
  async function apply() {
    if (!view) return;
    const data =
      mode === "replace"
        ? view.data
        : {
            ...store.data,
            preferences: store.currentPreferences(),
            rows: resolve(store.data.rows, view.plan),
          };
    if (
      !confirm(
        mode === "replace"
          ? "Replace all local records and preferences? An encrypted safety copy will be saved first."
          : "Apply reviewed changes and save an encrypted safety copy?",
      )
    )
      return;
    await store.restore(data, view.generation);
    sessionStorage.setItem(
      "restored",
      "Restored successfully. The workspace now contains " +
        data.rows.filter((r) => r.value).length +
        " records.",
    );
    location.reload();
  }
  const choices =
    file?.rows.filter(
      (r) =>
        r.value &&
        (r.value.kind + " " + r.value.title)
          .toLowerCase()
          .includes(filter.toLowerCase()),
    ) ?? [];
  return (
    <>
      <fieldset className="box db vault-tools" disabled={busy}>
        <h3>Backups & restore</h3>
        <p>
          {store.data.rows.filter((r) => r.value).length} records ·{" "}
          {store.data.name}
        </p>
        <p className="help">
          Keep an encrypted copy off this device. It includes attachments,
          preferences and deletion history. Restore requires this profile name
          and the original password or recovery key.
        </p>
        <div className="db-line">
          <button
            className="primary"
            onClick={() =>
              run(async () => {
                const saved = await exportBlob(
                  new Blob([await store.archive()]),
                  "NEXUS-" + new Date().toISOString().slice(0, 10) + ".nexus",
                );
                report(
                  saved
                    ? installedWeb
                      ? "Download requested. Check your saved file."
                      : "Encrypted backup saved."
                    : "Export cancelled.",
                );
              })
            }
          >
            Export backup
          </button>
          <button
            className="secondary"
            onClick={() =>
              run(async () => report("Saved " + (await store.backup("manual"))))
            }
          >
            Back up here
          </button>
          <label>
            Automatic backup
            <select
              value={interval}
              onChange={(e) => {
                frequency(e.target.value);
                localStorage.setItem(intervalKey, e.target.value);
              }}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="off">Off</option>
            </select>
          </label>
        </div>
        <p className="help">
          Runs while unlocked. Keeps the latest 14 per schedule in {folder}
        </p>
        {!file ? (
          <form onSubmit={upload}>
            {(android || installedWeb) && (
              <>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    run(async () => {
                      const items = await invoke<string[]>("snapshots");
                      list(items);
                      if (!items.length) report("No local backups yet.");
                    })
                  }
                >
                  Browse device backups
                </button>
                {copies.length > 0 && (
                  <label>
                    Backup source
                    <select name="copy">
                      <option value="">Choose an external file below</option>
                      {copies.map((name) => (
                        <option key={name} value={name}>
                          {name.split("-")[1]} ·{" "}
                          {new Date(
                            Number(name.split("-")[2].split(".")[0]),
                          ).toLocaleString()}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            <label>
              Restore a .nexus backup
              <input
                type="file"
                name="file"
                required={!android && !installedWeb}
                accept={android || installedWeb ? undefined : ".nexus"}
              />
            </label>
            <label>
              Original password or recovery key
              <input
                type="password"
                name="password"
                autoComplete="off"
                required
              />
            </label>
            <label>
              <input type="checkbox" name="recovery" /> Use recovery key
            </label>
            <button className="secondary">Open backup</button>
          </form>
        ) : (
          <>
            <p>
              Verified {file.name} · {file.rows.filter((r) => r.value).length}{" "}
              records
            </p>
            {!view ? (
              <>
                <label>
                  Restore method
                  <select value={mode} onChange={(e) => choose(e.target.value)}>
                    <option value="merge">Smart merge</option>
                    <option value="selected">Selective merge</option>
                    <option value="replace">Replace entire workspace</option>
                  </select>
                </label>
                {mode === "selected" ? (
                  <>
                    <label>
                      Filter by type or title
                      <input
                        value={filter}
                        onChange={(e) => search(e.target.value)}
                      />
                    </label>
                    <div className="db-line">
                      <button
                        className="secondary"
                        onClick={() =>
                          pick(
                            new Set([...picked, ...choices.map((r) => r.id)]),
                          )
                        }
                      >
                        Select matching
                      </button>
                      <button
                        className="secondary"
                        onClick={() => pick(new Set())}
                      >
                        Clear selection
                      </button>
                    </div>
                    <div className="chooser">
                      {choices.map((r) => (
                        <label key={r.id}>
                          <input
                            type="checkbox"
                            checked={picked.has(r.id)}
                            onChange={(e) => {
                              const next = new Set(picked);
                              if (e.target.checked) next.add(r.id);
                              else next.delete(r.id);
                              pick(next);
                            }}
                          />{" "}
                          {names[r.value!.kind]} · {r.value!.title}
                        </label>
                      ))}
                    </div>
                    <small>
                      Includes linked dependencies. Selected {picked.size}.
                    </small>
                  </>
                ) : null}
                <button
                  className="secondary"
                  disabled={mode === "selected" && !picked.size}
                  onClick={analyze}
                >
                  Preview restore
                </button>
              </>
            ) : (
              <>
                {mode === "replace" ? (
                  <p>
                    This replaces all local data with{" "}
                    {view.data.rows.filter((r) => r.value).length} records and
                    the saved preferences. Local-only records will be removed.
                  </p>
                ) : (
                  <>
                    <p>
                      {view.plan.added} new · {view.plan.updated} changed ·{" "}
                      {view.plan.skipped} unchanged or older ·{" "}
                      {view.plan.conflicts.length} to review
                    </p>
                    {view.plan.conflicts.map((c, i) => (
                      <section className="compare" key={c.incoming.id}>
                        <h4>{c.reason}</h4>
                        <div>
                          <Diff
                            title="Current"
                            version={c.local ?? c.duplicate}
                          />
                          <Diff title="Backup" version={c.incoming} />
                        </div>
                        <label>
                          Decision
                          <select
                            value={c.choice ?? ""}
                            onChange={(e) =>
                              decide(i, {
                                choice:
                                  (e.target.value as Conflict["choice"]) ||
                                  undefined,
                              })
                            }
                          >
                            <option value="">Choose…</option>
                            <option value="local">
                              {c.duplicate
                                ? "Skip this payment"
                                : "Keep current"}
                            </option>
                            <option value="incoming">
                              {c.duplicate
                                ? "Add as separate payment"
                                : "Use backup"}
                            </option>
                            {c.incoming.value &&
                              c.local?.value &&
                              canCopy(c.incoming.value) && (
                                <option value="both">Keep both</option>
                              )}
                            {c.incoming.value &&
                              c.local?.value &&
                              canEdit(c.local.value) && (
                                <option value="edit">Edit current text</option>
                              )}
                          </select>
                        </label>
                        {c.choice === "edit" && (
                          <textarea
                            aria-label="Merged text"
                            rows={6}
                            maxLength={40000}
                            value={c.body ?? c.local?.value?.body}
                            onChange={(e) =>
                              decide(i, { body: e.target.value })
                            }
                          />
                        )}
                      </section>
                    ))}
                  </>
                )}
                <button
                  className="primary"
                  disabled={
                    mode !== "replace" &&
                    view.plan.conflicts.some((c) => !c.choice)
                  }
                  onClick={() => run(apply)}
                >
                  Restore and lock
                </button>
              </>
            )}
            <button
              className="secondary"
              onClick={() => {
                show(undefined);
                setFile(undefined);
                report("");
              }}
            >
              Cancel restore
            </button>
          </>
        )}
        {message && <p role="status">{message}</p>}
      </fieldset>
      <details className="box db mt-5">
        <summary>Change master password</summary>
        <p>
          The recovery key stays the same. Existing files still need their
          original credentials. Export a fresh backup after signing in again.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            void run(async () => {
              const next = String(values.get("next"));
              if (next.trim().length < 12 || values.get("confirm") !== next)
                throw Error(
                  "Match both new passwords and use at least 12 characters.",
                );
              await store.changePassword(
                String(values.get("old")),
                next,
                !!values.get("recover"),
              );
              sessionStorage.setItem(
                "restored",
                "Password changed. Unlock with your new password.",
              );
              location.reload();
            });
          }}
        >
          <label>
            Current password or recovery key
            <input name="old" type="password" required autoComplete="off" />
          </label>
          <label>
            <input name="recover" type="checkbox" /> Use recovery key
          </label>
          <label>
            New master password
            <input
              name="next"
              required
              type="password"
              minLength={12}
              maxLength={128}
              autoComplete="off"
            />
          </label>
          <label>
            Confirm new password
            <input name="confirm" required type="password" autoComplete="off" />
          </label>
          <button disabled={busy} className="secondary">
            Change password and lock
          </button>
        </form>
      </details>
      {android ? (
        <fieldset className="box db vault-tools" disabled={busy}>
          <h3>Device unlock</h3>
          <p>
            Use a fingerprint or another strong biometric enrolled on this
            Android device. Anyone with an enrolled biometric can unlock this
            vault. Changing your password disables this shortcut.
          </p>
          {enabled ? (
            <button
              className="secondary"
              onClick={() =>
                run(async () => {
                  await invoke("bio_disable");
                  enable(false);
                  report("Biometric unlock disabled.");
                })
              }
            >
              Disable biometric unlock
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const password = String(new FormData(form).get("password"));
                form.reset();
                void run(async () => {
                  await store.enroll(password);
                  enable(true);
                  report("Biometric unlock enabled on this device.");
                });
              }}
            >
              <label>
                Confirm password or passphrase
                <input
                  type="password"
                  name="password"
                  required
                  autoComplete="off"
                />
              </label>
              <button className="secondary">Enable biometric unlock</button>
            </form>
          )}
          {message && <p role="status">{message}</p>}
        </fieldset>
      ) : (
        !installedWeb && <Updates store={store} />
      )}
    </>
  );
}
