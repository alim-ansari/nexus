import { Device } from "./Device";
import { Security } from "./Security";
import { unlock } from "../../../packages/crypto";
import { Backup } from "./Backup";
import { Bell, ShieldCheck } from "lucide-react";
import { Field } from "./controls";
import { request } from "../../../packages/sync";
import type { Account } from "../../../packages/schemas";
import type { FormEvent } from "react";
import type { Store } from "./store";
export function Preferences({
  children,
  desktopSettings,
  store,
  user,
  refresh,
  act,
  setMessage,
  saving,
  enabled,
  history,
  change,
}: {
  children?: React.ReactNode;
  desktopSettings?: React.ReactNode;
  store: Store;
  user: Account;
  refresh: () => void;
  act: (action: () => Promise<unknown>) => void;
  setMessage: (m: string) => void;
  saving: boolean;
  enabled: boolean;
  history: string[];
  change: () => void;
}) {
  function password(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const data = new FormData(target);
    act(async () => {
      const matches = await unlock(user.vault, String(data.get("next"))).then(
        () => true,
        () => false,
      );
      if (matches)
        throw Error("Choose a password different from your vault passphrase.");
      if (!data.get("code")) data.delete("code");
      await request("password?owner=" + store.owner, Object.fromEntries(data));
      target.reset();
      setMessage("Password updated. Other sessions signed out.");
    });
  }
  return (
    <div className="settings">
      <h2>Settings</h2>
      <p className="sub">{user.email}</p>
      {children}
      {desktopSettings ? (
        <>
          {desktopSettings}
          <Device desktop user={user} store={store} act={act} />
        </>
      ) : (
        <>
          <details className="box">
            <summary>
              <ShieldCheck size={18} />
              Privacy & account password
            </summary>
            <p className="my-4">
              Your vault locks automatically after inactivity. Signing out keeps
              encrypted items on this device, including pending changes.
            </p>
            <h3>Change account password</h3>
            <p className="sub">
              This signs out other sessions. Your vault passphrase stays the
              same.
            </p>
            <form onSubmit={password}>
              <Field
                label="Current password"
                name="current"
                placeholder="Current password"
                autoComplete="current-password"
              />
              <Field
                label="New password"
                name="next"
                placeholder="At least 12 characters"
                autoComplete="new-password"
              />
              <details className="db">
                <summary>Use an authenticator code</summary>
                <label>
                  One-time password
                  <input
                    name="code"
                    pattern="[0-9]{6}"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                  />
                </label>
              </details>
              <button disabled={saving} className="primary">
                Update password
              </button>
            </form>
          </details>
          <Device user={user} store={store} act={act} />
          <Security
            user={user}
            store={store}
            act={act}
            saving={saving}
            notify={setMessage}
          />
          <Backup store={store} vault={user.vault} refresh={refresh} />
        </>
      )}
      <section className="box mt-5">
        <h3>
          <Bell size={18} />
          Reminder notifications
        </h3>
        <details>
          <summary>Alerts since unlock ({history.length})</summary>
          {history.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </details>
        <p className="my-4">
          Optional browser alerts show generic text on this device. Keep NEXUS
          open and unlocked. Background tabs may be delayed. Missed reminders
          appear when you return.
        </p>
        <button className="secondary" onClick={change}>
          {enabled ? "Disable" : "Enable"} notifications
        </button>
      </section>
    </div>
  );
}
