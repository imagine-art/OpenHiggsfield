// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { newShot } from "../../core/model.ts";
import { getState, resetStore } from "../../core/store.ts";
import module from "./index.tsx";
import { saveTake, takesOf, useTake } from "./takes.ts";

beforeEach(() => { localStorage.clear(); resetStore(); HTMLCanvasElement.prototype.getContext = () => null; });
afterEach(cleanup);

test("switching takes keeps the setup being replaced", () => {
  const first = saveTake(newShot({ move: "push-in" }));
  const edited = { ...first, move: "orbit" as const };
  const back = useTake(edited, takesOf(first)[0]!.id);
  expect(back.move).toBe("push-in");
  expect(takesOf(back).map((t) => t.move)).toEqual(["push-in", "orbit"]);
  expect(saveTake(back)).toBe(back);
});

test("tries a second take without touching other shots", () => {
  render(<module.Component />);
  const others = getState().project.shots.slice(1);
  fireEvent.click(screen.getByText("Save as take"));
  fireEvent.change(screen.getByLabelText("Move"), { target: { value: "orbit" } });
  fireEvent.click(screen.getByLabelText("Use Take 1"));
  expect(getState().project.shots[0]!.move).toBe("tracking");
  expect(screen.getByText(/^Take 2:/, { selector: "figcaption" }).textContent).toContain("orbit");
  expect(getState().project.shots.slice(1)).toEqual(others);
});
