import { expect, it } from "vitest";
import { localPhoto, readLocalPhoto, restoreResize } from "@/components/upscale/local-source";

it("restores only the chosen scale and local file, leaving private preview objects behind", () => {
  const source = "/api/files/uploads/2026-12-29/quiet-lake_1.png";
  expect(restoreResize({ source, scale: 2, private: "extra" })).toEqual({ source, scale: 2 });
  expect(restoreResize({ source, scale: 6 })).toBeNull();
  expect(restoreResize({ source: "", scale: 4 })).toEqual({ source: "", scale: 4 });
  expect(localPhoto("/api/files/outputs/result-2026.jpg")).toBe(true);
  expect(localPhoto("/api/files/uploads/a.photo.webp")).toBe(true);
});

it.each([
  "//example.org/image.png", "http://localhost/private.jpg", "/api/files/uploads/../shared/name.jpg",
  "/api/files/uploads/a.jpg?other=1", "/api/files/uploads/%2e%2e/hidden.png", "/api/files/remote/image.png",
  "/api/files/outputs/name.svg", "blob:preview", "data:image/jpeg;charset=utf-8,data", "/api/files/uploads/item.gif",
])("rejects %s before fetching a draft", async (source) => {
  expect(restoreResize({ source, scale: 2 })).toBeNull();
  await expect(readLocalPhoto(source, new AbortController().signal)).rejects.toThrow(/pick another/);
});
