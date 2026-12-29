// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { sampleProject } from "../../core/model.ts";
import { getState, resetStore } from "../../core/store.ts";
import { checkContinuity } from "./check.ts";
import module from "./index.tsx";

beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(cleanup);

test("catches a wardrobe colour change and a repeated setup", () => {
  const project = sampleProject();
  project.shots[0]!.action = "She zips her red field jacket.";
  Object.assign(project.shots[1]!, { framing: "wide", move: "tracking" });
  const messages = checkContinuity(project).map((i) => i.message);
  expect(messages).toContain("Shot 1: The action says red jacket, but the wardrobe says orange jacket.");
  expect(messages.some((m) => m.startsWith("Shot 2: same framing"))).toBe(true);
});

test("opens the shot with the problem", () => {
  render(<module.Component />);
  fireEvent.click(screen.getAllByText("Open shot").at(-1)!);
  expect(getState().selectedId).toBe(getState().project.shots[2]!.id);
});
