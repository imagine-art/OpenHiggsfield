import { describe, expect, it } from "vitest";
import { loadSessionPrompt, promptSession, saveSessionPrompt } from "@/lib/prompt-session";

function tab() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}
const query = "?prompt=Blue+boat&aspect=16%3A9&model=oss-z-image-turbo";
const local = promptSession("/image", "");
const linked = promptSession("/image", query);
const reload = (search: string) => promptSession("/image", search, { type: "reload", name: "http://localhost/image" + search });

describe("composer prompt navigation", () => {
  it("never lets an unedited link read or overwrite the preceding plain draft", () => {
    const store = tab();
    saveSessionPrompt(store, local, "Unsaved forest shot");
    expect(loadSessionPrompt(store, linked, "")).toBeUndefined();
    saveSessionPrompt(store, linked, "");
    saveSessionPrompt(store, linked, "Blue boat");
    expect(loadSessionPrompt(store, local, "")).toBe("Unsaved forest shot");
    expect(loadSessionPrompt(store, local, "A user typed before hydration")).toBeUndefined();
    expect(store.getItem(linked.key)).toBeNull();
  });
  it("resumes only the matching edited link on reload with its own aspect and model", () => {
    const store = tab();
    saveSessionPrompt(store, linked, "Blue boat in moonlight");
    expect(loadSessionPrompt(store, reload(query), "")).toBe("Blue boat in moonlight");
    expect(loadSessionPrompt(store, reload(query), "Blue boat")).toBe("Blue boat in moonlight");
    expect(loadSessionPrompt(store, reload(query), "Already typed")).toBeUndefined();
    expect(loadSessionPrompt(store, reload(query.replace("16%3A9", "1%3A1")), "")).toBeUndefined();
    expect(loadSessionPrompt(store, reload(query.replace("turbo", "other")), "")).toBeUndefined();
    expect(loadSessionPrompt(store, reload(query.replace("boat", "ship")), "")).toBeUndefined();
    expect(loadSessionPrompt(store, linked, "")).toBeUndefined();
    expect(loadSessionPrompt(store, reload(query + "&go=ignored"), "")).toBeUndefined();
    saveSessionPrompt(store, linked, "Blue boat");
    expect(loadSessionPrompt(store, reload(query), "")).toBeUndefined();
  });
  it("leaves ordinary visits and model shortcuts on their existing tab key", () => {
    expect(promptSession("/image", "?model=setup").key).toBe("fuobe:draft:/image");
    const store = tab();
    saveSessionPrompt(store, local, "one");
    saveSessionPrompt(store, local, "");
    expect(store.getItem(local.key)).toBeNull();
    store.setItem(linked.key, "broken");
    expect(loadSessionPrompt(store, reload(query), "")).toBeUndefined();
  });
});
