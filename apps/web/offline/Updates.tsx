import { useState, useEffect } from "react";
import { invoke, type LocalStore } from "./local";
type Release = { version: string; notes: string };
export function useUpdates(active: boolean) {
  const [available, set] = useState("");
  useEffect(() => {
    if (
      !active ||
      localStorage.autoUpdates !== "yes" ||
      !localStorage.updateUrl
    )
      return;
    const check = () => {
      void invoke<Release | null>("check_update", {
        url: localStorage.updateUrl,
      })
        .then((r) => {
          if (r) set("Version " + r.version + " available");
        })
        .catch(() => {});
    };
    check();
    window.addEventListener("online", check);
    return () => {
      set("");
      window.removeEventListener("online", check);
    };
  }, [active]);
  return available;
}
export function Updates({ store }: { store: LocalStore }) {
  const manual =
    !navigator.userAgent.includes("Linux") ||
    !navigator.userAgent.includes("x86_64");
  const [url, edit] = useState(localStorage.updateUrl ?? "");
  const [version, set] = useState("");
  const [available, show] = useState<Release | null>(null);
  const [message, report] = useState("");
  const [busy, loading] = useState(false);
  useEffect(() => {
    invoke<string>("app_version")
      .then(set)
      .catch(() => {});
  }, []);
  if (manual)
    return (
      <section className="box">
        <h3>Updates · {version}</h3>
        <p>
          Download new builds from github.com/alim-ansari/nexus/releases and
          replace the app after closing it. Export a backup first.
        </p>
      </section>
    );
  async function run(mode: "manual" | "check" | "download") {
    loading(true);
    report("");
    try {
      if (mode === "check") {
        const r = await invoke<Release | null>("check_update", { url });
        show(r);
        if (!r) report("You have the latest version.");
      } else {
        const result = await invoke<Release | null>("stage_update", {
          url: mode === "manual" ? null : url,
        });
        if (!result) return;
        if (
          !confirm(
            "Install signed version " +
              result.version +
              " after creating a safety backup? Close and reopen NEXUS afterward.",
          )
        )
          return;
        await store.backup("update");
        await invoke("install_update", { version: result.version });
        report("Update installed. Close NEXUS and start it again.");
      }
    } catch (e) {
      report(e instanceof Error ? e.message : "Update failed.");
    } finally {
      loading(false);
    }
  }
  return (
    <fieldset className="box db vault-tools" disabled={busy}>
      <h3>Updates · {version}</h3>
      <p>Use a signed Linux update file. No connection is needed.</p>
      <button className="secondary" onClick={() => run("manual")}>
        Install update from file
      </button>
      <details>
        <summary>Optional online checks</summary>
        <p>
          Checks are off by default. Use the publisher’s HTTPS release folder.
          No vault data is sent.
        </p>
        <label>
          Release folder
          <input
            type="url"
            placeholder="https://github.com/owner/repository/releases/latest/download"
            value={url}
            onChange={(e) => {
              edit(e.target.value);
              localStorage.updateUrl = e.target.value;
              show(null);
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            defaultChecked={localStorage.autoUpdates === "yes"}
            onChange={(e) =>
              (localStorage.autoUpdates = e.target.checked ? "yes" : "no")
            }
          />{" "}
          Check when opening or reconnecting
        </label>
        <button
          className="secondary"
          disabled={!url}
          onClick={() => run("check")}
        >
          Check for updates
        </button>
        {available && (
          <>
            <p>
              Version {available.version} · {available.notes}
            </p>
            <button className="primary" onClick={() => run("download")}>
              Download & install
            </button>
          </>
        )}
      </details>
      {message && <p role="status">{message}</p>}
    </fieldset>
  );
}
