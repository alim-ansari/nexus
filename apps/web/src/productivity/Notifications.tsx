import { useEffect, useState, useRef } from "react";
import type { Navigation } from "../../../../packages/schemas/collections";
import type { Entry } from "../store";
export function quietAt(time: string, start: string, end: string) {
  return start === end
    ? false
    : start < end
      ? time >= start && time < end
      : time >= start || time < end;
}
export function useNotifications(
  owner: string,
  due: Entry[],
  prefs: Navigation["notices"],
  now: number,
) {
  const key = "notifications-" + owner;
  const [enabled, set] = useState(localStorage.getItem(key) === "yes");
  const [warning, warn] = useState("");
  const [history, remember] = useState<string[]>([]);
  const delivered = useRef(new Set<string>());
  async function change() {
    try {
      if (
        !enabled &&
        (!("Notification" in window) ||
          (await Notification.requestPermission()) !== "granted")
      ) {
        warn(
          "Notifications are unavailable or blocked. In-app reminders still work.",
        );
        return;
      }
      localStorage.setItem(key, enabled ? "no" : "yes");
      set(!enabled);
      warn("");
    } catch {
      warn(
        "This browser cannot enable alerts. Your reminders remain in the app.",
      );
    }
  }
  useEffect(() => {
    if (
      !enabled ||
      !due.length ||
      quietAt(new Date(now).toTimeString().slice(0, 5), prefs.start, prefs.end)
    )
      return;
    if (!("Notification" in window) || Notification.permission !== "granted") {
      warn("Allow notifications in browser settings to receive alerts.");
      return;
    }
    const pending = due.filter(
      (e) =>
        e.value &&
        !prefs.muted.includes(e.value.kind) &&
        !delivered.current.has(e.local.id + "-" + e.value.remindAt),
    );
    if (!pending.length) return;
    const ids = pending.map((e) => e.local.id + "-" + e.value!.remindAt);
    ids.forEach((id) => delivered.current.add(id));
    const notify = async () => {
      const reg = await navigator.serviceWorker?.getRegistration();
      const options = {
        body: prefs.previews
          ? pending
              .map((e) => e.value?.title)
              .join(" · ")
              .slice(0, 150)
          : "You have a pending reminder.",
        tag: "nexus-reminder",
        silent: prefs.silent,
      };
      if (reg) await reg.showNotification("NEXUS", options);
      else new Notification("NEXUS", options);
      remember((old) =>
        [
          ...pending.map(
            (e) => new Date(now).toLocaleString() + " · " + e.value?.title,
          ),
          ...old,
        ].slice(0, 50),
      );
      warn("");
    };
    notify().catch(() =>
      warn("Browser alert failed. Your reminder is still visible in NEXUS."),
    );
  }, [due, enabled, prefs, now]);
  return { enabled, warning, change, history };
}
