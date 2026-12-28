import { useEffect, useState, useRef } from "react";
import { Mic, Square, Download, Volume2 } from "lucide-react";
import { support, listen, install, type Support, type Session } from "./speech";

export function Voice({
  append,
  onText,
  onListening,
  listening,
}: {
  onText: (s: string) => void;
  onListening: (v: boolean) => void;
  append: boolean;
  listening: boolean;
}) {
  const [mode, setMode] = useState<Support | null>();
  const [message, report] = useState("");
  const [installing, wait] = useState(false);
  const current = useRef<Session | null>(null);
  function cancel() {
    const session = current.current;
    current.current = null;
    onListening(false);
    session?.cancel();
  }
  useEffect(() => {
    let active = true;
    function check() {
      if (document.hidden) {
        const session = current.current;
        current.current = null;
        onListening(false);
        session?.cancel();
      } else
        void support()
          .catch(() => null)
          .then((value) => {
            if (active) setMode(value);
          });
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", check);
      const session = current.current;
      current.current = null;
      session?.cancel();
    };
  }, [onListening]);
  async function enable(lang: string) {
    report("");
    wait(true);
    try {
      if (!(await install(lang))) throw Error();
      setMode(await support());
    } catch {
      report(
        "Speech setup failed. Check your browser’s language settings or type a command.",
      );
    } finally {
      wait(false);
    }
  }
  async function talk(lang: string) {
    report("");
    window.speechSynthesis?.cancel();
    let session: Session | undefined;
    try {
      session = listen(lang);
      current.current = session;
      onListening(true);
      const text = (await session.result).trim().replace(/[\r\n]+/g, " ");
      if (current.current !== session) return;
      if (text) onText(text);
      else report("No speech detected. Please try again.");
    } catch (err) {
      if (!session || current.current === session)
        report(
          err instanceof Error && err.message
            ? err.message
            : "Check microphone access or type a command.",
        );
    } finally {
      if (current.current === session) {
        current.current = null;
        onListening(false);
      }
    }
  }
  return (
    <div className="dictate">
      {listening ? (
        <>
          <span role="status">
            <Mic size={18} /> Listening…
          </span>
          <button
            className="secondary"
            onClick={() => current.current?.finish()}
          >
            <Square size={14} /> Finish
          </button>
          <button onClick={cancel}>Cancel</button>
        </>
      ) : mode?.state === "ready" ? (
        <button className="secondary" onClick={() => talk(mode.lang)}>
          <Mic size={17} />{" "}
          {append ? "Dictate another line" : "Start dictation"}
        </button>
      ) : mode?.state === "download" ? (
        <>
          <button
            className="secondary"
            disabled={installing}
            onClick={() => enable(mode.lang)}
          >
            <Download size={16} />
            {installing ? "Setting up…" : "Enable dictation"}
          </button>
          <small>Downloads offline speech ({mode.lang}).</small>
        </>
      ) : mode?.state === "downloading" ? (
        <button
          className="secondary"
          onClick={() =>
            support()
              .then(setMode)
              .catch(() => setMode(null))
          }
        >
          Check speech download
        </button>
      ) : mode === null ? (
        <small>
          On-device speech is unavailable here. Type or use offline keyboard
          dictation.
        </small>
      ) : null}
      {message && <small role="status">{message}</small>}
    </div>
  );
}

export function Playback({ response }: { response: string }) {
  const [rate, speed] = useState(1);
  const [voice, choose] = useState("");
  const [voices, list] = useState<SpeechSynthesisVoice[]>([]);
  const [message, report] = useState("");
  const synth = window.speechSynthesis;
  useEffect(() => {
    function update() {
      list(synth?.getVoices().filter((v) => v.localService) ?? []);
    }
    update();
    synth?.addEventListener("voiceschanged", update);
    return () => {
      synth?.cancel();
      synth?.removeEventListener("voiceschanged", update);
    };
  }, [synth]);
  const selected =
    voices.find((v) => v.voiceURI === voice) ??
    voices.find((v) => v.lang === navigator.language) ??
    voices.find((v) => v.lang.startsWith("en")) ??
    voices[0];
  if (!selected) return null;
  function speak() {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(response);
    u.voice = selected;
    u.lang = selected.lang;
    u.rate = rate;
    u.onerror = () => report("Speech stopped or unavailable.");
    report("");
    synth.speak(u);
  }
  return (
    <details>
      <summary>Read aloud</summary>
      <div className="db-line">
        <label>
          Local voice
          <select
            value={selected.voiceURI}
            onChange={(e) => choose(e.target.value)}
          >
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Rate {rate}
          <input
            type="range"
            min=".5"
            max="2"
            step=".1"
            value={rate}
            onChange={(e) => speed(Number(e.target.value))}
          />
        </label>
        <button className="secondary" onClick={speak}>
          <Volume2 size={16} /> Speak response
        </button>
        <button onClick={() => synth.cancel()}>Stop speaking</button>
      </div>
      {message && <small role="status">{message}</small>}
    </details>
  );
}
