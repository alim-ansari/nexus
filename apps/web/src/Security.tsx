import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { rewrap } from "../../../packages/crypto";
import { account, devices, type Account } from "../../../packages/schemas";
import { request } from "../../../packages/sync";
import type { Store } from "./store";
export function Security({
  user,
  store,
  act,
  saving,
  notify,
}: {
  user: Account;
  store: Store;
  act: (fn: () => Promise<unknown>) => void;
  saving: boolean;
  notify: (m: string) => void;
}) {
  const [sessions, set] = useState<ReturnType<typeof devices.parse>>();
  const [secret, enrol] = useState("");
  const [operation, choose] = useState("vault");
  const [recover, useRecovery] = useState(false);
  const path = (s: string) => s + "?owner=" + store.owner;
  async function load() {
    set(devices.parse(await request(path("sessions"))));
  }
  function forget() {
    localStorage.removeItem("account");
    location.reload();
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (k: string) => String(data.get(k) ?? "");
    const auth = { password: get("password"), code: get("code") || undefined };
    act(async () => {
      let payload: object = auth;
      if (operation === "delete-account") {
        if (get("email") !== user.email)
          throw Error("Enter your current account email to confirm.");
        if ((await store.read()).pending)
          throw Error("Sync pending changes first.");
        if (
          !confirm(
            "Permanently delete this account and its server history? Local encrypted copies on other devices and external backups will remain.",
          )
        )
          return;
        await request(path(operation), payload);
        localStorage.removeItem("account");
        await store.db.delete();
        forget();
        return;
      }
      if (operation === "vault") {
        if (
          get("next") !== get("confirm") ||
          get("next").trim() === auth.password.trim()
        )
          throw Error(
            "Match the new passphrases and keep them separate from your account password.",
          );
        const vault = await rewrap(
          user.vault,
          get("old"),
          get("next"),
          recover,
        ).catch(() => {
          throw Error(
            "Check your current vault credential and new passphrase.",
          );
        });
        payload = { ...auth, vault, previous: user.vault.salt };
      } else if (operation === "profile")
        payload = { ...auth, email: get("email") };
      else payload = { ...auth, secret: secret || undefined };
      if (
        !confirm(
          "Apply this security change, revoke other sessions and lock this vault?",
        )
      )
        return;
      const updated = account.parse(await request(path(operation), payload));
      localStorage.account = JSON.stringify(updated);
      location.reload();
    });
  }
  return (
    <details className="box db mt-5">
      <summary>
        <KeyRound size={18} />
        Sessions and account security
      </summary>
      <fieldset disabled={saving}>
        <p>
          Revocation stops future sync. A device with cached encrypted data can
          still unlock it offline.
        </p>
        <div className="db-line">
          <button className="secondary" onClick={() => act(load)}>
            List devices
          </button>
          <button
            onClick={() =>
              act(async () => {
                if (confirm("Revoke all sessions and sign out here?")) {
                  await request(path("revoke"), { id: "all" });
                  forget();
                }
              })
            }
          >
            Sign out everywhere
          </button>
        </div>
        {sessions?.sessions.map((s) => (
          <div className="db-line" key={s.id}>
            {s.browser} · expires {new Date(s.expires).toLocaleString()}{" "}
            {s.current ? (
              "This session"
            ) : (
              <button
                className="secondary"
                onClick={() =>
                  act(async () => {
                    await request(path("revoke"), { id: s.id });
                    await load();
                    notify("Session revoked");
                  })
                }
              >
                Revoke
              </button>
            )}
          </div>
        ))}
        <label>
          Security action
          <select
            value={operation}
            onChange={(e) => {
              choose(e.target.value);
              enrol("");
              if (e.target.value === "factor") act(load);
            }}
          >
            <option value="vault">Change vault passphrase</option>
            <option value="profile">Change email</option>
            <option value="factor">Authenticator codes</option>
            <option value="delete-account">Delete account</option>
          </select>
        </label>
        <form key={operation} onSubmit={submit}>
          {operation === "vault" ? (
            <>
              <p>
                Keep the original passphrase for older backups. This preserves
                your recovery key. Previously cached vaults still accept their
                old passphrase.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={recover}
                  onChange={(e) => useRecovery(e.target.checked)}
                />{" "}
                Use recovery material
              </label>
              <label>
                {recover
                  ? "Existing recovery key"
                  : "Existing vault passphrase"}
                <input type="password" autoComplete="off" name="old" required />
              </label>
              <label>
                New vault passphrase
                <input
                  type="password"
                  name="next"
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </label>
              <label>
                Confirm vault passphrase
                <input
                  type="password"
                  name="confirm"
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </label>
            </>
          ) : operation === "factor" ? (
            sessions?.factor ? (
              <p>Enter the current code to disable two-step sign-in.</p>
            ) : (
              <>
                <p>
                  Set up six-digit TOTP with a 30-second interval. Save the
                  secret separately. Lost authenticator access can lock you out
                  of online sign-in even with the vault recovery key.
                </p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    act(async () => {
                      const data = await request(path("factor-secret"), {});
                      enrol(data.secret);
                    })
                  }
                >
                  Generate setup secret
                </button>
                {secret && <code>{secret}</code>}
              </>
            )
          ) : (
            <label>
              {operation === "profile" ? "New email" : "Confirm account email"}
              <input type="email" required name="email" />
            </label>
          )}
          <label>
            Confirm account password
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            Authenticator code if configured
            <input
              name="code"
              pattern="[0-9]{6}"
              inputMode="numeric"
              autoComplete="one-time-code"
              required={operation === "factor" || sessions?.factor}
            />
          </label>
          <button
            className="primary"
            disabled={operation === "factor" && !sessions?.factor && !secret}
          >
            {operation === "delete-account"
              ? "Delete server account"
              : "Apply security change"}
          </button>
        </form>
      </fieldset>
    </details>
  );
}
