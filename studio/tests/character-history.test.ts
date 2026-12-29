import { describe, expect, it } from "vitest";
import { tempDir } from "./helpers/temp-dir";
import { REFERENCE_HISTORY_LIMIT } from "@/lib/element-history";
import { applyMentions, findMentions } from "@/lib/catalog/elements";
import { getModel } from "@/lib/catalog";

process.env.FUOBE_DATA_DIR = tempDir("studio-reference-history-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";

const { createElement, deleteElement, getElement, listElements, updateElement } = await import("@/server/elements");
const { POST } = await import("@/app/api/elements/route");
const { PATCH } = await import("@/app/api/elements/[id]/route");
const first = "/api/files/uploads/mountain.png";
const second = "/api/files/uploads/lighthouse.png";
const message = (body: object, method = "POST") => new Request("http://localhost/api/elements", { method, body: JSON.stringify(body) });
const update = (id: string, body: object) => PATCH(message(body, "PATCH"), { params: Promise.resolve({id}) });

describe("character reference history", () => {
  it("takes a photo without requiring a description and records permission only when given", async () => {
    const body = { name: "Dandelion", references: [first], description: null };
    expect((await POST(message({...body, permission: false}))).status).toBe(400);
    const created = await POST(message({...body, permission: true}));
    expect(created.status).toBe(201);
    const {id} = await created.json();
    const original = getElement(id)!;
    expect(original.history?.permissionAt).toBeGreaterThan(0);
    const next = updateElement(id, {references: [second]})!;
    expect(next.history?.permissionAt).toBeUndefined();
    expect(next.history?.previous[0]).toMatchObject({ version: 1, permissionAt: original.history?.permissionAt, references: [first] });
    expect(listElements().find(e => e.id === id)?.history?.previous).toEqual([]);
    expect((await update(id, {references: [], description: "  "})).status).toBe(400);
    expect(getElement(id)?.references).toEqual([second]);
    expect((await update(id, {references: [first], baseVersion: 2, permission: true})).status).toBe(200);
    expect(getElement(id)?.history?.previous[0].references).toEqual([second]);
  });
  it("keeps old handles across renames, conflicting names and restoration", () => {
    const el = createElement({name: "Finch", kind: "character", references: [first], permission: true});
    const renamed = updateElement(el.id, {name: "Sea Bird", references: [second], permission: true})!;
    expect(renamed.handle).toBe("Sea_Bird");
    expect(renamed.history?.aliases).toEqual(["Finch"]);
    expect(createElement({name: "finch", kind: "character", references: [first]}).handle).toBe("finch_2");
    expect(findMentions("@Finch and @sea_bird",listElements()).map(e=>e.id)).toEqual([el.id]);
    const model = getModel("oss-qwen-edit")!;
    const result = applyMentions({feature: "image", modelId: model.id, prompt: "@finch alongside an emerald harbor"},model,listElements());
    expect(result.request.inputs?.images).toContain(second);
    expect(result.request.prompt).toContain("Sea Bird");
    expect(result.request.prompt).not.toContain("@finch");
    const restored = updateElement(el.id, {name: "Finch", references: [first], permission: true})!;
    expect(restored.history?.aliases).toEqual(["Sea_Bird"]);
    expect(findMentions("@sea_bird",listElements())[0].references).toEqual([first]);
    deleteElement(el.id);
    expect(findMentions("@sea_bird @finch",listElements())).toEqual([]);
  });
  it("rejects a stale edit without losing the most recent reference set", async () => {
    const el = createElement({name: "Spruce", kind: "character", references: [first], permission: true});
    expect((await update(el.id, {name: "Cedar", baseVersion: 1})).status).toBe(200);
    const response = await update(el.id,{name: "Willow", references: [second], permission: true, baseVersion: 1});
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({error: expect.stringContaining("Reopen")});
    expect(getElement(el.id)).toMatchObject({name: "Cedar", references: [first], history: {version: 2}});
  });
  it("preserves the approved set through status changes and bounds the archive", () => {
    const el = createElement({name: "Studio kite",kind: "character", references: [first,second], permission: true});
    expect(updateElement(el.id, {status:"training"})?.history).toEqual(el.history);
    expect(updateElement(el.id, {status:"ready",references:[first,second]})?.history).toEqual(el.history);
    for (let i=0;i<REFERENCE_HISTORY_LIMIT+4;i++) updateElement(el.id,{name: "Kite " + i});
    const latest = getElement(el.id)!;
    expect(latest.history?.previous).toHaveLength(REFERENCE_HISTORY_LIMIT);
    expect(latest.history?.permissionAt).toBe(el.history?.permissionAt);
    expect(findMentions("@Studio_kite",listElements())[0].id).toBe(el.id);
    expect(updateElement(el.id,{references:[second,first]})?.history?.permissionAt).toBeUndefined();
  });
  it("leaves voices and other kinds out of the character archive", () => {
    for (const kind of ["voice","location","style","prop"] as const) {
      const el = createElement({name:kind,kind,references:[first]});
      expect(updateElement(el.id,{references:[second]})?.history).toBeUndefined();
    }
  });
});
