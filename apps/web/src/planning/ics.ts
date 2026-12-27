import ICAL from "ical.js";
import { create } from "../productivity/engine";
import { item, type RecordOf } from "../../../../packages/schemas";
import { instant, dateKey, systemZone, type Slot } from "./engine";
export function parseCalendar(source: string) {
  const cal = new ICAL.Component(ICAL.parse(source));
  if (cal.name !== "vcalendar") throw Error("Choose an iCalendar file.");
  const events = cal.getAllSubcomponents("vevent");
  if (!events.length || events.length > 500)
    throw Error("Import between 1 and 500 events at a time.");
  return events.map((component) => {
    const event = new ICAL.Event(component);
    if (event.isRecurring() || component.hasProperty("recurrence-id"))
      throw Error(
        "Import individual events only. Expand repeating series first.",
      );
    const from = event.startDate,
      to = event.endDate;
    const allDay = from.isDate;
    const zone =
      allDay || from.toString().endsWith("Z")
        ? "UTC"
        : String(
            component.getFirstProperty("dtstart")?.getParameter("tzid") ||
              systemZone(),
          );
    function convert(t: typeof from, type: string) {
      const raw = t.toString();
      if (t.isDate) return instant(raw + "T00:00", "UTC");
      if (raw.endsWith("Z")) return +t.toJSDate();
      const tz = String(
        component.getFirstProperty(type)?.getParameter("tzid") || zone,
      );
      return instant(raw.slice(0, 16), tz) + t.second * 1000;
    }
    const v = item.parse({
      ...create("event", event.summary || "Untitled event"),
      body: event.description || "",
      calendar: "Imported",
      zone,
      allDay,
      start: convert(from, "dtstart"),
      end: convert(to, "dtend"),
    });
    return v as RecordOf<"event">;
  });
}
export function exportCalendar(slots: Slot[]) {
  const cal = new ICAL.Component("vcalendar");
  cal.updatePropertyWithValue("version", "2.0");
  cal.updatePropertyWithValue("prodid", "-//NEXUS//Personal Calendar//EN");
  for (const { entry, start, end } of slots) {
    const event = new ICAL.Event();
    event.uid = entry.local.id + "-" + start + "@nexus.local";
    event.component.updatePropertyWithValue(
      "dtstamp",
      ICAL.Time.fromJSDate(new Date(), true),
    );
    const time = (ms: number) =>
      entry.value.allDay
        ? ICAL.Time.fromDateString(dateKey(ms))
        : ICAL.Time.fromJSDate(new Date(ms), true);
    event.startDate = time(start);
    event.endDate = time(end);
    event.summary = entry.value.title;
    event.description = entry.value.body;
    cal.addSubcomponent(event.component);
  }
  return cal.toString() + "\r\n";
}
