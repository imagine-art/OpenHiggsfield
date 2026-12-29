// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getState, resetStore } from "../../core/store.ts";
import module from "./index.tsx";

beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const type = () => fireEvent.change(screen.getByLabelText("ImagineArt API key"), { target: { value: "test-key-123" } });

test("spends nothing until the person confirms, then saves the video on the shot", async () => {
  const fetch = vi.fn(async (url: string) =>
    url.endsWith("start") ? new Response('{"id":"job1"}') : url.includes("status") ? new Response('{"status":"completed"}') : new Response("video"),
  );
  vi.stubGlobal("fetch", fetch);
  const confirm = vi.fn(() => false);
  vi.stubGlobal("confirm", confirm);
  render(<module.Component />);
  type();
  fireEvent.click(screen.getByText("Generate video (uses credits)"));
  expect(fetch).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByText("Generate video (uses credits)"));
  await waitFor(() => expect(getState().project.shots[0]!.videoId).toMatch(/^asset_/));
  expect(Object.values(localStorage)).not.toContain("test-key-123");
  expect(JSON.stringify(getState().project)).not.toContain("test-key-123");
});
