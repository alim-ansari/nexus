import { useEffect, useState, useRef } from "react";
type Recognizer = {
  processLocally: boolean;
  lang: string;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onend: () => void;
  onerror: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type Speech = {
  new (): Recognizer;
  available?: (args: {
    langs: string[];
    processLocally: true;
  }) => Promise<string>;
};
const browser = window as Window & {
  SpeechRecognition?: Speech;
  webkitSpeechRecognition?: Speech;
};
const Recognition =
  browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
export function Voice({
  append,
  response,
}: {
  append: (text: string) => void;
  response: string;
}) {
  const [lang, language] = useState("en-IN");
  const [rate, speed] = useState(1);
  const [voice, choose] = useState("");
  const [voices, list] = useState<SpeechSynthesisVoice[]>([]);
  const [message, report] = useState("");
  const [listening, record] = useState(false);
  const current = useRef<Recognizer | null>(null);
  const synth = window.speechSynthesis;
  useEffect(() => {
    function update() {
      list(synth?.getVoices().filter((v) => v.localService) ?? []);
    }
    update();
    synth?.addEventListener("voiceschanged", update);
    return () => {
      const old = current.current;
      current.current = null;
      old?.abort();
      synth?.cancel();
      synth?.removeEventListener("voiceschanged", update);
    };
  }, [synth]);
  async function talk() {
    report("");
    try {
      if (!Recognition?.available) throw Error();
      const r = new Recognition();
      if (!("processLocally" in r)) throw Error();
      r.processLocally = true;
      r.lang = lang;
      current.current = r;
      if (
        (await Recognition.available({
          langs: [lang],
          processLocally: true,
        })) !== "available"
      )
        throw Error();
      if (current.current !== r) return;
      r.onresult = (e) => {
        if (current.current === r) append(e.results[0][0].transcript);
      };
      r.onend = () => {
        if (current.current === r) {
          record(false);
          current.current = null;
        }
      };
      r.onerror = () => {
        if (current.current === r)
          report(
            "Could not transcribe. Check microphone permission and local speech support.",
          );
      };
      r.start();
      record(true);
    } catch {
      current.current = null;
      record(false);
      report(
        "Offline recognition unavailable. Install a local speech pack in your browser or use text.",
      );
    }
  }
  function speak() {
    const selected =
      voices.find((v) => v.voiceURI === voice) ??
      voices.find((v) => v.lang === lang);
    if (!selected?.localService) {
      report("Choose an installed local voice.");
      return;
    }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(response);
    u.voice = selected;
    u.lang = selected.lang;
    u.rate = rate;
    u.onerror = () => report("Speech stopped or unavailable.");
    synth.speak(u);
  }
  return (
    <details>
      <summary>Voice and dictation</summary>
      <div className="db-line">
        <label>
          Language
          <input
            list="speech-languages"
            value={lang}
            onChange={(e) => language(e.target.value)}
          />
        </label>
        <datalist id="speech-languages">
          {["en-IN", "hi-IN", "ur-PK", "en-US", "ur-IN"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </datalist>
        {listening ? (
          <>
            <strong role="status">Recording</strong>
            <button onClick={() => current.current?.stop()}>
              Finish dictation
            </button>
            <button
              onClick={() => {
                const r = current.current;
                current.current = null;
                r?.abort();
                record(false);
              }}
            >
              Cancel recording
            </button>
          </>
        ) : (
          <button className="secondary" onClick={talk}>
            Start dictation
          </button>
        )}
      </div>
      <div className="db-line">
        <label>
          Local voice
          <select value={voice} onChange={(e) => choose(e.target.value)}>
            <option value="">Match language</option>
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
        <button disabled={!response} onClick={speak}>
          Speak response
        </button>
        <button onClick={() => synth?.cancel()}>Stop speaking</button>
      </div>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
