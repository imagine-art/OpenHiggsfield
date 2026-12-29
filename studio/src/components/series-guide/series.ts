import { MAX_FRAMES, STORYBOARD_ASPECTS } from "@/lib/catalog/storyboard";
import { parseStoryboardDraft, STORYBOARD_DRAFT_KEY, type StoryboardDraft } from "@/lib/storyboard-draft";

export type Episode = { title: string; scenes: string[]; style: string; aspect: string };
export interface SeriesExample extends Episode { slug: string; description: string; art: string }

export const stories: readonly SeriesExample[] = [
  {
    slug: "tide-clock", title: "The tide clock", description: "A harbour mechanic finds a clock that turns back the sea.", art: "cinema",
    aspect: "16:9", style: "Hand-painted coastal fantasy with layered indigo shadows and gold highlights.",
    scenes: [
      "A harbour mechanic in a mustard raincoat opens a rusted clock on the pier at dusk.",
      "Close on the brass minute hand ticking backwards, reflected in the mechanic’s dark eyes.",
      "The sea retreats in a circle, revealing a lit staircase inside the harbour wall.",
    ],
  },
  {
    slug: "last-ferry", title: "Last ferry", description: "Two siblings have one crossing to decide who keeps the family boat.", art: "video",
    aspect: "9:16", style: "Vertical drama in soft winter light. Keep the same red scarf and worn denim jacket in each shot.",
    scenes: [
      "On an empty ferry deck, an adult woman in a red scarf holds out a boat key to her brother.",
      "Her brother in a denim jacket closes his hand around hers. The key stays between them.",
      "The siblings turn together as a second boat with their family name drifts past the railing.",
    ],
  },
  {
    slug: "line-nine", title: "Line nine", description: "An extra line appears on an illustrator’s drawing after midnight.", art: "editor",
    aspect: "3:4", style: "Black ink on cream paper. Fine crosshatching on objects, large empty spaces around faces.",
    scenes: [
      "An illustrator in a striped shirt finishes a sketch of eight train tracks crossing a valley.",
      "Seen from overhead, a ninth track emerges from the tip of a pencil lying on the table.",
      "The illustrator lifts the paper. A miniature train casts a long shadow across the desk.",
    ],
  },
  {
    slug: "greenhouse", title: "After closing", description: "A botanist is the last person to hear the voice of a disappearing flower.", art: "image",
    aspect: "9:16", style: "Intimate botanical drama, a single warm lamp and deep green leaves.",
    scenes: [
      "An adult botanist closes the iron door of the city greenhouse during a summer storm.",
      "A glass cabinet shakes. The botanist leans close to the last white blossom inside.",
      "As a petal falls, the botanist writes a single word in a green notebook and smiles.",
    ],
  },
];
export const previousBoardKey = "fuobe:kept:series-previous";
export const episodeKey = "fuobe:kept:series-editor";

export function blankEpisode(): Episode {
  return { title: "", style: "", aspect: "16:9", scenes: ["", "", ""] };
}

export function readEpisode(raw: unknown): Episode | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<Episode>;
  if (typeof value.title !== "string" || value.title.length > 100 || typeof value.style !== "string" || value.style.length > 400) return null;
  if (typeof value.aspect !== "string" || !(STORYBOARD_ASPECTS as readonly string[]).includes(value.aspect)) return null;
  if (!Array.isArray(value.scenes) || value.scenes.length < 2 || value.scenes.length > MAX_FRAMES ||
    value.scenes.some(s => typeof s !== "string" || s.length > 1000)) return null;
  return { title: value.title, style: value.style, aspect: value.aspect, scenes: [...value.scenes] };
}

export function episodeBoard(draft: Episode): StoryboardDraft | null {
  if (!draft.title.trim() || draft.scenes.some(s => !s.trim())) return null;
  return parseStoryboardDraft({ ...draft, story: draft.title, count: draft.scenes.length, mode: "manual" });
}

type StorageArea = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function boardSnapshot(storage: StorageArea) {
  const current = storage.getItem(STORYBOARD_DRAFT_KEY);
  const previous = storage.getItem(previousBoardKey);
  if (current && !parseStoryboardDraft(JSON.parse(current))) throw new Error("Unreadable current board");
  return { current, previous };
}

/** Confirmed transfers only. Preserve the previous tab draft before changing it. */
export function replaceBoard(storage: StorageArea, expected: ReturnType<typeof boardSnapshot>, next: StoryboardDraft | null) {
  const { current, previous } = boardSnapshot(storage);
  if (current !== expected.current || previous !== expected.previous) throw new Error("The storyboard changed");
  const raw = next ? JSON.stringify(next) : previous;
  if (!raw || !parseStoryboardDraft(JSON.parse(raw))) throw new Error("No valid storyboard");
  if (raw === current) return;
  if (current) storage.setItem(previousBoardKey, current);
  try {
    storage.setItem(STORYBOARD_DRAFT_KEY, raw);
  } catch (error) {
    if (previous) storage.setItem(previousBoardKey, previous);
    else storage.removeItem(previousBoardKey);
    throw error;
  }
}

export function scriptText(episode: Episode) {
  return [episode.title, episode.aspect, episode.style, ...episode.scenes.map((scene, i) => "Scene " + (i + 1) + "\n" + scene)].filter(Boolean).join("\n\n");
}
