import { useEffect, useState, useRef } from "react";
import {
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  Moon,
  Sun,
  Monitor,
} from "lucide-react";
export function Brand() {
  return (
    <div className="brand flex items-center gap-3">
      <svg
        width="42"
        height="42"
        viewBox="0 0 48 48"
        fill="currentColor"
        aria-hidden
      >
        <path d="M8 38V10h7l18 20V10h7v28h-7L15 18v20ZM20 10h8v9ZM20 29l8 9h-8Z" />
      </svg>
      NEXUS
    </div>
  );
}
export function Theme() {
  const [theme, set] = useState(localStorage.theme ?? "system");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  const Icon = theme === "system" ? Monitor : theme === "light" ? Sun : Moon;
  const next =
    theme === "system" ? "dark" : theme === "dark" ? "light" : "system";
  return (
    <button
      type="button"
      className="icon theme"
      title={"Theme: " + theme + ". Switch to " + next}
      aria-label={"Switch to " + next + " theme"}
      onClick={() => set(next)}
    >
      <Icon size={19} />
    </button>
  );
}
export function Field({
  label,
  name,
  placeholder,
  autoComplete,
}: {
  label: string;
  name: string;
  placeholder: string;
  autoComplete: string;
}) {
  const [visible, set] = useState(false);
  const email = name === "email",
    Icon = email ? Mail : name === "pass" ? KeyRound : LockKeyhole;
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <div className="input flex items-center gap-3">
        <Icon size={18} />
        <input
          id={name}
          name={name}
          placeholder={placeholder}
          autoComplete={autoComplete}
          type={email ? "email" : visible ? "text" : "password"}
          required
          minLength={email ? 3 : 12}
          maxLength={email ? 254 : 128}
        />
        {!email && (
          <button
            className="icon"
            type="button"
            aria-label={(visible ? "Hide " : "Show ") + label}
            onClick={() => set(!visible)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
    </div>
  );
}

// Keep the active filter visible on narrow screens without moving the page.
export function Filters({
  value,
  children,
}: {
  value: string;
  children: React.ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = track.current;
    const selected = bar?.querySelector<HTMLButtonElement>(
      '[aria-pressed="true"]',
    );
    if (!bar || !selected) return;
    const reveal = () => {
      const start = selected.offsetLeft,
        end = start + selected.offsetWidth;
      if (start < bar.scrollLeft || end > bar.scrollLeft + bar.clientWidth)
        bar.scrollLeft = start - (bar.clientWidth - selected.offsetWidth) / 2;
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(bar);
    observer.observe(selected);
    return () => observer.disconnect();
  }, [value]);
  return (
    <div className="filters tabs" ref={track}>
      {children}
    </div>
  );
}
