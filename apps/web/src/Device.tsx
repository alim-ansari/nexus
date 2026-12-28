import { Monitor } from "lucide-react";
import Dexie from "dexie";
import { useEffect, useState } from "react";
import { unlock } from "../../../packages/crypto";
import type { Account } from "../../../packages/schemas";
import type { Store } from "./store";
export function appearance() {
  const root = document.documentElement.dataset;
  root.accent = localStorage.accent ?? "Indigo";
  root.size = localStorage.size ?? "Standard";
  root.density = localStorage.density ?? "Comfortable";
}
export function Device({
  user,
  desktop = false,
  store,
  act,
}: {
  user: Account;
  desktop?: boolean;
  store: Store;
  act: (f: () => Promise<unknown>) => void;
}) {
  const [space, set] = useState("");
  const [legacy, setLegacy] = useState(false);
  useEffect(() => {
    Dexie.exists("nexus-models")
      .then(setLegacy)
      .catch(() => {});
  }, []);
  const [pass, change] = useState("");
  const [minutes, time] = useState(localStorage.lockMinutes ?? "15");
  return (
    <details className="box db mt-5">
      <summary>
        <Monitor size={18} />
        Device, storage and data export
      </summary>
      <div className="db-line">
        {Object.entries({
          accent: ["Indigo", "Pine", "Blue", "Plum"],
          size: ["Standard", "Large", "Largest"],
          density: ["Comfortable", "Compact"],
        }).map(([name, options]) => (
          <label key={name}>
            Display {name}
            <select
              defaultValue={localStorage.getItem(name) ?? options[0]}
              onChange={(e) => {
                localStorage.setItem(name, e.target.value);
                appearance();
              }}
            >
              {options.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Lock after inactivity
          <select
            value={minutes}
            onChange={(e) => {
              time(e.target.value);
              localStorage.lockMinutes = e.target.value;
              window.dispatchEvent(new Event("lock-setting"));
            }}
          >
            {[1, 5, 10, 15, 30, 60].map((n) => (
              <option key={n} value={n}>
                {n} minutes
              </option>
            ))}
          </select>
        </label>
      </div>
      {legacy && (
        <button
          className="secondary"
          onClick={() => {
            if (
              confirm(
                "Remove old Assistant model storage for all accounts on this device? Your vault will stay intact.",
              )
            ) {
              act(async () => {
                await Dexie.delete("nexus-models");
                setLegacy(false);
                await window.caches?.delete("model-engine");
              });
            }
          }}
        >
          Remove old Assistant model storage
        </button>
      )}
      {!desktop && (
        <>
          <button
            className="secondary"
            onClick={() =>
              act(async () => {
                const info = await navigator.storage.estimate(),
                  data = await store.read();
                set(
                  Math.round((info.usage ?? 0) / 1024) +
                    " KiB used on this origin · " +
                    data.items.length +
                    " items · " +
                    data.pending +
                    " pending",
                );
              })
            }
          >
            Check local storage
          </button>
          <p>{space}</p>
          <button
            onClick={() =>
              act(async () => {
                await store.sync();
                const data = await store.read();
                if (data.pending || data.items.some((e) => e.remote))
                  throw Error("Resolve conflicts and pending changes first.");
                if (
                  !confirm(
                    "Clear the synced local vault and sign out? Keep an encrypted backup first.",
                  )
                )
                  return;
                await store.clearSynced();
                localStorage.removeItem("account");
                location.reload();
              })
            }
          >
            Clear synced local vault
          </button>
        </>
      )}
      <h3>Plaintext JSON</h3>
      <p>
        Contains private records and attachments. Separately locked journals
        remain sealed. Protect the file and use encrypted backups for
        restoration.
      </p>
      <label>
        Export passphrase
        <input
          type="password"
          value={pass}
          autoComplete="off"
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <button
        className="secondary"
        onClick={() =>
          act(async () => {
            try {
              await unlock(user.vault, pass);
            } catch {
              throw Error("Check your vault passphrase.");
            } finally {
              change("");
            }
            const { items } = await store.read();
            if (items.some((e) => e.remote))
              throw Error("Resolve conflicts before export.");
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob(
                [
                  JSON.stringify(
                    items.map((e) => ({ id: e.local.id, value: e.value })),
                  ),
                ],
                { type: "application/json" },
              ),
            );
            a.download = "nexus-private.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          })
        }
      >
        Download unencrypted JSON
      </button>
    </details>
  );
}
