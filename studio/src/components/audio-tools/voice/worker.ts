// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
import { fetchVerified, withModel } from "./model-runtime";
import { readDictionary, sentences } from "./english";
import { dictionary, kokoro, voices } from "./files";
import { speakLine, wave } from "./kokoro";

let words: Map<string, string> | undefined;
const progress = (fraction: number, label: string) =>
  self.postMessage({ status: label.startsWith("Downloading") ? `${label} · ${Math.round(fraction * 100)}%` : label });

self.onmessage = async ({ data }: MessageEvent<{ text: string; voice: string; speed: number; localFiles?: File[] }>) => {
  try {
    if (!Object.hasOwn(voices, data.voice)) throw new Error("Choose a voice first.");
    if (!/[a-z0-9]/i.test(data.text.normalize("NFKD"))) throw new Error("Enter English words or numbers.");
    words ??= readDictionary(new TextDecoder().decode(await fetchVerified(dictionary, "pronunciations", progress, data.localFiles)));
    const lines = sentences(data.text, words);
    const voice = new Float32Array(await fetchVerified(voices[data.voice as keyof typeof voices], "voice", progress, data.localFiles));
    const parts = [];
    for (const [i, line] of lines.entries()) {
      parts.push(
        await withModel(
          kokoro,
          (entry) => {
            progress(0, `Speaking · ${i + 1} of ${lines.length}`);
            return speakLine(entry, line, voice, data.speed);
          },
          progress,
          data.localFiles,
        ),
      );
    }
    self.postMessage({ blob: wave(parts) });
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    const error = /^(Enter English|Choose a voice|Could not verify|Could not get this tool|The voice made)/.test(message)
      ? message
      : /memory|bad_alloc|Aborted|RangeError/i.test(message)
        ? "Not enough memory. Try a shorter text."
        : "This browser could not make speech. Try a different browser.";
    self.postMessage({ error });
  }
};
