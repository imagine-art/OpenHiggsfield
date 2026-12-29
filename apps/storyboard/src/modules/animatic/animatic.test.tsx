// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import module from "./index.tsx";
import { positionAt, recordingType } from "./timeline.ts";

afterEach(cleanup);

test("maps time to a shot", () => {
  expect(positionAt([4, 3], 0)).toEqual({ index: 0, progress: 0, local: 0 });
  expect(positionAt([4, 3], 5.5)).toEqual({ index: 1, progress: 0.5, local: 1.5 });
  expect(positionAt([4, 3], 7)).toBeNull();
});

test("picks a format the browser can record", () => {
  expect(recordingType((t) => t === "video/mp4")).toEqual({ type: "video/mp4", extension: "mp4" });
  expect(recordingType(() => false)).toBeNull();
});

test("shows the length and disables export without a recorder", () => {
  render(<module.Component />);
  expect(screen.getByText("Play 10 s")).toBeTruthy();
  expect((screen.getByText("Export video") as HTMLButtonElement).disabled).toBe(true);
});
