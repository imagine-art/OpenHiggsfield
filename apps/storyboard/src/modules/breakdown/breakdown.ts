// Turns a written scene into a first pass at a shot list, using plain word rules (no model).
import { newShot, type Character, type Framing, type Move, type Shot } from "../../core/model.ts";

const first = <T,>(text: string, rules: [RegExp, T][], fallback: T): T => rules.find(([pattern]) => pattern.test(text))?.[1] ?? fallback;

const FRAMING: [RegExp, Framing][] = [
  [/\b(close on|face|eyes?|lips|tears?|profile|expression|looks up|stares?)\b/i, "close-up"],
  [/\b(dial|radio|phone|screen|letter|key|hands?|fingers?|button|clock|note)\b/i, "insert"],
  [/\b(walks?|runs?|drives?|horizon|beach|city|desert|forest|mountains?|sky|field|valley|street|ocean|sea)\b/i, "wide"],
];
const MOVE: [RegExp, Move][] = [
  [/\b(walks?|runs?|follows?|chases?|drives?|rides?)\b/i, "tracking"],
  [/\b(looks?|stares?|realis?zes?|notices?|hears?|turns?)\b/i, "push-in"],
  [/\b(leaves?|alone|empty|vast|behind)\b/i, "pull-out"],
  [/\b(shakes?|crash(es)?|panics?|flickers?|trembles?)\b/i, "handheld"],
];

export function splitSentences(scene: string): string[] {
  const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });
  return scene
    .split(/\n+/)
    .flatMap((line) => Array.from(segmenter.segment(line), (s) => s.segment.trim()))
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A character is in a shot when their name, or its last word, appears in the sentence. */
function mentioned(sentence: string, characters: Character[]): string[] {
  return characters
    .filter((c) => {
      const words = [c.name.trim(), c.name.trim().split(/\s+/).pop() ?? ""].filter((w) => w.length > 2);
      return words.some((w) => new RegExp(`(?<!\\p{L})${escape(w)}(?!\\p{L})`, "iu").test(sentence));
    })
    .map((c) => c.id);
}

export function breakdown(scene: string, characters: Character[] = []): Shot[] {
  return splitSentences(scene).map((sentence) => {
    const framing = first(sentence, FRAMING, "medium");
    const words = sentence.split(/\s+/).length;
    return newShot({
      title: framing[0]!.toUpperCase() + framing.slice(1),
      framing,
      move: first(sentence, MOVE, "static"),
      durationSec: Math.min(8, Math.max(2, Math.round(words / 3) + 1)),
      action: sentence,
      characterIds: mentioned(sentence, characters),
    });
  });
}
