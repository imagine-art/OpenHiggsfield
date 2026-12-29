import { describe, expect, it } from "vitest";
import { tempDir } from "./helpers/temp-dir";
import { defaultSettings, genreInfo } from "@/lib/catalog/faceless";
import { channelCast } from "@/lib/faceless-cast";
import type { StudioElement } from "@/lib/catalog/elements";

process.env.FUOBE_DATA_DIR = tempDir("faceless-continuity-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";
process.env.OLLAMA_URL = "http://127.0.0.1:9";

const { createChannel, createEpisode, getChannel } = await import("@/server/faceless");
const { setSetting } = await import("@/server/settings");
setSetting("demoMode", "on");
setSetting("enhanceProvider", "none");

describe("Faceless channel continuity", () => {
  it("uses the current character for renamed handles, preserving unavailable names for removal", () => {
    const actor = { id: "a", handle: "North", kind: "character", history: { aliases: ["Seagull"] } } as StudioElement;
    const prop = { id: "b", handle: "bell", kind: "prop" } as StudioElement;
    const voice = { id: "v", handle: "radio", kind: "voice" } as StudioElement;
    const result = channelCast(["seagull", "NORTH", "bell", "lost", "radio"], [actor, prop, voice]);
    expect(result.selected.map((el) => el.id)).toEqual(["a", "b"]);
    expect(result.matches("Seagull")).toBe(actor);
    expect(result.missing).toEqual(["lost", "radio"]);
  });

  it("keeps cast and references with the channel look, allows one-episode changes and clearing", async () => {
    const { id } = await createChannel({ idea: "Among the shallows", engine: "open", genre: "storytelling", avatar: false });
    const settings = defaultSettings("open", genreInfo("storytelling"));
    const make = (elements: string[], saveLook: boolean) => createEpisode({
      kind: "faceless", channelId: id, topic: "A lighthouse in fog", saveLook,
      settings: { ...settings, elements, styleRefs: ["/api/files/uploads/bell.png"] },
      blocks: [{ narration: "A bell rings across the bay.", visual: "@bell in early morning fog", motion: "Hold steady" }],
    });
    const first = make(["bell", "keeper", "bell"], true);
    expect(getChannel(id)?.settings).toMatchObject({ elements: ["bell", "keeper"], styleRefs: ["/api/files/uploads/bell.png"] });
    const second = make(["gull"], false);
    expect(second.settings.elements).toEqual(["gull"]);
    expect(getChannel(id)?.settings.elements).toEqual(first.settings.elements);
    make([], true);
    expect(getChannel(id)?.settings.elements).toEqual([]);
    expect(first.settings.elements).toEqual(["bell", "keeper"]);
  });
});
