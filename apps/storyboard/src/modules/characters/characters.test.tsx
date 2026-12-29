// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { sampleProject } from "../../core/model.ts";
import { getState, resetStore } from "../../core/store.ts";
import { removeCharacter, setAppears } from "./edit.ts";
import module from "./index.tsx";

beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(cleanup);

test("casting twice does not duplicate, removing clears every shot", () => {
  const project = sampleProject();
  const all = project.shots.map((s) => s.id);
  const cast = setAppears(setAppears(project, "char_engineer", all, true), "char_engineer", all, true);
  expect(cast.shots.every((s) => s.characterIds.length === 1)).toBe(true);
  expect(removeCharacter(cast, "char_engineer").shots.flatMap((s) => s.characterIds)).toEqual([]);
});

test("edits wardrobe and toggles a shot", () => {
  render(<module.Component />);
  fireEvent.change(screen.getByLabelText("Wardrobe"), { target: { value: "Green parka" } });
  fireEvent.click(screen.getByText("3 Insert"));
  const project = getState().project;
  expect(project.characters[0]!.wardrobe).toBe("Green parka");
  expect(project.shots[2]!.characterIds).toEqual(["char_engineer"]);
});
