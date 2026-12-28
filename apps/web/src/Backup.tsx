import { HardDrive } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { Store } from "./store";
import type { Vault } from "../../../packages/schemas";
import { restoreWorkspace } from "../../../packages/crypto";
import { Field } from "./controls";

export function Backup({
  store,
  vault,
  refresh,
}: {
  store: Store;
  vault: Vault;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recover, setRecover] = useState(false);
  const [result, setResult] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const json = await store.exportItems(vault);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([json], { type: "application/json" }),
      );
      a.download = "nexus-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setBusy(false);
    }
  }
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("archive");
    setBusy(true);
    setResult("");
    setError("");
    try {
      if (!(file instanceof File) || file.size > 33000000) {
        setError("Choose a NEXUS backup under 33 MB.");
        return;
      }
      const items = await restoreWorkspace(
        await file.text(),
        String(data.get("pass")),
        recover,
      );
      if (!items.length) {
        setResult("No items in this backup.");
        return;
      }
      if (
        !confirm(
          "Restore " +
            items.length +
            " items as new copies? Existing items will be kept.",
        )
      )
        return;
      await store.importItems(items);
      form.reset();
      setResult("Restored " + items.length + " items.");
      refresh();
    } catch {
      setError(
        "Restore failed. Check the file, unlock credential and available storage.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="box mt-5">
      <h3>
        <HardDrive size={18} />
        Encrypted workspace backup
      </h3>
      <p className="my-4">
        Includes all current items on this device. Keep the original vault
        passphrase or recovery key to restore them.
      </p>
      <button onClick={download} disabled={busy} className="secondary">
        Download backup
      </button>
      <form onSubmit={upload} className="mt-6">
        <label htmlFor="archive">Restore from a backup</label>
        <input
          className="mb-4 w-full file:mr-3 file:p-2 file:bg-[var(--soft)]"
          id="archive"
          type="file"
          name="archive"
          accept=".json"
          required
        />
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={recover}
            onChange={() => setRecover(!recover)}
          />
          Use recovery key
        </label>
        <Field
          key={String(recover)}
          name="pass"
          label={recover ? "Backup recovery key" : "Backup passphrase"}
          placeholder="Unlock this backup"
          autoComplete="off"
        />
        <button className="primary" disabled={busy}>
          Preview restore
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && <p role="status">{result}</p>}
    </section>
  );
}
