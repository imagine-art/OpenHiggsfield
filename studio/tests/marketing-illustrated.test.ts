import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it, vi } from "vitest";
import { tempDir } from "./helpers/temp-dir";

vi.mock("@/lib/illustrated", () => ({ ILLUSTRATED: true }));
process.env.FUOBE_DATA_DIR = tempDir("illustrated-products-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";
process.env.OLLAMA_URL = "http://127.0.0.1:9";

const { coverArt } = await import("@/lib/cover-art");
const { STARTER_IDS, starterCovered } = await import("@/lib/starters/ids");
const { starterCards } = await import("@/lib/starters/catalog");
const { createFromStarter } = await import("@/server/starters");
const { listBrands, listProducts } = await import("@/server/brand");
const { absolutePath, listAssets } = await import("@/server/storage");
const enhance = await import("@/server/enhance");

it("draws both kits for all six owner starter actions without example assets or helper calls", async () => {
  const helper = vi.spyOn(enhance, "llmText").mockRejectedValue(new Error("No model in a starter"));
  const pictures = new Set<string>();
  for (const surface of ["marketing", "click-to-ad", "ads"] as const) {
    const cards = starterCards(surface);
    expect(cards.map((s) => s.id)).toEqual(STARTER_IDS[surface]);
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(starterCovered(card.id)).toBe(true);
      expect(card.use.kind).toBe("create");
      expect(card.tryIn).toBeUndefined();
      expect(JSON.stringify(card)).not.toMatch(/\/(examples|previews|samples)\//);
      const src = card.cover!.poster;
      expect(src).toMatch(/^\/brand\/art\/kit-(seaglass|cognac)\.svg$/);
      expect(card.inputs[0].image!.thumb).toBe(src);
      const drawing = coverArt(src.slice("/brand/art/".length))!;
      expect(drawing).toContain("<svg");
      expect(drawing).not.toMatch(/<image|script|href/);
      pictures.add(drawing);
      const first = await createFromStarter(card.id, "open");
      expect(await createFromStarter(card.id, "open")).toEqual(first);
      const dest = new URL(first.href, "http://localhost");
      const product = listProducts().find((p) => surface === "ads" ? dest.pathname === "/ads/" + p.brandId : dest.searchParams.get("product") === p.id);
      expect(product).toBeDefined();
      if (surface === "ads") expect(dest.searchParams.get("step")).toBe("new");
      if (surface === "marketing") expect(dest.searchParams.get("template")).toMatch(/^ps-/);
      if (surface === "click-to-ad") expect(dest.pathname).toBe("/marketing/click-to-ad");
      const file = listAssets({ source: "derived" }).find((a) => a.url === product!.images[0]);
      expect(file?.contentType).toBe("image/png");
      const bytes = readFileSync(absolutePath(file!.relPath)!);
      expect(bytes.equals(await sharp(Buffer.from(drawing)).png().toBuffer())).toBe(true);
      expect(await sharp(bytes).metadata()).toMatchObject({ width: 960, height: 960 });
    }
  }
  expect(helper).not.toHaveBeenCalled();
  expect(pictures.size).toBe(2);
  expect(listProducts()).toHaveLength(2);
  expect(listBrands()).toHaveLength(2);
  expect(listAssets({ source: "derived" })).toHaveLength(2);
});
