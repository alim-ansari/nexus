import "./shell.css";
import { isMind } from "./mind/engine";
import { isWriting } from "../../../packages/schemas";
import { defaults, Modules, titles } from "./Modules";
import { navigation } from "../../../packages/schemas/collections";
import "./databases/styles.css";
import {
  ChartColumn,
  Workflow,
  Sparkles,
  PanelLeft,
  MoonStar,
  BriefcaseBusiness,
  Backpack,
  HeartPulse,
  Wallet,
  Database,
  Brain,
  CalendarDays,
} from "lucide-react";
import { plans, type Plan, dateKey, active, elapsed } from "./planning/engine";
import "./planning/styles.css";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Archive,
  Bell,
  House,
  Inbox,
  LockKeyhole,
  LogOut,
  Menu,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SquareCheckBig,
  X,
} from "lucide-react";
import { Brand, Theme } from "./controls";
import { Preferences } from "./Preferences";
import type { Store, Entry, Snapshot } from "./store";
import { item, type Account, type Item } from "../../../packages/schemas";
import {
  create,
  convert,
  reminders,
  toggle,
  type Kind,
  type View,
} from "./productivity/engine";
import { Editor, type Choice, type Draft } from "./productivity/Editor";
import {
  Home,
  Collection,
  SearchPanel,
  type Actions,
} from "./productivity/Lists";
import { useNotifications } from "./productivity/Notifications";
const Rules = lazy(() => import("./insights/Rules"));
const Insights = lazy(() => import("./insights/Insights"));
const Brief = lazy(() =>
  import("./insights/Insights").then((m) => ({ default: m.Brief })),
);
const Assistant = lazy(() => import("./assistant/Assistant"));
const AreaPage = lazy(() => import("./life/Area"));
const Wealth = lazy(() => import("./finance/Wealth"));
const Databases = lazy(() => import("./databases/Databases"));
const MindSpace = lazy(() => import("./mind/Mind"));
const Document = lazy(() => import("./mind/Document"));
const Planning = lazy(() => import("./planning/Plan"));
const Capture = lazy(() => import("./productivity/Capture"));
const links = {
  home: House,
  inbox: Inbox,
  task: SquareCheckBig,
  planner: CalendarDays,
  note: NotebookPen,
  journal: Brain,
  finance: Wallet,
  body: HeartPulse,
  activity: Sparkles,
  rule: Workflow,
  insights: ChartColumn,
  deen: MoonStar,
  career: BriefcaseBusiness,
  life: Backpack,
  database: Database,
  reminders: Bell,
  archive: Archive,
  settings: Settings,
};
type Props = {
  store: Store;
  desktopSettings?: React.ReactNode;
  user: Account;
  lock: () => void;
  logout: () => Promise<void>;
};
type Panel = "search" | "capture";
export default function Workspace({
  store,
  user,
  lock,
  logout,
  desktopSettings,
}: Props) {
  const [snapshot, setSnapshot] = useState<Snapshot>({ items: [], pending: 0 });
  const [status, setStatus] = useState("Loading");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [planDate, selectDate] = useState(() => dateKey(Date.now()));
  const [journalDate, setJournalDate] = useState<string>();
  const [view, setView] = useState<View>("home");
  const [selected, select] = useState<string>();
  const [ready, setReady] = useState(false);
  const [layout, configure] = useState(defaults);
  const visited = useRef(false);
  useEffect(() => {
    let live = true;
    store
      .navigation()
      .then((value) => {
        if (value && live) {
          const prefs = navigation.parse(value);
          configure(prefs);
          if (!visited.current) setView(prefs.landing);
        }
      })
      .catch(() => {
        if (live)
          setError(
            "Unable to load navigation. Defaults restored for this session.",
          );
      })
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, [store]);
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [seed, seedText] = useState("");
  const [panel, setPanel] = useState<Panel>();
  const [saving, setSaving] = useState(false);
  const [undo, setUndo] = useState<{ entry: Entry; before: Item }>();
  const [now, setNow] = useState(Date.now);
  const dirty = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const watcher = useRef<ReturnType<Store["watch"]> | null>(null);
  const version = useRef(0);
  async function refresh() {
    const current = ++version.current;
    try {
      const data = await store.read();
      if (current === version.current) setSnapshot(data);
    } catch {
      setError("Unable to verify local items. Lock and try again.");
    }
  }
  useEffect(() => {
    refresh();
    const w = (watcher.current = store.watch(setStatus, refresh));
    const tick = () => setNow(Date.now());
    const interval = setInterval(tick, 10000);
    window.addEventListener("focus", tick);
    return () => {
      version.current++;
      w.stop();
      store.db.close();
      clearInterval(interval);
      window.removeEventListener("focus", tick);
    };
  }, [store]);
  const { items } = snapshot;
  const runs = useRef<number[]>([]);
  const [automationError, ruleError] = useState("");
  useEffect(() => {
    if (saving || draft || panel) return;
    const rules = active(items, "rule").filter(
      (e) => e.value.enabled && e.value.runner === store.device,
    );
    if (!rules.length) return;
    let cancelled = false;
    async function run() {
      const { prepare } = await import("./insights/rules");
      const time = Date.now();
      runs.current = runs.current.filter((t) => t > time - 60000);
      if (runs.current.length >= 10) return;
      for (const r of rules) {
        if (cancelled) return;
        const job = await prepare(r.value, items, time, layout.currency);
        if (cancelled) return;
        if (job) {
          runs.current.push(time);
          await store.apply(job.changes, job.log);
          if (!cancelled) {
            await refresh();
            watcher.current?.run();
            ruleError("");
          }
          return;
        }
      }
    }
    run().catch((e) => {
      if (!cancelled)
        ruleError(
          "Automation paused for this check · " +
            (e instanceof Error ? e.message : "Unable to save"),
        );
    });
    return () => {
      cancelled = true;
    };
  }, [items, store, now, layout.currency, saving, draft, panel]);
  const running = active(items, "focus").find((e) => !e.value.finished);
  const conflicts = items.filter((i) => i.remote);
  const due = reminders(items).filter((e) => e.value!.remindAt! <= now);
  const notifications = useNotifications(
    store.owner,
    ready ? due : [],
    layout.notices,
    now,
  );
  async function act(action: () => Promise<unknown>) {
    if (saving) return;
    setError("");
    setMessage("");
    setUndo(undefined);
    setSaving(true);
    try {
      await action();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not complete this action.",
      );
    } finally {
      setSaving(false);
    }
  }
  function leave() {
    return !dirty.current || confirm("Discard unsaved changes?");
  }
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  function go(v: View) {
    if (!leave()) return false;
    dirty.current = false;
    window.scrollTo(0, 0);
    visited.current = true;
    if (v !== "activity") seedText("");
    setView(v);
    setMenu(false);
    setDraft(undefined);
    setPanel(undefined);
    setMessage("");
    setError("");
    setUndo(undefined);
    return true;
  }
  function add(k: Kind) {
    if (go(view)) setDraft({ initial: create(k) });
  }
  function ask(text: string) {
    if (go("activity")) seedText(text);
  }
  function open(e: Entry) {
    if (!e.remote && e.value?.kind === "rule") {
      go("rule");
      return;
    }
    if (!e.remote && e.value?.kind === "activity") {
      ask("");
      return;
    }
    if (!e.remote && e.value?.kind === "finance") {
      if (go("finance")) setDraft({ initial: e.value, entry: e });
      return;
    }
    if (!e.remote && e.value?.kind === "database" && !e.value.archived) {
      if (go("database")) select(e.local.id);
      return;
    }
    if (!e.remote && e.value?.kind === "row") {
      if (go("database")) {
        select(e.value.databaseId);
        setDraft({ entry: e, initial: e.value });
      }
      return;
    }
    if (go(view))
      setDraft({ entry: e, initial: e.value ?? e.other ?? create("note") });
  }
  function write(
    value: Item | null,
    entry?: Entry,
    choice?: Choice,
    destination?: View,
    allowUndo = true,
  ) {
    act(async () => {
      if (value !== null && !item.safeParse(value).success)
        throw Error("Check the fields and try again.");
      if (
        value &&
        (value.kind === "database" || value.kind === "row") &&
        new TextEncoder().encode(JSON.stringify(value)).length > 299980
      )
        throw Error(
          "Record too large. Reduce the text or attachments to fit 299 KB.",
        );
      const local = await store.save(value, entry, choice);
      await refresh();
      if (value?.kind === "database")
        select(value.archived ? undefined : local.id);
      if (value?.kind === "row") select(value.databaseId);
      if (!(panel && draft)) {
        dirty.current = false;
        if (destination) go(destination);
        setDraft(undefined);
      }
      setPanel(undefined);
      setNow(Date.now());
      if (entry?.value && !entry.remote && allowUndo && !panel)
        setUndo({ entry: { local, value }, before: entry.value });
      setMessage(
        choice ? "Conflict resolved" : value ? "Saved locally" : "Item deleted",
      );
      watcher.current?.run();
    });
  }
  const actions: Actions = {
    now,
    busy: saving,
    go,
    add,
    open,
    toggle: (e) => {
      if (e.value?.kind === "task") write(toggle(e.value, Date.now()), e);
    },
    alarm: (e, ms) => {
      if (e.value && e.value.kind !== "finance") {
        const times = [
          ...(ms ? [ms] : []),
          ...(e.value.extraReminders ?? []),
        ].sort((a, b) => a - b);
        write(
          {
            ...e.value,
            remindAt: times[0] ?? null,
            extraReminders: times.slice(1),
            updated: Date.now(),
          },
          e,
        );
      }
    },
  };
  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      dialog.current?.querySelector("input")?.focus();
    } else dialog.current?.close();
  }, [panel]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape" && !panel) {
        if (menu) closeMenu();
        else if (draft && !saving) go(view);
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey || menu || panel || saving)
        return;
      const key = e.key.toLowerCase();
      if (e.shiftKey && ["a", "n", "t"].includes(key)) {
        e.preventDefault();
        if (key === "a") ask("");
        else add(key === "n" ? "note" : "task");
        return;
      }
      if (key === "k" && !e.shiftKey) {
        e.preventDefault();
        setPanel("search");
      }
      if (key === "enter") {
        e.preventDefault();
        setPanel("capture");
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [menu, panel, draft, saving, view]);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 761px)");
    const reset = () => setMenu(false);
    desktop.addEventListener("change", reset);
    return () => desktop.removeEventListener("change", reset);
  }, []);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const menuClose = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (menu) menuClose.current?.focus();
  }, [menu]);
  function closeMenu() {
    setMenu(false);
    requestAnimationFrame(() => menuToggle.current?.focus());
  }
  const navigate = (v: keyof typeof links, short = false) => {
    const Icon = links[v];
    const current =
      view === v ||
      (v === "journal" && isMind(view)) ||
      (v === "planner" && view in plans);
    return (
      <button
        key={v}
        aria-current={current ? "page" : undefined}
        aria-label={
          short && v === "note" ? (layout.names[v] ?? titles[v]) : undefined
        }
        title={layout.names[v] ?? titles[v]}
        onClick={() => {
          if (go(v) && v === "database") select(undefined);
        }}
      >
        <Icon />
        <span className="truncate">
          {layout.names[v] ?? (short && v === "note" ? "Notes" : titles[v])}
        </span>
      </button>
    );
  };
  const custom = layout.order.some((k, i) => defaults.order[i] !== k);
  const groups = custom
    ? [["Workspace", layout.order] as const]
    : ([
        ["Workspace", layout.order.slice(0, 5)],
        ["Collections", layout.order.slice(5, 9)],
        ["Tools", layout.order.slice(9, 12)],
        ["Personal", layout.order.slice(12, 15)],
        ["Manage", layout.order.slice(15, -1)],
      ] as const);
  const mobile = (k: (typeof layout.mobile)[number]) =>
    k === "more" ? (
      <button key="more" onClick={() => setMenu(true)}>
        <Menu />
        More
      </button>
    ) : (
      navigate(k, true)
    );
  return (
    <div className={collapsed ? "workspace collapsed" : "workspace"}>
      {menu && (
        <button
          className="menu-shade"
          aria-label="Dismiss navigation"
          onClick={closeMenu}
        />
      )}
      <aside id="sidebar" className={menu ? "open" : ""}>
        <div className="side-head flex justify-between items-center">
          <Brand />
          <button
            className="mobile icon"
            aria-label="Close menu"
            ref={menuClose}
            onClick={closeMenu}
          >
            <X />
          </button>
        </div>
        <nav>
          {groups.map(([label, keys]) => {
            const visible = keys.filter((k) => !layout.hidden.includes(k));
            return visible.length ? (
              <div key={label} className="nav-group">
                <p>{label}</p>
                {visible.map((k) => navigate(k))}
              </div>
            ) : null;
          })}
          {active(items, "database").some((e) => e.value.pinned) && (
            <details open>
              <summary>Pinned</summary>
              {active(items, "database")
                .filter((e) => e.value.pinned)
                .map((e) => (
                  <button key={e.local.id} onClick={() => open(e)}>
                    <Database />
                    <span className="truncate">{e.value.title}</span>
                  </button>
                ))}
            </details>
          )}
        </nav>
        {!custom && <div className="settings-link">{navigate("settings")}</div>}
        <div className="account">
          <span aria-hidden className="avatar">
            {user.email.slice(0, 1).toUpperCase()}
          </span>
          <span className="truncate" title={user.email}>
            {user.email}
          </span>
          {!desktopSettings && (
            <button
              className="icon"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => {
                if (leave()) {
                  setMenu(false);
                  act(logout);
                }
              }}
            >
              <LogOut size={17} />
            </button>
          )}
        </div>
      </aside>
      <main inert={menu}>
        <header className="flex items-center gap-3">
          <button
            className="desktop icon"
            aria-label="Toggle sidebar"
            aria-expanded={!collapsed}
            aria-controls="sidebar"
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelLeft size={19} />
          </button>
          <button
            className="mobile icon"
            aria-label="Open menu"
            ref={menuToggle}
            aria-expanded={menu}
            aria-controls="sidebar"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <button className="finder" onClick={() => setPanel("search")}>
            <Search size={17} />
            <span>Search workspace</span>
            <kbd aria-hidden="true">
              {/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} K
            </kbd>
          </button>
          <button
            className="status ml-auto"
            onClick={() =>
              desktopSettings ? go("settings") : watcher.current?.run()
            }
          >
            {desktopSettings ? <Settings size={15} /> : <RefreshCw size={15} />}
            {saving ? "Saving…" : status}
            {snapshot.pending ? " · " + snapshot.pending + " pending" : ""}
          </button>
          {view !== "activity" &&
            !draft &&
            !layout.hidden.includes("activity") && (
              <button
                aria-label="Open assistant"
                title="Open assistant"
                className="icon assistant-launch"
                onClick={() => ask("")}
              >
                <Sparkles size={19} />
              </button>
            )}
          <Theme />
          <button
            className="icon"
            aria-label="Lock now"
            title="Lock vault"
            onClick={() => {
              if (leave()) lock();
            }}
          >
            <LockKeyhole size={18} />
          </button>
          <button
            className="primary desktop"
            onClick={() => setPanel("capture")}
          >
            <Plus size={17} />
            Quick capture
          </button>
        </header>
        <section
          className="desk"
          data-view={draft ? "editor" : view}
          onChangeCapture={() => {
            if (draft && !isWriting(draft.initial)) dirty.current = true;
          }}
        >
          {error && !panel && <p role="alert">{error}</p>}
          {message && (
            <div className="flex items-center gap-4">
              <p role="status">{message}</p>
              {undo && (
                <button
                  onClick={() =>
                    write(undo.before, undo.entry, undefined, undefined, false)
                  }
                >
                  Undo
                </button>
              )}
            </div>
          )}
          {status === "Sign in to sync" && (
            <button
              className="secondary mb-4"
              onClick={() => {
                if (leave()) lock();
              }}
            >
              Lock and switch account to sign in
            </button>
          )}
          {notifications.warning && <p role="alert">{notifications.warning}</p>}
          {!draft && conflicts.length > 0 && view !== "conflicts" && (
            <button className="notice" onClick={() => go("conflicts")}>
              Conflict detected · Review versions ({conflicts.length})
            </button>
          )}
          {!draft && due.length > 0 && view !== "reminders" && (
            <button className="notice" onClick={() => go("reminders")}>
              <Bell size={17} />
              {due.length} due · {due[0].value?.title}
            </button>
          )}
          {!draft && running && view !== "focus" && (
            <button className="notice" onClick={() => go("focus")}>
              {running.value.title} ·{" "}
              {running.value.mode !== "Stopwatch" &&
              elapsed(running.value, now) >= running.value.minutes * 60000
                ? "Time is up"
                : running.value.runningSince
                  ? "Timer running"
                  : "Timer paused"}
            </button>
          )}
          {automationError && (
            <p role="alert">
              {automationError}
              <button onClick={() => ruleError("")}>Dismiss</button>
            </p>
          )}
          {!draft && view === "insights" ? (
            <Suspense fallback={<p>Calculating…</p>}>
              <Insights
                now={now}
                items={items}
                currency={layout.currency}
                open={open}
              />
            </Suspense>
          ) : !draft && view === "rule" ? (
            <Suspense fallback={<p>Opening automations…</p>}>
              <Rules
                device={store.device}
                currency={layout.currency}
                items={items}
                busy={saving}
                save={(v, e) => write(v, e, undefined, "rule", false)}
              />
            </Suspense>
          ) : !draft && view === "activity" ? (
            <Suspense fallback={<p>Opening assistant…</p>}>
              <Assistant
                key={seed}
                items={items}
                seed={seed}
                open={open}
                currency={layout.currency}
                busy={saving}
                execute={async (changes, log) => {
                  setSaving(true);
                  try {
                    const results = await store.apply(changes, log);
                    await refresh();
                    watcher.current?.run();
                    return results;
                  } finally {
                    setSaving(false);
                  }
                }}
              />
            </Suspense>
          ) : !draft &&
            (view === "body" ||
              view === "deen" ||
              view === "life" ||
              view === "career") ? (
            <Suspense fallback={<p>Opening trackers…</p>}>
              <AreaPage
                key={view}
                area={view}
                items={items}
                open={open}
                create={(initial) => {
                  if (go("database")) {
                    select(undefined);
                    setDraft({ initial });
                  }
                }}
              />
            </Suspense>
          ) : (
              draft
                ? draft.initial.kind === "finance" && !draft.entry?.remote
                : view === "finance"
            ) ? (
            <Suspense fallback={<p>Opening Wealth…</p>}>
              <Wealth
                items={items}
                draft={draft}
                busy={saving}
                currency={layout.currency}
                vault={user.vault}
                owner={store.owner}
                setCurrency={(currency) =>
                  act(async () => {
                    const next = { ...layout, currency };
                    await store.configure(next);
                    configure(next);
                  })
                }
                edit={(initial, entry) => {
                  if (go("finance")) setDraft({ initial, entry });
                }}
                close={() => go("finance")}
                save={(value, entry) =>
                  write(value, entry, undefined, "finance", false)
                }
                dirty={() => {
                  dirty.current = true;
                }}
                insert={(records) =>
                  act(async () => {
                    await store.insertNew(records);
                    await refresh();
                    dirty.current = false;
                    go("finance");
                    watcher.current?.run();
                    setMessage("Saved locally · " + records.length);
                  })
                }
              />
            </Suspense>
          ) : (
              draft
                ? !draft.entry?.remote &&
                  (draft.initial.kind === "database" ||
                    draft.initial.kind === "row")
                : view === "database" || view === "row"
            ) ? (
            <Suspense fallback={<p>Opening database…</p>}>
              <Databases
                items={items}
                selected={selected}
                draft={draft}
                open={open}
                vault={user.vault}
                busy={saving}
                edit={(d) => {
                  if (go("database")) setDraft(d);
                }}
                close={() => go(view)}
                back={() => {
                  if (go("database")) select(undefined);
                }}
                dirty={() => {
                  dirty.current = true;
                }}
                save={(value, entry) =>
                  write(
                    value ? { ...value, updated: Date.now() } : null,
                    entry,
                    undefined,
                    value?.archived ? "archive" : "database",
                  )
                }
              />
            </Suspense>
          ) : draft && isWriting(draft.initial) && !draft.entry?.remote ? (
            <Suspense fallback={<p>Opening document…</p>}>
              <Document
                key={draft.entry?.local.operation ?? "new"}
                items={items}
                entry={draft.entry}
                initial={draft.initial}
                vault={user.vault}
                open={open}
                close={() => go(view)}
                dirty={dirty}
                convertNote={(note, entry, kind) => {
                  dirty.current = true;
                  setDraft({ entry, initial: convert(note, kind) });
                }}
                persist={async (value, entry) => {
                  const local = await store.save(value, entry);
                  await refresh();
                  watcher.current?.run();
                  return { local, value };
                }}
                finish={(result) => {
                  dirty.current = false;
                  if (result.value?.kind === "journal")
                    setJournalDate(result.value.date);
                  go(
                    result.value?.archived
                      ? "archive"
                      : (result.value?.kind ?? view),
                  );
                  setMessage(result.value ? "Saved locally" : "Item deleted");
                  if (draft.entry?.value)
                    setUndo({ entry: result, before: draft.entry.value });
                }}
              />
            </Suspense>
          ) : draft ? (
            <Editor
              items={items}
              key={draft.entry?.local.operation ?? "new"}
              draft={draft}
              busy={saving}
              close={() => go(view)}
              save={(value, choice) =>
                write(
                  value,
                  draft.entry,
                  choice,
                  choice
                    ? (value?.kind ?? view)
                    : value?.archived
                      ? "archive"
                      : (value?.kind ?? view),
                )
              }
            />
          ) : view === "note" || isMind(view) ? (
            <Suspense fallback={<p>Opening library…</p>}>
              <MindSpace
                journalDate={journalDate}
                key={view}
                view={view}
                items={items}
                actions={actions}
                compose={(initial) => {
                  if (go(view)) setDraft({ initial });
                }}
                commit={(v, e) => write({ ...v, updated: Date.now() }, e)}
              />
            </Suspense>
          ) : view in plans ? (
            <Suspense fallback={<p>Loading plan…</p>}>
              <Planning
                vault={user.vault}
                items={items}
                actions={actions}
                view={view as Plan}
                date={planDate}
                select={selectDate}
                compose={(initial) => {
                  if (go(view)) setDraft({ initial });
                }}
                commit={(v, e) => write({ ...v, updated: Date.now() }, e)}
                importEvents={async (records) => {
                  await store.importItems(
                    records.map((value) => ({
                      id: crypto.randomUUID(),
                      value,
                    })),
                  );
                  await refresh();
                  watcher.current?.run();
                  setMessage("Imported " + records.length + " events.");
                }}
              />
            </Suspense>
          ) : view === "settings" ? (
            <Preferences
              desktopSettings={desktopSettings}
              user={user}
              store={store}
              saving={saving}
              act={act}
              setMessage={setMessage}
              refresh={() => {
                refresh();
                watcher.current?.run();
              }}
              {...notifications}
            >
              <Modules
                initial={layout}
                save={(prefs) =>
                  act(async () => {
                    await store.configure(prefs);
                    configure(prefs);
                    setMessage("Navigation saved on this device");
                  })
                }
              />
            </Preferences>
          ) : view === "home" ? (
            <Home
              actions={actions}
              items={items}
              owner={store.owner}
              plan={(date) => {
                if (go("planner")) selectDate(date);
              }}
              showPlan={!layout.hidden.includes("planner")}
            >
              {!layout.hidden.includes("insights") && (
                <Suspense fallback={null}>
                  <Brief
                    now={now}
                    items={items}
                    currency={layout.currency}
                    open={() => go("insights")}
                  />
                </Suspense>
              )}
            </Home>
          ) : (
            <Collection
              key={view}
              view={view}
              items={items}
              actions={actions}
            />
          )}
        </section>
        {!draft && (
          <div className="bottom mobile">
            {layout.mobile.slice(0, 2).map(mobile)}
            <button
              aria-label="Quick capture"
              onClick={() => setPanel("capture")}
            >
              <Plus />
            </button>
            {layout.mobile.slice(2).map(mobile)}
          </div>
        )}
      </main>
      <dialog
        ref={dialog}
        aria-label={panel === "search" ? "Search" : "Quick capture"}
        onCancel={() => setPanel(undefined)}
      >
        <div className="flex items-center justify-between mb-4">
          <h3>{panel === "search" ? "Search" : "Quick capture"}</h3>
          <button
            className="icon"
            aria-label="Close dialog"
            onClick={() => setPanel(undefined)}
          >
            <X />
          </button>
        </div>
        {panel && error && <p role="alert">{error}</p>}
        {panel === "search" ? (
          <SearchPanel
            saved={layout.searches}
            recent={layout.recent}
            persist={(searches, recent) => {
              const next = { ...layout, searches, recent };
              configure(next);
              store
                .configure(next)
                .catch(() => setError("Could not save search preferences."));
            }}
            ask={ask}
            items={items}
            actions={actions}
          />
        ) : panel === "capture" ? (
          <Suspense fallback={<p>Loading capture…</p>}>
            <Capture
              ask={ask}
              busy={saving}
              submit={(v) => write(v, undefined, undefined, v.kind)}
            />
          </Suspense>
        ) : null}
      </dialog>
    </div>
  );
}
