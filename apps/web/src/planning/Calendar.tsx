import { useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGrid from "@fullcalendar/daygrid";
import timeGrid from "@fullcalendar/timegrid";
import interaction from "@fullcalendar/interaction";
import list from "@fullcalendar/list";
import multiMonth from "@fullcalendar/multimonth";
import type { EventChangeArg, EventInput } from "@fullcalendar/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, parseISO } from "date-fns";
import { active, dateKey, instant, schedule, systemZone } from "./engine";
import { fresh, type PlanningProps } from "./Plan";
import { unlock } from "../../../../packages/crypto";
import { parseCalendar, exportCalendar } from "./ics";
const modes = {
  dayGridMonth: "Month",
  timeGridWeek: "Week",
  timeGridDay: "Day",
  multiMonthYear: "Year",
  listMonth: "Agenda",
};
const palette = ["#166558", "#435f9c", "#865698", "#a05029", "#346777"];
export default function Calendar({
  items,
  actions,
  compose,
  commit,
  importEvents,
  vault,
  date,
  select,
}: PlanningProps) {
  const ref = useRef<FullCalendar>(null);
  const [filter, setFilter] = useState("");
  const [range, setRange] = useState({
    from: 0,
    to: 0,
    title: "",
    mode: "dayGridMonth",
  });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const calendars = Array.from(
    new Set(active(items, "event").map((e) => e.value.calendar)),
  ).sort();
  const slots = schedule(items, range.from, range.to).filter(
    (s) => !filter || s.entry.value.calendar === filter,
  );
  const events: EventInput[] = slots.map(({ entry, start, end }) => {
    const v = entry.value;
    return {
      id: entry.local.id,
      title: v.title,
      allDay: v.allDay,
      start: new Date(start),
      end: new Date(end),
      editable: v.repeat === "Never",
      color: palette[calendars.indexOf(v.calendar) % palette.length],
    };
  });
  if (!filter) {
    for (const e of active(items, "task"))
      if (e.value.due && !e.value.completed)
        events.push({
          id: e.local.id,
          title: "☐ " + e.value.title,
          start: e.value.due,
          allDay: true,
          color: "#755635",
          durationEditable: false,
        });
    for (const kind of ["project", "goal"] as const)
      for (const e of active(items, kind))
        if (e.value.due)
          events.push({
            id: e.local.id,
            title: e.value.title,
            start: e.value.due,
            allDay: true,
            editable: false,
            color: "#674388",
          });
  }
  function change({ event, revert }: EventChangeArg) {
    const e = items.find((e) => e.local.id === event.id),
      v = e?.value;
    const start = event.start,
      end = event.end;
    revert();
    if (!e || !start || actions.busy) return;
    if (v?.kind === "task") {
      commit({ ...v, due: dateKey(start) }, e);
      return;
    }
    if (v?.kind !== "event" || v.repeat !== "Never") return;
    const a = event.allDay ? instant(dateKey(start) + "T00:00", "UTC") : +start;
    const b = event.allDay
      ? instant(dateKey(end ?? addDays(start, 1)) + "T00:00", "UTC")
      : end
        ? +end
        : a + 3600000;
    commit(
      {
        ...v,
        start: a,
        end: b,
        allDay: event.allDay,
        zone: event.allDay ? "UTC" : v.allDay ? systemZone() : v.zone,
        remindAt: v.remindAt ? v.remindAt + a - v.start : null,
      },
      e,
    );
  }
  async function load(file: File) {
    setError("");
    setPending(true);
    try {
      if (file.size > 2000000) throw Error("Use a calendar file under 2 MB.");
      const records = parseCalendar(await file.text());
      if (
        confirm(
          "Add " +
            records.length +
            " events as new copies? Reimporting creates duplicates.",
        )
      )
        await importEvents(records);
    } catch (e) {
      setError(
        e instanceof Error && e.message.length < 140
          ? e.message
          : "Could not import. Check event dates, sizes and time zones.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="calendar">
      <div className="calbar">
        <button
          aria-label="Previous period"
          onClick={() => ref.current?.getApi().prev()}
        >
          <ChevronLeft />
        </button>
        <strong>{range.title}</strong>
        <button
          aria-label="Next period"
          onClick={() => ref.current?.getApi().next()}
        >
          <ChevronRight />
        </button>
        <button onClick={() => ref.current?.getApi().today()}>Today</button>
        <select
          aria-label="Calendar view"
          value={range.mode}
          onChange={(e) => ref.current?.getApi().changeView(e.target.value)}
        >
          {Object.entries(modes).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Calendar filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">All calendars</option>
          {calendars.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <FullCalendar
        ref={ref}
        plugins={[dayGrid, timeGrid, interaction, list, multiMonth]}
        initialView="dayGridMonth"
        initialDate={date}
        headerToolbar={false}
        height="auto"
        firstDay={1}
        editable
        selectable
        selectMirror
        dayMaxEvents={3}
        nowIndicator
        events={events}
        eventChange={change}
        datesSet={(arg) => {
          setRange({
            from: +arg.start,
            to: +arg.end,
            title: arg.view.title,
            mode: arg.view.type,
          });
          select(dateKey(arg.view.calendar.getDate()));
        }}
        select={(arg) => {
          const allDay = arg.allDay,
            stamp = (d: Date) =>
              allDay ? instant(dateKey(d) + "T00:00", "UTC") : +d;
          select(dateKey(arg.start));
          compose({
            ...fresh("event"),
            allDay,
            zone: allDay ? "UTC" : systemZone(),
            start: stamp(arg.start),
            end: stamp(arg.end),
            calendar: filter || "Personal",
          });
        }}
        eventClick={({ event }) => {
          const row = items.find((e) => e.local.id === event.id);
          if (row) actions.open(row);
        }}
      />
      <p className="help mt-3">
        Shown in {systemZone()}. Select a range to add an event. Drag one-time
        events to reschedule. Tasks appear on their due date.
      </p>
      <details className="box mt-5">
        <summary>Import or export calendar</summary>
        <label className="mt-4">
          Import individual events (.ics)
          <input
            className="block w-full my-2"
            type="file"
            accept=".ics"
            disabled={pending || actions.busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) load(file);
            }}
          />
        </label>
        <p className="my-4">
          Export writes unencrypted event titles, descriptions and dates for the
          displayed range. Repeating events become individual occurrences. Tasks
          and project deadlines are excluded.
        </p>
        <form
          className="fields"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              pass = String(new FormData(form).get("pass"));
            form.reset();
            setError("");
            setPending(true);
            try {
              await unlock(vault, pass);
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob([exportCalendar(slots)], { type: "text/calendar" }),
              );
              a.download = "nexus-" + dateKey(parseISO(date)) + ".ics";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 30000);
            } catch {
              setError("Check your vault passphrase and try again.");
            } finally {
              setPending(false);
            }
          }}
        >
          <label>
            Vault passphrase
            <input type="password" required autoComplete="off" name="pass" />
          </label>
          <button className="secondary" disabled={!slots.length || pending}>
            Export {slots.length} events
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
      </details>
    </div>
  );
}
