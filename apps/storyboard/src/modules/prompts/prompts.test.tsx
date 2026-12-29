// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { sampleProject } from "../../core/model.ts";
import module from "./index.tsx";
import { buildPrompt, toCsv, toMarkdown } from "./prompts.ts";

afterEach(cleanup);

test("a prompt carries action, character, camera and look", () => {
  const project = sampleProject();
  expect(buildPrompt(project, project.shots[1]!)).toBe(
    "Close-up shot. She stops and looks up as the static breaks. The engineer, Field engineer in her thirties, wearing Orange field jacket. Camera: push in toward the subject. Blue evening light on a black sand beach.",
  );
  expect(toMarkdown(project)).toContain("## 03 Insert (3 s)");
});

test("csv quotes text and defuses formulas", () => {
  const project = sampleProject();
  project.shots[0]!.title = '=HYPERLINK("x")';
  expect(toCsv(project)).toContain(`"'=HYPERLINK(""x"")"`);
});

test("lists one prompt per shot", () => {
  render(<module.Component />);
  expect(screen.getAllByText("Copy")).toHaveLength(3);
});
