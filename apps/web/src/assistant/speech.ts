import { android, mobile } from "../../offline/android";
type Recognizer = {
  processLocally: boolean;
  lang: string;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type Speech = {
  new (): Recognizer;
  install?: (args: {
    langs: string[];
    processLocally: true;
  }) => Promise<boolean>;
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

export type Support = {
  lang: string;
  state: "ready" | "download" | "downloading";
};
export async function support(): Promise<Support | null> {
  const preferred = /^en-[A-Z]{2}$/i.test(navigator.language)
    ? navigator.language
    : "en-US";
  if (android)
    return (await mobile<boolean>("speech_status", {}))
      ? { lang: preferred, state: "ready" }
      : null;
  if (!Recognition?.available || !("processLocally" in new Recognition()))
    return null;
  let pack: Support | null = null;
  for (const lang of new Set([preferred, "en-US", "en-IN", "en-GB"])) {
    const status = await Recognition.available({
      langs: [lang],
      processLocally: true,
    }).catch(() => "unavailable");
    if (status === "available") return { lang, state: "ready" };
    if (!pack && status === "downloadable" && Recognition.install)
      pack = { lang, state: "download" };
    if (status === "downloading") pack = { lang, state: "downloading" };
  }
  return pack;
}

export function install(lang: string) {
  return Recognition?.install?.({ langs: [lang], processLocally: true });
}
export type Session = {
  result: Promise<string>;
  cancel: () => void;
  finish: () => void;
};
export function listen(lang: string): Session {
  if (android) {
    const args = { lang, token: crypto.randomUUID() };
    return {
      result: mobile<string>("speech_start", args),
      cancel: () => void mobile("speech_cancel", args).catch(() => {}),
      finish: () => void mobile("speech_finish", args).catch(() => {}),
    };
  }
  if (!Recognition) throw Error();
  const engine = new Recognition();
  if (!("processLocally" in engine)) throw Error();
  engine.processLocally = true;
  if (engine.processLocally !== true) throw Error();
  engine.lang = lang;
  const result = new Promise<string>((resolve, reject) => {
    engine.onresult = (e) => resolve(e.results[0]?.[0]?.transcript ?? "");
    engine.onerror = (e) =>
      reject(
        Error(
          e.error === "not-allowed"
            ? "Allow microphone access to use dictation."
            : "Couldn’t hear a command. Try again or type it.",
        ),
      );
    engine.onend = () => resolve("");
    engine.start();
  });
  return { result, cancel: () => engine.abort(), finish: () => engine.stop() };
}
