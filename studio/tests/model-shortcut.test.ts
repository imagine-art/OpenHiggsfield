import { expect, it } from "vitest";
import { shortcutReload } from "@/lib/studio-memory";

it("resumes a model-only shortcut on reload, never a fresh link or an explicit new draft", () => {
  const shortcut = "?model=oss-qwen-image-21";
  expect(shortcutReload(shortcut, "reload")).toBe("oss-qwen-image-21");
  for (const nav of [undefined, "navigate", "back_forward"]) expect(shortcutReload(shortcut, nav)).toBeNull();
  for (const input of ["image=x","prompt=x","aspect=4:3","go=x","reuse=x","model=another","preset=night"]) {
    expect(shortcutReload(shortcut+"&"+input,"reload")).toBeNull();
  }
  expect(shortcutReload("?model=","reload")).toBeNull();
  expect(shortcutReload("?prompt=lake","reload")).toBeNull();
});
