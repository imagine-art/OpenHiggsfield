// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { getState, resetStore } from "../../core/store.ts";
import { breakdown } from "./breakdown.ts";
import module from "./index.tsx";

beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(cleanup);

test("splits sentences and guesses the camera", () => {
  const cast = [{ id: "c1", name: "Mara", description: "", wardrobe: "" }];
  const shots = breakdown("Mara walks along the beach. She looks up!\nThe radio dial lights up.", cast);
  expect(shots.map((s) => [s.framing, s.move])).toEqual([["wide", "tracking"], ["close-up", "push-in"], ["insert", "static"]]);
  expect(shots.map((s) => s.characterIds)).toEqual([["c1"], [], []]);
  expect(breakdown("  ...  ")).toEqual([]);
});

test("appends the shots to the storyboard", () => {
  render(<module.Component />);
  fireEvent.change(screen.getByLabelText("Scene"), { target: { value: "A door opens. Nobody is there." } });
  fireEvent.click(screen.getByText("Add to storyboard"));
  expect(getState().project.shots).toHaveLength(5);
});
