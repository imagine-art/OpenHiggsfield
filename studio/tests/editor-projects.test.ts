import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Editor from "@/components/editor";
import { addClip, newEdit } from "@/components/editor/edit";
import { saveQueue } from "@/components/editor/projects";

const first = { id: "first", revision: 1, name: "Rough cut", updatedAt: 100, cover: null, kind: null };
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("offers both imports and keyboard-accessible recent edit actions on the first screen", () => {
  const client = new QueryClient();
  client.setQueryData(["editor-projects"], { items: [first] });
  const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(Editor, {})));
  for (const label of ["Add files", "Add from Library", "Recent edits", "Open Rough cut", "Rename Rough cut", "Duplicate Rough cut", "Delete Rough cut"]) {
    expect(html).toContain(label);
  }
  expect(html).toContain('href="/editor?id=first"');
  client.clear();
});

it("marks missing sound on the timeline and blocks incomplete exports", () => {
  const client = new QueryClient();
  const assetId = "/api/files/uploads/expired.wav";
  const doc = addClip(newEdit(), { assetId, name: "Voice", kind: "audio", length: 4, full: 4 });
  client.setQueryData(["editor-project", first.id], { ...first, doc, missing: [assetId] });
  const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(Editor, { id: first.id })));
  expect(html).toContain('data-missing="true"');
  expect(html).toContain("Missing file · Voice");
  expect(html).toMatch(/<button[^>]*title="Download MP4 and save to Library"[^>]*disabled/);
  client.clear();
});

it("orders in-flight saves and flushes a final change on page hide", async () => {
  vi.useFakeTimers();
  const replaceState = vi.fn();
  const page = Object.assign(new EventTarget(), { history: { replaceState } });
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", new EventTarget());
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  let finish!: (r: Response) => void;
  fetch.mockReturnValueOnce(new Promise<Response>((resolve) => { finish = resolve; }));
  fetch.mockResolvedValueOnce(Response.json({ ...first, revision: 2 }));
  fetch.mockResolvedValueOnce(Response.json({ ...first, revision: 3 }));
  const status = vi.fn();
  const queue = saveQueue(undefined, status);
  const stop = queue.listen();
  expect(queue.hasPending()).toBe(false);
  queue.change(newEdit("One"));
  expect(queue.hasPending()).toBe(true);
  queue.change(newEdit("Two"));
  await vi.advanceTimersByTimeAsync(600);
  queue.change(newEdit("Three"));
  await vi.advanceTimersByTimeAsync(1000);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[0][1].body).doc.name).toBe("Two");
  expect(queue.hasPending()).toBe(true);
  finish(Response.json(first));
  await vi.advanceTimersByTimeAsync(600);
  expect(replaceState).toHaveBeenCalledWith(null, "", "/editor?id=first");
  expect(fetch.mock.calls[1][0]).toBe("/api/edits/first");
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ revision: 1, doc: newEdit("Three") });
  expect(queue.hasPending()).toBe(false);
  queue.change(newEdit("Four"));
  page.dispatchEvent(new Event("pagehide"));
  expect(fetch.mock.calls[2][1]).toMatchObject({ method: "PATCH", keepalive: true });
  expect(JSON.parse(fetch.mock.calls[2][1].body).revision).toBe(2);
  await vi.runAllTimersAsync();
  expect(status).toHaveBeenLastCalledWith({ label: "Saved" });
  stop();
});

it("stops saving on a conflict and keeps subsequent work for a separate copy", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ error: "Changed" }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ ...first, id: "second" }));
  vi.stubGlobal("fetch", fetch);
  const status = vi.fn();
  const queue = saveQueue(first, status);
  queue.change(newEdit("Mine"));
  await queue.flush();
  expect(status).toHaveBeenLastCalledWith({ label: "Not saved", error: "Changed", conflict: true });
  queue.change(newEdit("More changes"));
  await queue.flush();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(queue.hasPending()).toBe(true);
  await queue.flush(true);
  expect(queue.hasPending()).toBe(false);
  expect(fetch.mock.calls[1][0]).toBe("/api/edits");
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ doc: newEdit("More changes") });
  expect(status).toHaveBeenLastCalledWith({ label: "Saved" });
});
