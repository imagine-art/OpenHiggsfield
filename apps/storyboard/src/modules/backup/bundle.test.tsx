// @vitest-environment node
import { expect, test } from "vitest";
import { getAsset, putAsset } from "../../core/assets.ts";
import { sampleProject } from "../../core/model.ts";
import { exportBundle, importBundle } from "./bundle.ts";

test("round trips media, including media referenced by module data", async () => {
  const project = sampleProject();
  project.shots[0]!.imageId = await putAsset(new Blob(["picture"], { type: "image/png" }));
  project.shots[0]!.extras.takes = [{ videoId: await putAsset(new Blob(["clip"], { type: "video/mp4" })) }];
  const { file, missing } = await exportBundle(project);
  expect(missing).toBe(0);
  const loaded = await importBundle(await file.text());
  const imageId = loaded.shots[0]!.imageId!;
  expect(imageId).not.toBe(project.shots[0]!.imageId);
  expect(await (await getAsset(imageId))!.text()).toBe("picture");
  const takes = loaded.shots[0]!.extras.takes as { videoId: string }[];
  expect(await (await getAsset(takes[0]!.videoId))!.text()).toBe("clip");
});

test("rejects other files and other media types", async () => {
  await expect(importBundle("nope")).rejects.toThrow("not a project file");
  await expect(importBundle('{"a":1}')).rejects.toThrow("not a project file");
  const project = { ...sampleProject() };
  project.shots[0]!.imageId = "asset_x";
  const bad = JSON.stringify({ format: "openhiggsfield", project, assets: { asset_x: { type: "text/html", data: "" } } });
  await expect(importBundle(bad)).rejects.toThrow("Unsupported media type");
});
