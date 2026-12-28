import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Archive, LockKeyhole, Star, Trash2, X } from "lucide-react";
import {
  isWriting,
  item,
  type Writing,
  type Vault,
} from "../../../../packages/schemas";
import { openJournal, sealJournal, unlock } from "../../../../packages/crypto";
import type { Entry } from "../store";
import { labels, localTime, when } from "../productivity/engine";
import { documentHistory, prompts, wouldCycle } from "./engine";
import "./styles.css";
const Rich = lazy(() => import("./Rich"));

type Props = {
  items: Entry[];
  initial: Writing;
  entry?: Entry;
  vault: Vault;
  dirty: RefObject<boolean>;
  convertNote: (
    next: Writing,
    e: Entry | undefined,
    kind: "inbox" | "task",
  ) => void;
  persist: (v: Writing | null, e?: Entry) => Promise<Entry>;
  finish: (e: Entry) => void;
  close: () => void;
  open: (e: Entry) => void;
};
export default function Document(props: Props) {
  const { initial, close } = props;
  const [secret, setSecret] = useState("");
  const [clear, setClear] = useState<Writing>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (initial.kind === "journal" && initial.privateBox && !clear)
    return (
      <form
        className="box entry-lock"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            setClear(await openJournal(initial, secret));
          } catch {
            setError(
              "Could not unlock this entry. Check the entry passphrase.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <LockKeyhole />
        <h3>Locked entry · {initial.date}</h3>
        <label>
          Entry passphrase
          <input
            type="password"
            className="input w-full mt-2"
            required
            autoComplete="off"
            autoFocus
            onChange={(e) => setSecret(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="flex gap-4">
          <button disabled={busy} className="primary">
            Unlock entry
          </button>
          <button type="button" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    );
  return <Writer {...props} initial={clear ?? initial} pass={secret} />;
}
function Writer({
  initial,
  entry,
  items,
  vault,
  dirty,
  pass,
  persist,
  finish,
  close,
  open,
  convertNote,
}: Props & { pass: string }) {
  const [doc, setDoc] = useState(initial);
  const [rich, setRich] = useState(false);
  const [outline, showOutline] = useState(false);
  const [lock, setLock] = useState(!!pass);
  const [password, setPassword] = useState(pass);
  const [confirmKey, setConfirmKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [tags, setTags] = useState(initial.tags.join(", "));
  const [revision, change] = useState(0);
  const currentEdit = useRef(0);
  const latest = useRef(entry);
  const saved = useRef(0);
  const running = useRef(false);
  const [versions, setVersions] = useState(initial.versions ?? []);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const journal = doc.kind === "journal";
  const label = labels[doc.kind];
  const tagList = () => [
    ...new Set(
      tags
        .split(",")
        .map((t) => t.trim().replace(/^#/, ""))
        .filter(Boolean),
    ),
  ];
  function move(kind: "inbox" | "task") {
    if (running.current) return;
    if (
      !confirm(
        "Continue in the " +
          kind +
          " editor? Saving there will replace this note, including its page links and version history.",
      )
    )
      return;
    convertNote({ ...doc, tags: tagList() }, latest.current, kind);
  }
  function update(values: Partial<Writing>) {
    setDoc((d) => ({ ...d, ...values }) as Writing);
    change(++currentEdit.current);
    dirty.current = true;
    setStatus("");
    setError("");
  }
  const available = items.filter(
    (e) =>
      !e.remote &&
      e.local.id !== latest.current?.local.id &&
      e.value &&
      isWriting(e.value) &&
      e.value.kind !== "journal" &&
      !e.value.archived,
  );
  const backlinks = available.filter(
    (e) =>
      latest.current &&
      e.value &&
      isWriting(e.value) &&
      (e.value.related?.includes(latest.current.local.id) ||
        e.value.parentId === latest.current.local.id),
  );
  async function save(action: "auto" | "save" | "archive" | "delete") {
    if (running.current) {
      setStatus("Save in progress…");
      return;
    }
    if (action === "delete" && !confirm("Delete this item on all devices?"))
      return;
    if (action === "save" && saved.current === revision && latest.current) {
      finish(latest.current);
      return;
    }
    running.current = true;
    if (action !== "auto") setBusy(true);
    else setStatus("Saving…");
    setError("");
    try {
      let next: Writing | null = null;
      if (action !== "delete") {
        if (!doc.title.trim()) throw Error("Enter a title.");
        if (
          doc.parentId &&
          wouldCycle(items, latest.current?.local.id, doc.parentId)
        )
          throw Error("A page cannot be nested inside itself.");
        const before = latest.current?.value;
        const history = documentHistory(
          before &&
            isWriting(before) &&
            !(before.kind === "journal" && before.privateBox)
            ? before
            : entry
              ? initial
              : undefined,
          doc,
        );
        const result = item.safeParse({
          ...doc,
          updated: Date.now(),
          versions: history,
          archived: action === "archive" ? !doc.archived : doc.archived,
          tags: tagList(),
        });
        if (!result.success) throw Error(result.error.issues[0].message);
        if (!isWriting(result.data)) throw Error("Invalid document.");
        next = result.data;
        if (next.kind === "journal" && lock) {
          if (!pass && password !== confirmKey)
            throw Error("Entry passphrases must match.");
          next = await sealJournal(next, password);
        }
      }
      const result = await persist(next, latest.current);
      latest.current = result;
      saved.current = revision;
      if (next) setVersions(next.versions ?? []);
      if (action === "auto") {
        if (currentEdit.current === revision) {
          dirty.current = false;
          setStatus("Saved locally");
        }
      } else finish(result);
    } catch (e) {
      setStatus("");
      setError(
        e instanceof Error ? e.message : "Unable to save this document.",
      );
    } finally {
      setBusy(false);
      running.current = false;
    }
  }
  useEffect(() => {
    if (journal || !revision || revision === saved.current || !doc.title.trim())
      return;
    const timer = window.setTimeout(() => save("auto"), 2200);
    return () => clearTimeout(timer);
  }, [revision]);
  async function download(form: HTMLFormElement) {
    const key = String(new FormData(form).get("pass"));
    form.reset();
    try {
      await unlock(vault, key);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob(["# " + doc.title + "\n\n" + doc.body], {
          type: "text/markdown",
        }),
      );
      a.download = "nexus-document.md";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      setError("Check your vault passphrase before exporting.");
    }
  }
  return (
    <section className="writer">
      <div className="dochead">
        <h2>
          {entry ? "Edit" : "New"} {label}
        </h2>
        <span className="help ml-auto">{busy ? "Saving…" : status}</span>
        {!journal && (
          <button
            className="icon"
            aria-label="Favourite"
            aria-pressed={!!doc.favorite}
            onClick={() => update({ favorite: !doc.favorite })}
          >
            <Star size={19} fill={doc.favorite ? "currentColor" : "none"} />
          </button>
        )}
        <button
          className="icon"
          disabled={busy}
          aria-label="Close editor"
          onClick={close}
        >
          <X />
        </button>
      </div>
      <fieldset disabled={busy}>
        {doc.kind === "journal" && (
          <div className="box journal-options">
            <div className="fields">
              <label>
                Entry date
                <input
                  type="date"
                  value={doc.date}
                  onChange={(e) => update({ date: e.target.value })}
                />
              </label>
              <label>
                Mood
                <input
                  placeholder="How do you feel?"
                  maxLength={50}
                  value={doc.mood}
                  onChange={(e) => update({ mood: e.target.value })}
                />
              </label>
            </div>
            <details>
              <summary>Writing prompt</summary>
              <label>
                Writing prompt
                <select
                  defaultValue={
                    Object.entries(prompts).find(
                      ([, s]) => s === doc.prompt,
                    )?.[0] ?? "Custom"
                  }
                  onChange={(e) =>
                    update({
                      prompt: prompts[e.target.value as keyof typeof prompts],
                    })
                  }
                >
                  {Object.keys(prompts).map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <input
                aria-label="Custom prompt"
                className="input w-full mt-3"
                maxLength={500}
                placeholder="Write your own prompt"
                value={doc.prompt}
                onChange={(e) => update({ prompt: e.target.value })}
              />
            </details>
            {!entry && (
              <label className="checkfield mt-3">
                <input
                  type="checkbox"
                  checked={lock}
                  onChange={(e) => {
                    setLock(e.target.checked);
                    update({});
                  }}
                />
                Lock with a separate passphrase
              </label>
            )}
            {lock && !entry && (
              <>
                <p className="help">
                  Only the date is listed. Losing this passphrase makes the
                  entry unreadable, even with the vault recovery key.
                </p>
                <div className="fields">
                  <label>
                    Entry passphrase
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="12 or more characters"
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  <label>
                    Confirm entry passphrase
                    <input
                      type="password"
                      autoComplete="new-password"
                      onChange={(e) => setConfirmKey(e.target.value)}
                    />
                  </label>
                </div>
              </>
            )}
          </div>
        )}
        <div className="box paper">
          <input
            autoFocus
            className="doc-title"
            aria-label="Title"
            maxLength={160}
            placeholder="Title"
            value={doc.title}
            onChange={(e) => update({ title: e.target.value })}
          />
          <div className="modes">
            <button
              aria-pressed={!rich && !outline}
              onClick={() => {
                showOutline(false);
                setRich(false);
              }}
            >
              Markdown
            </button>
            <button
              aria-pressed={rich && !outline}
              onClick={() => {
                showOutline(false);
                setRich(true);
              }}
            >
              Rich text
            </button>
            <button aria-pressed={outline} onClick={() => showOutline(true)}>
              Outline
            </button>
          </div>
          {outline ? (
            <Outline body={doc.body} />
          ) : rich ? (
            <Suspense fallback={<p>Loading rich editor…</p>}>
              <Rich body={doc.body} update={(body) => update({ body })} />
            </Suspense>
          ) : (
            <textarea
              aria-label={doc.kind === "note" ? "Note body" : "Body"}
              ref={textarea}
              placeholder="Start writing…"
              maxLength={40000}
              value={doc.body}
              onChange={(e) => update({ body: e.target.value })}
            />
          )}
          {doc.body.split("\n").some((l) => /^#{1,6} /.test(l)) && (
            <details>
              <summary>Contents</summary>
              {[...doc.body.matchAll(/^#{1,6} (.+)$/gm)].map((m) => (
                <button
                  className="toc"
                  key={m.index}
                  onClick={() => {
                    showOutline(false);
                    setRich(false);
                    requestAnimationFrame(() => {
                      textarea.current?.focus();
                      textarea.current?.setSelectionRange(
                        m.index,
                        m.index + m[0].length,
                      );
                    });
                  }}
                >
                  {m[1]}
                </button>
              ))}
            </details>
          )}
          <details>
            <summary>
              {journal ? "Tags" : "Tags, folder, reminder & template"}
            </summary>
            <div className="fields">
              <label>
                Tags
                <input
                  value={tags}
                  placeholder="work, personal"
                  onChange={(e) => {
                    setTags(e.target.value);
                    update({});
                  }}
                />
              </label>
              {!journal && (
                <>
                  <label>
                    Folder
                    <input
                      placeholder="Topic / Collection"
                      maxLength={160}
                      value={doc.folder ?? ""}
                      onChange={(e) => update({ folder: e.target.value })}
                    />
                  </label>
                  <label>
                    Reminder
                    <input
                      type="datetime-local"
                      value={doc.remindAt ? localTime(doc.remindAt) : ""}
                      onChange={(e) =>
                        update({
                          remindAt: e.target.value
                            ? new Date(e.target.value).getTime()
                            : null,
                        })
                      }
                    />
                  </label>
                </>
              )}
            </div>
            {!journal && (
              <>
                <label className="checkfield">
                  <input
                    type="checkbox"
                    checked={!!doc.template}
                    onChange={(e) => update({ template: e.target.checked })}
                  />
                  Use as a template
                </label>
              </>
            )}
          </details>
          {!journal && (
            <>
              <details>
                <summary>Page links and backlinks ({backlinks.length})</summary>
                <div className="fields">
                  <label>
                    Parent page
                    <select
                      value={doc.parentId ?? ""}
                      onChange={(e) =>
                        update({ parentId: e.target.value || null })
                      }
                    >
                      <option value="">None</option>
                      {available.map((e) => (
                        <option key={e.local.id} value={e.local.id}>
                          {e.value?.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Link a page
                    <select
                      value=""
                      onChange={(e) =>
                        update({
                          related: [...(doc.related ?? []), e.target.value],
                        })
                      }
                    >
                      <option disabled value="">
                        Choose a page
                      </option>
                      {available
                        .filter((e) => !doc.related?.includes(e.local.id))
                        .map((e) => (
                          <option key={e.local.id} value={e.local.id}>
                            {e.value?.title}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
                {doc.related?.map((id) => {
                  const target = available.find((e) => e.local.id === id);
                  return (
                    <div className="slot" key={id}>
                      {target ? (
                        <button onClick={() => open(target)}>
                          {target.value?.title}
                        </button>
                      ) : (
                        "Unavailable"
                      )}
                      <button
                        className="ml-auto"
                        onClick={() =>
                          update({
                            related: doc.related?.filter((k) => k !== id),
                          })
                        }
                      >
                        Unlink
                      </button>
                    </div>
                  );
                })}
                {backlinks.map((e) => (
                  <button
                    key={e.local.id}
                    className="slot"
                    onClick={() => open(e)}
                  >
                    Linked from {e.value?.title}
                  </button>
                ))}
              </details>
            </>
          )}
          {doc.kind === "note" && (
            <details>
              <summary>Move note</summary>
              <div className="flex gap-4">
                <button className="secondary" onClick={() => move("inbox")}>
                  Move to inbox
                </button>
                <button className="secondary" onClick={() => move("task")}>
                  Convert to task
                </button>
              </div>
            </details>
          )}
          {versions.length > 0 && (
            <details>
              <summary>Version history ({versions.length})</summary>
              {versions.map((v, i) => (
                <button
                  className="slot"
                  key={i}
                  onClick={() => {
                    showOutline(false);
                    setRich(false);
                    update({ title: v.title, body: v.body });
                  }}
                >
                  Restore {when(v.at)} · {v.title}
                </button>
              ))}
            </details>
          )}
        </div>
        <p className="help mt-3">
          {journal
            ? "Save your entry before leaving."
            : "Titled documents save automatically after a pause."}
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button className="primary" onClick={() => save("save")}>
            Save {label}
          </button>
          {latest.current && (
            <>
              <button
                aria-label={doc.archived ? "Restore item" : "Archive item"}
                onClick={() => save("archive")}
              >
                <Archive size={17} />
                {doc.archived ? "Restore" : "Archive"}
              </button>
              <button className="danger" onClick={() => save("delete")}>
                <Trash2 size={17} />
                Delete
              </button>
            </>
          )}
        </div>
      </fieldset>
      <details>
        <summary>Export Markdown</summary>
        <p className="help">
          This downloads an unencrypted copy of the title and body.
        </p>
        <form
          className="fields"
          onSubmit={(e) => {
            e.preventDefault();
            download(e.currentTarget);
          }}
        >
          <label>
            Vault passphrase
            <input type="password" name="pass" autoComplete="off" required />
          </label>
          <button className="secondary">Download Markdown</button>
        </form>
      </details>
    </section>
  );
}

function Outline({ body }: { body: string }) {
  const parts = body.split(/^(?=#{1,6} )/m);
  return (
    <div className="outline-view">
      {parts.map((section, index) => {
        const header = /^#{1,6} (.+)/.exec(section);
        if (!header) return <p key={index}>{section}</p>;
        return (
          <details key={index} open>
            <summary>{header[1]}</summary>
            <p>{section.slice(header[0].length).trim()}</p>
          </details>
        );
      })}
    </div>
  );
}
