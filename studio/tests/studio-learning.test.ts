import { describe, expect, it } from "vitest";
import { courses, findLesson, helpEntries, lessonPrompt, rightsPath } from "@/lib/studio-learning";

describe("Studio lessons", () => {
  it("finds topics by multiple terms and keeps distinct destinations", () => {
    expect(findLesson("  COMMERCIAL rights  ").map(item => item[2])).toEqual([rightsPath]);
    expect(findLesson("water").map(item => item[2])).toContain("/guides/riptide");
    expect(findLesson("unknown_course")).toEqual([]);
    expect(new Set(helpEntries.map(item => item[2])).size).toBe(helpEntries.length);
    expect(findLesson(" ").length).toEqual(helpEntries.length);
  });
  it.each(courses)("opens an editable draft up through the selected exercise", course => {
    let previous = "";
    for (let i = 0; i < course.steps.length; i++) {
      const { prompt, href } = lessonPrompt(course, i + 1);
      const link = new URL(href, "http://localhost");
      expect(link.pathname).toBe(course.image === "video" ? "/video" : "/image");
      expect([...link.searchParams.keys()]).toEqual(["prompt"]);
      expect(link.searchParams.get("prompt")).toBe(prompt);
      expect(prompt).toMatch(course.steps[i][2]);
      expect(prompt.startsWith(previous)).toBe(true);
      previous = prompt;
    }
    expect(lessonPrompt(course, 0).prompt).toBe(course.steps[0][2]);
    expect(lessonPrompt(course, 25).prompt).toBe(previous);
  });
});
