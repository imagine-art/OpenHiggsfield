import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { APP_DESTINATIONS } from "@/lib/app-destinations";
import { tempDir } from "./helpers/temp-dir";

process.env.FUOBE_DATA_DIR = tempDir("apps-addresses-");
process.env.COMFYUI_URL = "http://127.0.0.1:9";
const { proxy } = await import("@/proxy");

const route = (id: string) => proxy(new NextRequest("http://localhost/apps/" + id, { headers: { host: "localhost" } }));

describe("App route guard", () => {
  it("accepts each listed introduction and its full editor", () => {
    for (const { slug, id } of APP_DESTINATIONS) {
      for (const path of [slug, id, slug + "/", slug + "?q=idea"]) {
        const result = route(path);
        expect(result.status, path).toBe(200);
        expect(result.headers.get("x-middleware-next"), path).toBe("1");
      }
    }
  });
  it("keeps unknown app paths closed", () => {
    for (const path of ["nope", "angles-x", "app-made-up", "%2Fapi%2Fcommunity", "__proto__", "constructor"]) {
      expect(route(path).status, path).toBe(404);
    }
  });
});
