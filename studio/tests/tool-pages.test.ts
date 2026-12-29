import { expect, describe, it } from "vitest";
import { groups, toolFor, toolRoutes } from "@/components/launch/tools";
import { parseOutline, slideSource, slidesFrom } from "@/components/launch/outline";
import { startClipPath, startPath } from "@/lib/launch-draft";

describe("illustrated studio entry points", () => {
  it("has an explicit list of supported locations and rejects missing routes", () => {
    expect([groups.image.length, groups.video.length, groups.edit.length, groups.story.length]).toEqual([19,25,11,4]);
    expect(new Set(toolRoutes.map(r=>r.slug)).size).toEqual(toolRoutes.length);
    expect(toolFor("not-a-studio")).toBeUndefined();
    expect(toolFor("__proto__")).toBeUndefined();
    for (const t of toolRoutes) {
      expect(toolFor(t.slug)).toBe(t);
      expect(t.title.length).toBeGreaterThan(6);
      expect(t.detail.length).toBeGreaterThan(48);
      expect(t.example.length).toBeGreaterThan(12);
      for (const metrics of [t.desktop,t.mobile]) {
        expect(metrics.every(v => Number.isFinite(v) && v > 0)).toBe(true);
      }
      if (t.href) {
        expect(t.href).toMatch(/^\/[\w/-]+$/);
        expect(t.label).toBeTruthy();
      } else if (!t.clip && t.slug!=="ai-presentation-maker") {
        const url = new URL(startPath({mode:t.mode, id:t.mode==="video"?"oss-wan21-compact":"", prompt:t.example, aspect:t.aspect, image:t.mode==="edit"?"/api/files/uploads/one.png":undefined}),"http://localhost");
        expect(url.pathname).toBe("/" + t.mode);
        expect(url.searchParams.get("prompt")).toBe(t.example);
        if (t.mode!=="edit") expect(url.searchParams.get("aspect")).toBe(t.aspect);
      }
    }
  });
  it("hands off a selected local video and escaped instructions without permitting external media", () => {
    for (const mode of ["clip","remove"] as const) {
      const video="/api/files/uploads/Qx391.mov";
      const u = new URL(startClipPath(mode,"A & B",video),"http://localhost");
      expect(u.pathname).toBe(mode==="remove"?"/video-tools/remove-object":"/video-edit");
      expect(u.searchParams.get("video")).toBe(video);
      expect(u.searchParams.get("prompt")).toBe("A & B");
      for (const bad of [undefined,"/api/files/../one.mov","/api/files/path.jpg",video+"?other","https://example.com/test.webm"]) {
        expect(()=>startClipPath(mode,"",bad)).toThrow();
      }
    }
    expect(()=>startClipPath("remove","x".repeat(301),"/api/files/clip.mp4")).toThrow();
  });
  it("round trips Markdown slides, bounds stored outlines and ignores unknown palettes", () => {
    const text = "# First\r\n- red\r\n- blue\r\n\r\n# Second\r\n- green";
    expect(slidesFrom(text)).toEqual([{title:"First",notes:"- red\n- blue"},{title:"Second",notes:"- green"}]);
    expect(slidesFrom(slideSource(text))).toEqual(slidesFrom(text));
    expect(slidesFrom(" \n ")).toEqual([]);
    expect(parseOutline({text,palette:"unknown"})).toEqual({text,palette:"Ocean"});
    expect(parseOutline({text:"A".repeat(12001)})).toBeNull();
  });
});
