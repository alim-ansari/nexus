import { prefill } from "../life/catalog";
import { useState } from "react";
import {
  Database as Db,
  BookOpen,
  Box,
  Users,
  MapPin,
  Heart,
  Briefcase,
  List,
  Star,
  House,
} from "lucide-react";
import type { Vault } from "../../../../packages/schemas";
import type { SavedView } from "../../../../packages/schemas/collections";
import type { Entry } from "../store";
import type { Draft } from "../productivity/Editor";
import { active } from "../planning/engine";
import { Builder } from "./Builder";
import { RecordEditor } from "./RecordEditor";
import { Views } from "./Views";
import { database, record, type Data, type Database } from "./engine";
const icons = {
  Database: Db,
  Books: BookOpen,
  Box,
  People: Users,
  Map: MapPin,
  Heart,
  Work: Briefcase,
  List,
  Star,
  Home: House,
};
type Props = {
  items: Entry[];
  draft?: Draft;
  selected?: string;
  open: (e: Entry) => void;
  edit: (draft: Draft) => void;
  close: () => void;
  back: () => void;
  dirty: () => void;
  save: (value: Database | Data | null, entry?: Entry) => void;
  vault: Vault;
  busy: boolean;
};
export default function Databases(props: Props) {
  const {
    items,
    draft,
    selected,
    open,
    edit,
    close,
    back,
    dirty,
    save,
    vault,
  } = props;
  const databases = active(items, "database");
  const ids = new Set(databases.map((d) => d.local.id));
  const all = active(items, "row").filter((r) => ids.has(r.value.databaseId));
  const db = databases.find((d) => d.local.id === selected);
  const rows = all.filter((r) => r.value.databaseId === selected);
  const [current, change] = useState<{ id: string; v: SavedView }>();
  const v = current?.id === selected ? current?.v : undefined;
  const initial = draft?.initial;
  function render() {
    if (initial?.kind === "database")
      return (
        <Builder
          initial={initial}
          existing={!!draft?.entry}
          databases={databases}
          close={close}
          dirty={dirty}
          save={(value) => {
            change(undefined);
            save(value, draft?.entry);
          }}
        />
      );
    if (initial?.kind === "row") {
      const definition = databases.find(
        (d) => d.local.id === initial.databaseId,
      );
      return definition ? (
        <RecordEditor
          key={draft?.entry?.local.id ?? "new"}
          initial={initial}
          id={draft?.entry?.local.id}
          definition={definition}
          rows={all}
          databases={databases}
          close={close}
          dirty={dirty}
          open={open}
          vault={vault}
          save={(value) => save(value, draft?.entry)}
        />
      ) : (
        <div className="box">
          Database unavailable. Check Archive, sync and conflicts.{" "}
          <button onClick={close}>Close</button>
        </div>
      );
    }
    if (!db)
      return (
        <>
          <h2>Databases</h2>
          <p className="sub">Build a collection or start from a template.</p>
          <div className="db-line">
            {["", "Inventory", "Tracker"].map((t) => (
              <button
                key={t}
                className={t ? "secondary" : "primary"}
                onClick={() => edit({ initial: database(t) })}
              >
                {t ? t + " template" : "New database"}
              </button>
            ))}
          </div>
          <div className="db-grid">
            {databases.map((d) => {
              const Icon = icons[d.value.icon];
              return (
                <button
                  key={d.local.id}
                  className="db-card"
                  onClick={() => open(d)}
                >
                  <Icon />
                  <strong>{d.value.title}</strong>
                  <small>
                    {
                      all.filter(
                        (r) =>
                          r.value.databaseId === d.local.id &&
                          !r.value.template,
                      ).length
                    }{" "}
                    records
                  </small>
                </button>
              );
            })}
          </div>
        </>
      );
    const Icon = icons[db.value.icon];
    return (
      <>
        <button className="db-link" onClick={back}>
          ← All databases
        </button>
        <div className="db-line">
          <Icon />
          <h2 className="mr-auto">{db.value.title}</h2>
          <button
            className="secondary"
            onClick={() => edit({ initial: db.value, entry: db })}
          >
            Edit database
          </button>
          <button
            className="primary"
            onClick={() =>
              edit({ initial: prefill(db.value, record(db.local.id)) })
            }
          >
            New record
          </button>
        </div>
        {rows
          .filter((r) => r.value.template)
          .map((r) => (
            <div key={r.local.id} className="db-line">
              <button
                className="secondary"
                onClick={() =>
                  edit({
                    initial: prefill(db.value, record(db.local.id, r.value)),
                  })
                }
              >
                Use {r.value.title}
              </button>
              <button onClick={() => open(r)}>Edit template</button>
            </div>
          ))}
        <Views
          key={db.local.id}
          db={db.value}
          rows={rows}
          all={all}
          open={open}
          v={v ?? db.value.views[0]}
          set={(v) => change({ id: db.local.id, v })}
          save={(value) => save(value, db)}
          move={(r, cells) => save({ ...r.value, cells }, r)}
        />
      </>
    );
  }
  return (
    <fieldset className="db" disabled={props.busy}>
      {render()}
    </fieldset>
  );
}
