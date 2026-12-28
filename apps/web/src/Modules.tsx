import { PanelsTopLeft } from "lucide-react";
import { useState } from "react";
import {
  sections,
  defaultNotices,
  navigation,
  type Navigation,
} from "../../../packages/schemas/collections";
import { names } from "./productivity/engine";
export const defaults: Navigation = {
  currency: "INR",
  notices: defaultNotices,
  searches: [],
  recent: [],
  order: [...sections],
  names: {},
  hidden: [],
  landing: "home",
  mobile: ["home", "inbox", "task", "note"],
};
export const titles = { ...names, journal: "Mind", planner: "Plan" };
export function Modules({
  initial,
  save,
}: {
  initial: Navigation;
  save: (n: Navigation) => void;
}) {
  const [n, set] = useState(initial);
  const [error, report] = useState("");
  function move(i: number, d: number) {
    const order = [...n.order];
    order.splice(i + d, 0, ...order.splice(i, 1));
    set({ ...n, order });
  }
  const options = n.order
    .filter((k) => !n.hidden.includes(k))
    .map((k) => (
      <option key={k} value={k}>
        {n.names[k] || titles[k]}
      </option>
    ));
  return (
    <details className="box db">
      <summary>
        <PanelsTopLeft size={18} />
        Navigation and modules
      </summary>
      <p>
        These settings apply on this device. Hiding a shortcut preserves its
        data. Pin custom sections from Edit database.
      </p>
      {n.order.map((k, i) => (
        <div className="db-line" key={k}>
          <label>
            {titles[k]}
            <input
              aria-label={"Rename " + titles[k]}
              maxLength={24}
              value={n.names[k] ?? titles[k]}
              onChange={(e) =>
                set({ ...n, names: { ...n.names, [k]: e.target.value } })
              }
            />
          </label>
          <button
            aria-label={"Move " + titles[k] + " up"}
            disabled={!i}
            onClick={() => move(i, -1)}
          >
            ↑
          </button>
          <button
            aria-label={"Move " + titles[k] + " down"}
            disabled={i === n.order.length - 1}
            onClick={() => move(i, 1)}
          >
            ↓
          </button>
          {k !== "settings" && (
            <label>
              <input
                type="checkbox"
                checked={n.hidden.includes(k)}
                onChange={(e) => {
                  const hidden = e.target.checked
                    ? [...n.hidden, k]
                    : n.hidden.filter((x) => x !== k);
                  const visible = n.order.filter((x) => !hidden.includes(x));
                  set({
                    ...n,
                    hidden,
                    landing: hidden.includes(n.landing)
                      ? visible[0]
                      : n.landing,
                    mobile: [
                      ...new Set([
                        ...n.mobile.filter(
                          (x) => x === "more" || visible.includes(x),
                        ),
                        "more" as const,
                        ...visible,
                      ]),
                    ].slice(0, 4),
                  });
                }}
              />{" "}
              Hide {titles[k]}
            </label>
          )}
        </div>
      ))}
      <label>
        Landing page
        <select
          value={n.landing}
          onChange={(e) =>
            set({ ...n, landing: e.target.value as Navigation["landing"] })
          }
        >
          {options}
        </select>
      </label>
      <div className="db-line">
        {[0, 1, 2, 3].map((i) => (
          <label key={i}>
            Mobile {i + 1}
            <select
              value={n.mobile[i] ?? ""}
              onChange={(e) => {
                const mobile = [...n.mobile],
                  next = e.target.value as Navigation["mobile"][number],
                  old = mobile.indexOf(next);
                if (old >= 0) mobile[old] = mobile[i];
                mobile[i] = next;
                set({ ...n, mobile });
              }}
            >
              <option value="more">More</option>
              {options}
            </select>
          </label>
        ))}
      </div>
      <details>
        <summary>Reminder privacy and quiet hours</summary>
        <p>
          Equal start and end times disable quiet hours. Due items always remain
          in the app.
        </p>
        <div className="db-line">
          {(["start", "end"] as const).map((k) => (
            <label key={k}>
              Quiet hours {k}
              <input
                type="time"
                value={n.notices[k]}
                onChange={(e) =>
                  set({ ...n, notices: { ...n.notices, [k]: e.target.value } })
                }
              />
            </label>
          ))}
        </div>
        {(["previews", "silent"] as const).map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={n.notices[k]}
              onChange={(e) =>
                set({ ...n, notices: { ...n.notices, [k]: e.target.checked } })
              }
            />{" "}
            {k === "silent"
              ? "Silence notification sounds"
              : "Show reminder titles on the lock screen"}
          </label>
        ))}
        <div className="db-line">
          {[
            "task",
            "note",
            "event",
            "row",
            "inbox",
            "journal",
            "project",
            "goal",
            "habit",
            "routine",
            "article",
            "course",
            "book",
            "idea",
            "principle",
            "flashcard",
          ].map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={n.notices.muted.includes(k)}
                onChange={(e) =>
                  set({
                    ...n,
                    notices: {
                      ...n.notices,
                      muted: e.target.checked
                        ? [...n.notices.muted, k]
                        : n.notices.muted.filter((x) => x !== k),
                    },
                  })
                }
              />{" "}
              Mute {k}
            </label>
          ))}
        </div>
      </details>
      {error && <p role="alert">{error}</p>}
      <div className="db-line">
        <button
          className="primary"
          onClick={() => {
            const r = navigation.safeParse(n);
            if (!r.success)
              return report(
                "Name each section and keep three sections visible for mobile.",
              );
            report("");
            save(r.data);
          }}
        >
          Save navigation
        </button>
        <button
          onClick={() =>
            set({
              ...defaults,
              currency: n.currency,
              notices: n.notices,
              searches: n.searches,
              recent: n.recent,
            })
          }
        >
          Reset layout
        </button>
      </div>
    </details>
  );
}
