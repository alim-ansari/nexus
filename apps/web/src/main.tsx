import { appearance } from "./Device";
import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, Check, Copy, ShieldCheck } from "lucide-react";
import { createVault, unlock } from "../../../packages/crypto";
import { account } from "../../../packages/schemas";
import { request, RequestError } from "../../../packages/sync";
import { Store } from "./store";
const Workspace = lazy(() => import("./Workspace"));
import "./style.css";
import "./productivity/styles.css";

import { Brand, Theme, Field } from "./controls";
appearance();
function cached() {
  try {
    return account.parse(JSON.parse(localStorage.account));
  } catch {
    return null;
  }
}
function App() {
  const [user, setUser] = useState(cached);
  const [mode, setMode] = useState(user ? "unlock" : "login");
  const [secret, setSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const [store, setStore] = useState<Store>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    const reset = (e: StorageEvent) => {
      if (e.key === "account" && e.oldValue !== e.newValue) location.reload();
    };
    window.addEventListener("storage", reset);
    return () => window.removeEventListener("storage", reset);
  }, []);
  function switchTo(next: string) {
    setError("");
    setMode(next);
  }
  function lock() {
    setStore(undefined);
    setSecret("");
    setCopied(false);
    switchTo("unlock");
  }
  useEffect(() => {
    if (!store) return;
    let timeout: number;
    const reset = () => {
      clearTimeout(timeout);
      const minutes = Number(localStorage.lockMinutes);
      timeout = window.setTimeout(
        lock,
        ([1, 5, 10, 15, 30, 60].includes(minutes) ? minutes : 15) * 60000,
      );
    };
    reset();
    const events = ["pointerdown", "keydown", "input", "lock-setting"];
    events.forEach((event) => window.addEventListener(event, reset));
    return () => {
      clearTimeout(timeout);
      events.forEach((event) => window.removeEventListener(event, reset));
    };
  }, [store, secret]);
  async function logout() {
    await request("logout", {});
    localStorage.removeItem("account");
    setUser(null);
    lock();
    switchTo("login");
  }
  const register = mode === "register",
    login = mode === "login",
    recover = mode === "recover";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email")).trim(),
      password = String(data.get("password")),
      pass = String(data.get("pass"));
    try {
      if (login || register) {
        if (password.trim() === pass.trim() && register) {
          setError("Use a separate vault passphrase.");
          return;
        }
        const fresh = register ? await createVault(pass) : null;
        const result = account.parse(
          await request(mode, {
            email,
            password,
            code:
              login && data.get("code") ? String(data.get("code")) : undefined,
            invitation:
              register && data.get("invitation")
                ? String(data.get("invitation")).trim()
                : undefined,
            vault: fresh?.vault,
          }),
        );
        localStorage.account = JSON.stringify(result);
        setUser(result);
        if (fresh) {
          setSecret(fresh.secret);
          setStore(new Store(result.vault.id, fresh.key));
        }
        switchTo("unlock");
      } else if (user) {
        setStore(
          new Store(user.vault.id, await unlock(user.vault, pass, recover)),
        );
      }
    } catch (e) {
      setError(
        e instanceof RequestError
          ? register && e.status === 403
            ? "Registration is closed or the invitation is invalid."
            : e.status === 401
              ? "Check your email, password and authenticator code, if enabled."
              : e.message
          : login || register
            ? "Could not connect. Check your connection and try again."
            : "Could not unlock. Check your " +
              (recover ? "recovery key." : "vault passphrase."),
      );
    } finally {
      setBusy(false);
    }
  }
  if (store && user && !secret)
    return (
      <Suspense
        fallback={
          <p className="p-8" role="status">
            Opening workspace…
          </p>
        }
      >
        <Workspace store={store} user={user} lock={lock} logout={logout} />
      </Suspense>
    );
  const title = secret
    ? "Save your recovery key"
    : register
      ? "Create your account"
      : login
        ? "Welcome back"
        : recover
          ? "Recover your vault"
          : "Unlock your vault";
  const subtitle = secret
    ? "Store this key somewhere safe and offline. Losing both your passphrase and recovery key makes your data permanently inaccessible."
    : register
      ? "Set up your private workspace."
      : login
        ? "Sign in to your personal workspace."
        : user?.email;
  return (
    <main className="gate">
      <section className="scene">
        <Brand />
        <div className="caption">
          <div className="eyebrow flex items-center gap-3">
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
        <header className="flex items-center justify-between">
          <Brand />
          <Theme />
        </header>
        <div className="panel">
          <h2>{title}</h2>
          <p className="sub">{subtitle}</p>
          {secret ? (
            <div className="grid gap-5">
              <code>{secret}</code>
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(secret);
                    setCopied(true);
                  } catch {
                    setError("Select and copy the key manually.");
                  }
                }}
              >
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy key"}
              </button>
              <button
                className="primary"
                onClick={() => {
                  setSecret("");
                  setError("");
                }}
              >
                I saved my key <ArrowRight />
              </button>
            </div>
          ) : (
            <form key={mode} onSubmit={submit}>
              {(login || register) && (
                <>
                  <Field
                    label="Email address"
                    name="email"
                    placeholder="you@example.com"
                    autoComplete="username"
                  />
                  <Field
                    label="Password"
                    name="password"
                    placeholder={
                      login ? "Enter your password" : "At least 12 characters"
                    }
                    autoComplete={login ? "current-password" : "new-password"}
                  />
                </>
              )}
              {register && location.protocol === "https:" && (
                <Field
                  label="Owner invitation"
                  name="invitation"
                  placeholder="Paste the server invitation"
                  autoComplete="off"
                />
              )}
              {login && (
                <details className="db">
                  <summary>Use an authenticator code</summary>
                  <label>
                    One-time password
                    <input
                      name="code"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      autoComplete="one-time-code"
                    />
                  </label>
                </details>
              )}
              {!login && (
                <Field
                  label={recover ? "Recovery key" : "Vault passphrase"}
                  name="pass"
                  placeholder={
                    recover
                      ? "Paste your recovery key"
                      : register
                        ? "Different from password, 12+ characters"
                        : "Enter your vault passphrase"
                  }
                  autoComplete="off"
                />
              )}
              {register && (
                <p className="help">
                  Your passphrase encrypts your data on this device. Keep it
                  separate from your account password.
                </p>
              )}
              <button
                className="primary w-full"
                disabled={busy || (!online && (register || login))}
              >
                {busy
                  ? "Please wait…"
                  : register
                    ? "Create account"
                    : login
                      ? "Sign in"
                      : "Unlock vault"}
                {!busy && <ArrowRight size={18} />}
              </button>
              {login || register ? (
                <div className="switch">
                  {login ? "New to NEXUS?" : "Already have an account?"}{" "}
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => switchTo(login ? "register" : "login")}
                  >
                    {login ? "Create account" : "Sign in"}
                  </button>
                </div>
              ) : (
                <div className="switch flex justify-between">
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => switchTo(recover ? "unlock" : "recover")}
                  >
                    {recover ? "Use passphrase" : "Use recovery key"}
                  </button>
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => switchTo("login")}
                  >
                    Switch account
                  </button>
                </div>
              )}
              {user && (login || register) && (
                <button
                  className="mx-auto mt-4"
                  type="button"
                  disabled={busy}
                  onClick={() => switchTo("unlock")}
                >
                  Unlock cached vault
                </button>
              )}
            </form>
          )}
          {!online && (
            <p className="mt-4">
              Offline · Only cached vaults can be unlocked.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer className="flex gap-2 items-center justify-center">
          <ShieldCheck size={17} />
          End-to-end encrypted
        </footer>
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
