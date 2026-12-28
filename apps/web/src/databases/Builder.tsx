import { useState } from "react";
import {
  choices,
  derived,
  fieldTypes,
  iconNames,
  type Field,
} from "../../../../packages/schemas/collections";
import { checked, field, type Database, type Definition } from "./engine";
export function Builder({
  initial,
  existing,
  databases,
  save,
  close,
  dirty,
}: {
  initial: Database;
  existing: boolean;
  databases: Definition[];
  save: (db: Database) => void;
  close: () => void;
  dirty: () => void;
}) {
  const [db, set] = useState(initial);
  const [error, report] = useState("");
  const change = (patch: Partial<Database>) => {
    dirty();
    set({ ...db, ...patch });
  };
  function update(f: Field, patch: Partial<Field>) {
    const fields = db.fields.map((x) =>
      x.id === f.id
        ? { ...x, ...patch }
        : patch.name !== undefined && x.type === "Formula"
          ? {
              ...x,
              expression: x.expression
                .split("[" + f.name + "]")
                .join("[" + patch.name + "]"),
            }
          : x,
    );
    change({ fields });
  }
  function move(i: number, by: number) {
    const fields = [...db.fields];
    fields.splice(i + by, 0, ...fields.splice(i, 1));
    change({ fields });
  }
  return (
    <form
      className="box"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          save(checked(db));
        } catch (err) {
          report((err as Error).message);
        }
      }}
    >
      <h2>{existing ? "Edit database" : "New database"}</h2>
      <div className="db-line">
        <label>
          Database name
          <input
            required
            maxLength={160}
            value={db.title}
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        <label>
          Icon
          <select
            value={db.icon}
            onChange={(e) =>
              change({ icon: e.target.value as Database["icon"] })
            }
          >
            {iconNames.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={db.pinned}
            onChange={(e) => change({ pinned: e.target.checked })}
          />{" "}
          Pin to sidebar
        </label>
      </div>
      <h3>Fields ({db.fields.length})</h3>
      <p className="help">
        Every record has a title. Retiring a field keeps its values. Saved field
        types are fixed.
      </p>
      {db.fields.map((f, i) => {
        const fixed = existing && initial.fields.some((x) => x.id === f.id);
        return (
          <details
            key={f.id}
            className="db-field options"
            open={!initial.fields.some((x) => x.id === f.id)}
          >
            <summary>
              <strong>{f.name || "Untitled field"}</strong>{" "}
              <small>
                {f.type}
                {f.retired ? " · Retired" : f.required ? " · Required" : ""}
              </small>
            </summary>
            <div className="db-line">
              <label>
                Field name
                <input
                  required
                  maxLength={60}
                  value={f.name}
                  onChange={(e) => update(f, { name: e.target.value })}
                />
              </label>
              <label>
                Field type
                <select
                  disabled={fixed}
                  value={f.type}
                  onChange={(e) =>
                    update(f, {
                      ...field(f.name, e.target.value as Field["type"]),
                      id: f.id,
                    })
                  }
                >
                  {fieldTypes.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              {!derived.includes(f.type) && (
                <label>
                  <input
                    type="checkbox"
                    checked={f.required}
                    onChange={(e) => update(f, { required: e.target.checked })}
                  />{" "}
                  Required
                </label>
              )}
              <button
                type="button"
                aria-label={"Move " + f.name + " up"}
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={"Move " + f.name + " down"}
                disabled={i === db.fields.length - 1}
                onClick={() => move(i, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() =>
                  fixed
                    ? update(f, { retired: !f.retired })
                    : change({ fields: db.fields.filter((x) => x !== f) })
                }
              >
                {fixed
                  ? f.retired
                    ? "Restore field"
                    : "Retire field"
                  : "Remove"}
              </button>
            </div>
            {choices.includes(f.type) && (
              <label>
                Options, separated by commas
                <input
                  key={f.type}
                  defaultValue={f.options.join(", ")}
                  onChange={(e) =>
                    update(f, {
                      options: e.target.value
                        .split(",")
                        .map((x) => x.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </label>
            )}
            {f.type === "Formula" && (
              <label>
                Formula · use [Field name] and + − * / ( )
                <input
                  maxLength={240}
                  placeholder="[Quantity] * [Price]"
                  value={f.expression}
                  onChange={(e) => update(f, { expression: e.target.value })}
                />
              </label>
            )}
            {f.type === "Relationship" && (
              <label>
                Related database
                <select
                  value={f.target ?? ""}
                  onChange={(e) =>
                    update(f, { target: e.target.value || null })
                  }
                >
                  <option value="">Any database</option>
                  {databases.map((d) => (
                    <option key={d.local.id} value={d.local.id}>
                      {d.value.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {f.type === "Currency" && (
              <label>
                Currency
                <select
                  value={f.currency}
                  onChange={(e) =>
                    update(f, { currency: e.target.value as Field["currency"] })
                  }
                >
                  {["INR", "USD", "EUR", "GBP"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
          </details>
        );
      })}
      <button
        type="button"
        className="secondary"
        disabled={db.fields.length >= 48}
        onClick={() => change({ fields: [...db.fields, field()] })}
      >
        Add field
      </button>
      {error && <p role="alert">{error}</p>}
      <div className="db-line">
        <button className="primary">Save database</button>
        <button type="button" onClick={close}>
          Cancel
        </button>
        {existing && (
          <button
            type="button"
            onClick={() => {
              if (
                confirm(
                  "Discard form changes and " +
                    (initial.archived ? "restore" : "archive") +
                    " this database with its records intact?",
                )
              )
                save({ ...initial, archived: !initial.archived });
            }}
          >
            {initial.archived ? "Restore database" : "Archive database"}
          </button>
        )}
      </div>
    </form>
  );
}
