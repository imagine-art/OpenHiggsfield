// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { getState, resetStore } from "../../core/store.ts";
import module from "./index.tsx";

beforeEach(() => { localStorage.clear(); resetStore(); HTMLCanvasElement.prototype.getContext = () => null; });
afterEach(cleanup);

test("saves a camera setup and reuses it on every shot", () => {
  render(<module.Component />);
  fireEvent.change(screen.getByLabelText("Move"), { target: { value: "orbit" } });
  fireEvent.change(screen.getByLabelText("New preset name"), { target: { value: "Mine" } });
  fireEvent.click(screen.getByText("Save this camera setup"));
  fireEvent.click(screen.getByLabelText("Use Slow reveal"));
  expect(getState().project.shots[0]!.move).toBe("pull-out");
  fireEvent.click(screen.getByLabelText("Use Mine on all shots"));
  expect(getState().project.shots.map((s) => s.move)).toEqual(["orbit", "orbit", "orbit"]);
  fireEvent.click(screen.getByLabelText("Delete Mine"));
  expect(screen.queryByLabelText("Use Mine")).toBeNull();
});
