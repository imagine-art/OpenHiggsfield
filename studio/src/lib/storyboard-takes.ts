import type { Generation } from "./catalog/types";
import type { FrameRequest } from "./catalog/storyboard";

/** The frame's original number survives a reorder, a retake and a partial feed refresh. */
export function frameTakes(items: Generation[]) {
  const groups = new Map<number, Generation[]>();
  for (const item of items) {
    const index = item.request.frame?.index ?? groups.size;
    const takes = groups.get(index) ?? [];
    takes.push(item);
    groups.set(index, takes);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([index, takes]) => ({
    index,
    takes: takes.sort((a, b) => b.createdAt - a.createdAt),
  }));
}

export function preferredTake(takes: Generation[], id?: string) {
  const selected = id && takes.find((t) => t.id === id);
  if (selected) return selected;
  return ["failed", "canceled"].includes(takes[0].status)
    ? takes.find((t) => t.status === "succeeded" && t.outputs.length) ?? takes[0]
    : takes[0];
}

export function moveFrame<T>(items: T[], from: number, to: number) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || Math.min(from, to) < 0 || Math.max(from, to) >= items.length) return items;
  const result = [...items];
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}

/** Select only this board's visible takes. One source frame may appear once. */
export function filmFrames(items: Generation[], ids?: string[]) {
  if (!ids) return frameTakes(items).map(({ takes }) => preferredTake(takes));
  const chosen = ids.map((id) => {
    const frame = items.find((f) => f.id === id && !!f.request.frame && !f.request.frame.sheet);
    if (!frame) throw Error("Refresh the board and choose an available frame.");
    return frame;
  });
  if (new Set(chosen.map((f) => f.request.frame!.index)).size !== ids.length) throw Error("Choose one take per frame.");
  return chosen;
}

/** Copy creative inputs only. Never carry account, payment, dispatch or prior provider state.
 * Dependent requests store the previous image once they launch. Remove that filled slot
 * before asking the runner to attach the chosen previous take. */
export function retakeFrame(frame: Generation, previous?: Generation) {
  const r = frame.request as FrameRequest;
  if (!r.frame || r.frame.sheet) throw Error("Choose a single frame from a multi-image board.");
  if (!["failed", "canceled", "succeeded"].includes(frame.status)) throw Error("Wait for the frame to finish or stop it first.");
  if (r.frame.index > 0) {
    if (!previous || previous.request.frame?.index !== r.frame.index - 1 ||
        previous.batchId !== frame.batchId || previous.status !== "succeeded" || !previous.outputs[0]) {
      throw Error("Finish the previous frame first, then retry this one.");
    }
  } else if (previous) throw Error("The first frame has no previous take.");
  const images = [...(r.inputs?.images ?? [])];
  const position = r.chain?.[0]?.position ?? r.chainFrom ?? "last";
  if (previous && r.chainFilled) {
    if (!images.length) throw Error("The earlier image is missing. Open another take.");
    images.splice(position === "first" ? 0 : images.length - 1, 1);
  }
  const request: FrameRequest = {
    feature: "storyboard", modelId: r.modelId, engine: r.engine, prompt: r.prompt,
    presetId: r.presetId, presetStrength: r.presetStrength, params: r.params, loras: r.loras,
    inputs: images.length ? { images } : undefined,
    frame: r.frame, batchTitle: r.batchTitle,
    ...(previous && (r.chain ? { chain: r.chain } : { chainFrom: position })),
  };
  return { request, after: previous?.id };
}

export type BoardCut = { order: number[]; omitted: number[]; choices: Record<number, string> };

export function readBoardCut(value: unknown): BoardCut | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const cut = value as Partial<BoardCut>;
  const indices = (values?: number[]) => Array.isArray(values) ? [...new Set(values.filter((n) => Number.isInteger(n) && n >= 0 && n < 8))] : [];
  const entries = cut.choices && typeof cut.choices === "object" ? Object.entries(cut.choices) : [];
  const choices = Object.fromEntries(entries.filter(([index, id]) => /^[0-7]$/.test(index) && typeof id === "string" && /^[\w-]{1,64}$/.test(id)));
  return { order: indices(cut.order), omitted: indices(cut.omitted), choices };
}
