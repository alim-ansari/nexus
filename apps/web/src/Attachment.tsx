import { useState } from "react";
import { unlock } from "../../../packages/crypto";
import type { Vault } from "../../../packages/schemas";
import {
  isFile,
  maxFileBytes,
  type Cell,
} from "../../../packages/schemas/collections";
export function Attachment({
  value,
  set,
  vault,
  name,
  loading,
  readOnly = false,
}: {
  value?: Cell;
  set: (v?: Cell) => void;
  vault: Vault;
  name: string;
  loading: (change: number) => void;
  readOnly?: boolean;
}) {
  const [password, change] = useState("");
  const [error, report] = useState("");
  async function download() {
    if (!isFile(value)) return;
    try {
      await unlock(vault, password);
      const bytes = Uint8Array.from(atob(value.data), (s) => s.charCodeAt(0));
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/octet-stream" }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = value.filename.replace(/[^a-zA-Z0-9_. -]/g, "_");
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      report("");
    } catch {
      report("Check your vault passphrase and file.");
    } finally {
      change("");
    }
  }
  return (
    <div>
      {readOnly && isFile(value) ? (
        <p>
          {name} · {value.filename}
        </p>
      ) : (
        <label>
          {name} · up to 96 KiB
          <input
            type="file"
            disabled={readOnly}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (!file.size || file.size > maxFileBytes) {
                report("Choose a nonempty file up to 96 KiB.");
                return;
              }
              loading(1);
              const reader = new FileReader();
              reader.onloadend = () => loading(-1);
              reader.onload = () => {
                set({
                  filename: file.name,
                  data: String(reader.result).split(",").at(-1)!,
                });
                report("");
              };
              reader.onerror = () => report("Cannot read file.");
              reader.readAsDataURL(file);
            }}
          />
        </label>
      )}
      {isFile(value) && (
        <>
          {!readOnly && (
            <button type="button" onClick={() => set()}>
              Remove {value.filename}
            </button>
          )}
          <details>
            <summary>Download attachment</summary>
            <p>This saves an unencrypted copy. Only open trusted files.</p>
            <label>
              Vault passphrase
              <input
                type="password"
                autoComplete="off"
                value={password}
                onChange={(e) => change(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
              />
            </label>
            <button type="button" onClick={download}>
              Download plaintext
            </button>
          </details>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
