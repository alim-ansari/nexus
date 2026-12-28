import { validateLog, read, metric, sleepMinutes } from "../life/catalog";
import { localTime } from "../productivity/engine";
import { lazy, Suspense, useState } from "react";
import { Attachment } from "../Attachment";
import type { Vault } from "../../../../packages/schemas";
import {
  isLink,
  validateCells,
  derived,
  numeric,
  type Cell,
  type Field,
} from "../../../../packages/schemas/collections";
import {
  display,
  shown,
  type Data,
  type Definition,
  type RecordEntry,
} from "./engine";
import "../mind/styles.css";
const Rich = lazy(() => import("../mind/Rich"));
const types: Record<string, string> = {
  Date: "date",
  Time: "time",
  "Date and time": "datetime-local",
  Email: "email",
  URL: "url",
  Phone: "tel",
};
export function RecordEditor({
  initial,
  id,
  definition,
  rows,
  databases,
  save,
  close,
  dirty,
  open,
  vault,
}: {
  initial: Data;
  id?: string;
  definition: Definition;
  rows: RecordEntry[];
  databases: Definition[];
  save: (data: Data | null) => void;
  close: () => void;
  dirty: () => void;
  open: (e: RecordEntry) => void;
  vault: Vault;
}) {
  const [pending, setPending] = useState(0);
  const [start] = useState(definition);
  const [row, setRow] = useState(initial);
  const [error, report] = useState("");
  const fields = start.value.fields.filter((f) => !f.retired);
  const get = display(fields, rows);
  const incoming = rows.filter((r) =>
    Object.values(r.value.cells).some((v) => isLink(v) && v.ref === id),
  );
  function input(f: Field) {
    const v = row.cells[f.id],
      text = typeof v === "string" ? v : "",
      name = f.name + (f.required ? " *" : "");
    function set(value?: Cell) {
      dirty();
      setRow((old) => {
        const cells = { ...old.cells };
        if (value === undefined || value === "") delete cells[f.id];
        else cells[f.id] = value;
        return { ...old, cells };
      });
    }
    if (derived.includes(f.type))
      return (
        <p>
          {name} · {shown(get(row, f), f)}
        </p>
      );
    switch (f.type) {
      case "Attachment":
        return (
          <Attachment
            loading={(n) => setPending((old) => old + n)}
            value={v}
            name={name}
            set={set}
            vault={vault}
          />
        );
      case "Rich text":
        return (
          <>
            <h3>{name}</h3>
            <Suspense fallback="Loading editor…">
              <Rich body={text} update={set} />
            </Suspense>
          </>
        );
      case "Long text":
        return (
          <label>
            {name}
            <textarea
              dir={f.metric === "Arabic" ? "rtl" : "auto"}
              rows={2}
              maxLength={40000}
              value={text}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        );
      case "Boolean":
        return (
          <label>
            <input
              type="checkbox"
              checked={v === true}
              onChange={(e) => set(e.target.checked)}
            />{" "}
            {name}
          </label>
        );
      case "Relationship": {
        const options = rows.filter(
          (e) =>
            e.local.id !== id &&
            !e.value.template &&
            (!f.target || f.target === e.value.databaseId),
        );
        const linked = isLink(v)
          ? options.find((e) => e.local.id === v.ref)
          : undefined;
        return (
          <>
            <label>
              {name}
              <select
                value={isLink(v) ? v.ref : ""}
                onChange={(e) =>
                  set(e.target.value ? { ref: e.target.value } : undefined)
                }
              >
                <option value="">No link</option>
                {isLink(v) && !linked && (
                  <option value={v.ref}>Unavailable record</option>
                )}
                {options.map((e) => (
                  <option key={e.local.id} value={e.local.id}>
                    {
                      databases.find((d) => d.local.id === e.value.databaseId)
                        ?.value.title
                    }{" "}
                    · {e.value.title}
                  </option>
                ))}
              </select>
            </label>
            {linked && (
              <button type="button" onClick={() => open(linked)}>
                Open {linked.value.title}
              </button>
            )}
          </>
        );
      }
      case "Multiple select":
        return (
          <fieldset>
            <legend>{name}</legend>
            {f.options.map((option) => {
              const a = Array.isArray(v) ? v : [];
              return (
                <label key={option}>
                  <input
                    type="checkbox"
                    checked={a.includes(option)}
                    onChange={(e) =>
                      set(
                        e.target.checked
                          ? [...a, option]
                          : a.filter((x) => x !== option),
                      )
                    }
                  />{" "}
                  {option}
                </label>
              );
            })}
          </fieldset>
        );
      case "Status":
      case "Single select":
        return (
          <label>
            {name}
            <select value={text} onChange={(e) => set(e.target.value)}>
              <option value="">Choose…</option>
              {text && !f.options.includes(text) && (
                <option disabled>{text}</option>
              )}
              {f.options.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        );
      default: {
        const unit = (
          {
            Currency: f.currency,
            Duration: "minutes",
            Rating: "0–5",
            Progress: "0–100%",
          } as Record<string, string>
        )[f.type];
        return (
          <div className="db-line">
            <label>
              {name}
              {unit ? " · " + unit : ""}
              <input
                dir={f.metric === "Arabic" ? "rtl" : "auto"}
                type={types[f.type] ?? "text"}
                inputMode={numeric.includes(f.type) ? "decimal" : undefined}
                maxLength={500}
                value={text}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            {f.type === "Counter" &&
              [-1, 1].map((n) => (
                <button
                  key={n}
                  type="button"
                  className="secondary"
                  onClick={() => set(String(Number(text) + n))}
                >
                  {n === 1 ? "+1" : "−1"}
                </button>
              ))}
          </div>
        );
      }
    }
  }
  return (
    <form
      className="box"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          if (pending) throw Error("Wait for attachments to load.");
          if (start.local.operation !== definition.local.operation)
            throw Error(
              "The database changed. Reopen this record to review its fields.",
            );
          const cells = { ...row.cells };
          for (const f of fields)
            if (f.type === "Boolean") cells[f.id] ??= false;
          validateCells(fields, cells);
          validateLog(start.value, { ...row, cells });
          save({ ...row, cells });
        } catch (err) {
          report((err as Error).message);
        }
      }}
    >
      <p>{definition.value.title}</p>
      {start.value.preset === "body/Sleep" &&
        sleepMinutes(start.value, row) > 0 && (
          <p>{sleepMinutes(start.value, row)} minutes</p>
        )}

      <h2>{id ? "Edit record" : "New record"}</h2>
      <label>
        Record title
        <input
          required
          maxLength={160}
          dir="auto"
          value={row.title}
          onChange={(e) => setRow({ ...row, title: e.target.value })}
        />
      </label>
      <div className="record-fields">
        {fields.map((f) => (
          <div className="db-field" key={f.id}>
            {input(f)}
          </div>
        ))}
      </div>
      {start.value.preset && (
        <label>
          Reminder
          <input
            type="datetime-local"
            value={row.remindAt ? localTime(row.remindAt) : ""}
            onChange={(e) =>
              setRow({
                ...row,
                remindAt: e.target.value
                  ? new Date(e.target.value).getTime()
                  : null,
              })
            }
          />
        </label>
      )}
      {start.value.preset === "body/Meals" && (
        <button
          type="button"
          onClick={() => {
            const rel = read(start.value, row, "Food or recipe");
            const source = rows.find(
              (x) => isLink(rel) && x.local.id === rel.ref,
            );
            const db = databases.find(
              (x) => x.local.id === source?.value.databaseId,
            );
            if (
              !db ||
              !source ||
              !["body/Foods", "body/Recipes"].includes(db.value.preset ?? "")
            ) {
              report("Link a food or recipe first.");
              return;
            }
            const cells = { ...row.cells };
            for (const k of [
              "Calories",
              "Protein g",
              "Carbs g",
              "Fat g",
              "Fibre g",
              "Micronutrients",
            ]) {
              const dest = metric(start.value, k),
                value = read(db.value, source.value, k);
              if (dest && typeof value === "string")
                cells[dest.id] =
                  k === "Micronutrients"
                    ? value
                    : String(
                        Number(
                          (
                            Number(value) *
                            Number(read(start.value, row, "Servings") ?? 1)
                          ).toFixed(4),
                        ),
                      );
            }
            dirty();
            report("");
            setRow({ ...row, cells });
          }}
        >
          Copy nutrients per serving
        </button>
      )}
      <label>
        <input
          type="checkbox"
          checked={row.template}
          onChange={(e) => setRow({ ...row, template: e.target.checked })}
        />{" "}
        Save as record template
      </label>
      {incoming.length > 0 && (
        <div className="db-line">
          Linked from{" "}
          {incoming.map((e) => (
            <button type="button" key={e.local.id} onClick={() => open(e)}>
              {e.value.title}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="db-line">
        <button disabled={pending > 0} className="primary">
          Save record
        </button>
        <button type="button" onClick={close}>
          Cancel
        </button>
        {id && (
          <>
            <button
              type="button"
              onClick={() => save({ ...initial, archived: !initial.archived })}
            >
              {initial.archived ? "Restore record" : "Archive record"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm("Delete this record and its attachments?"))
                  save(null);
              }}
            >
              Delete record
            </button>
          </>
        )}
      </div>
    </form>
  );
}
