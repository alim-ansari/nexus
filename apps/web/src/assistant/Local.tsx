import Dexie from "dexie";
import { useEffect, useRef, useState } from "react";
import type { Wllama } from "@wllama/wllama";
import wasm from "@wllama/wllama/esm/wasm/wllama.wasm?url";
const store = new Dexie("nexus-models");
store.version(1).stores({ files: "" });
const files = store.table<File, string>("files");
const quiet = () => {};
export function Local({ text }: { text: string }) {
  const [name, setName] = useState("");
  const [answer, set] = useState("");
  const [busy, working] = useState(false);
  const [limit, context] = useState(1024);
  const live = useRef(true);
  const running = useRef<Wllama | null>(null);
  useEffect(() => {
    live.current = true;
    files
      .get("local")
      .then((file) => setName(file?.name ?? ""))
      .catch(() => set("Model storage is unavailable."));
    return () => {
      live.current = false;
      void running.current?.exit().catch(quiet);
      running.current = null;
    };
  }, []);
  async function manage(file?: File) {
    working(true);
    try {
      if (file) {
        if (
          file.size > 2000000000 ||
          (await file.slice(0, 4).text()) !== "GGUF"
        )
          throw Error("Choose one trusted GGUF file under 2 GB.");
        await files.put(file, "local");
      } else await files.delete("local");
      setName(file?.name ?? "");
      set("");
    } catch {
      set(
        "Could not change the model. Check storage and use a trusted GGUF file under 2 GB.",
      );
    } finally {
      working(false);
    }
  }
  async function generate() {
    working(true);
    set("");
    try {
      const model = await files.get("local");
      if (!model) throw Error();
      const { Wllama } = await import("@wllama/wllama");
      if (!live.current) return;
      const client = new Wllama(
        { default: new URL(wasm, location.href).href },
        {
          suppressNativeLog: true,
          logger: { log: quiet, error: quiet, warn: quiet, debug: quiet },
        },
      );
      running.current = client;
      await client.loadModel([model], { n_ctx: limit, n_threads: 1 });
      if (!live.current) return;
      const result = await client.createChatCompletion({
        messages: [
          {
            role: "system",
            content:
              "Summarize or classify the provided text. For command requests suggest plain text NEXUS commands. Do not claim to run actions or invent personal facts.",
          },
          { role: "user", content: text.slice(0, limit) },
        ],
        max_tokens: 160,
        temperature: 0.2,
      });
      set(result.choices[0].message.content || "No text returned.");
    } catch {
      set(
        "Model unavailable or incompatible. Use the command preview or search.",
      );
    } finally {
      await running.current?.exit().catch(quiet);
      running.current = null;
      working(false);
    }
  }
  return (
    <details>
      <summary>Optional local model</summary>
      <fieldset disabled={busy}>
        <p>
          Install a trusted single-file GGUF chat model under 2 GB, such as a
          small quantised Qwen2.5 Instruct model. Model files are shared by this
          browser profile. Only the typed text is used. Generated suggestions
          cannot run actions. The model unloads after each response.
        </p>
        <label>
          Install local model
          <input
            type="file"
            accept=".gguf"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void manage(f);
              e.target.value = "";
            }}
          />
        </label>
        {name && (
          <>
            <p>{name}</p>
            <label>
              Context tokens
              <select
                value={limit}
                onChange={(e) => context(Number(e.target.value))}
              >
                {[512, 1024, 2048, 4096].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <button
              className="secondary"
              disabled={!text.trim()}
              onClick={generate}
            >
              Ask local model
            </button>{" "}
            <button onClick={() => manage()}>Remove model</button>
          </>
        )}
        {busy && <p role="status">Working on this device…</p>}
        {answer && (
          <p className="whitespace-pre-wrap">Local model · {answer}</p>
        )}
      </fieldset>
    </details>
  );
}
