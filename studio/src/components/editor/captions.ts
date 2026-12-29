// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
import { toSrt, toVtt } from "@/lib/cues";
import { newId, type Caption } from "./edit";
const invalid = () => new Error("Check the caption text and times in this file.");
function milliseconds(time: string) {
  const m = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(time);
  if (!m) throw invalid();
  const ms = ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + Number(m[4]);
  if (!Number.isSafeInteger(ms)) throw invalid();
  return ms;
}
/** Keep visible text, including line breaks. Ignore WebVTT layout and cue identifiers. */
export function parseCaptions(file: string): Caption[] {
  const blocks = file
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/\n(?:[ \t]*\n)+/);
  const vtt = /^WEBVTT(?:\s|$)/.test(blocks[0]!);
  if (vtt && !blocks[0]!.includes("-->")) blocks.shift();
  const captions: Caption[] = [];
  for (const block of blocks) {
    if (vtt && /^(NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue;
    const lines = block.split("\n");
    if (!lines[0]!.includes("-->")) lines.shift();
    const times = /^\s*(\S+)\s*-->\s*(\S+)(?:\s+.*)?$/.exec(lines.shift() ?? "");
    if (!times) throw invalid();
    const start = milliseconds(times[1]!);
    const end = milliseconds(times[2]!);
    const text = lines
      .join("\n")
      .replace(/<\/?(?:[a-z][^>]*|\d[\d:.]*)>/gi, "")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&")
      .trim();
    if (!text || end <= start) throw invalid();
    captions.push({ id: newId("caption"), start: start / 1000, length: (end - start) / 1000, text });
  }
  if (!captions.length) throw invalid();
  return captions.sort((a, b) => a.start - b.start);
}
export function writeCaptions(captions: Caption[], format: "srt" | "vtt") {
  const cues = captions
    .toSorted((a, b) => a.start - b.start)
    .map((c) => {
      const text = c.text
        .trim()
        .replace(/\n(?:[ \t]*\n)+/g, "\n")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
      if (!text) throw new Error("Fill in or remove empty captions first.");
      return { start: c.start, end: c.start + c.length, text };
    });
  return format === "vtt" ? toVtt(cues) : toSrt(cues);
}
