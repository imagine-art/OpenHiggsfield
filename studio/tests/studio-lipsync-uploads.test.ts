import { afterEach, describe, expect, it, vi } from "vitest";
import { fileToSlot, type SlotValue } from "@/components/studio/media-slot";
import { postFileWithProgress } from "@/lib/upload";
import { uploads } from "@/lib/upload-progress";
import { replaceAttachment } from "@/lib/composer";

vi.mock("@/lib/upload", () => ({ postFileWithProgress: vi.fn() }));

const send = vi.mocked(postFileWithProgress);
const original = new File([Uint8Array.of(1, 2)], "Pebble.png", { type: "image/png" });

async function interruptedPortrait() {
  const abort = new AbortController();
  let value: SlotValue | null = null;
  const releases: Array<() => void> = [];
  send.mockRejectedValueOnce(Object.assign(new Error("Storage busy"), { status: 503 }));
  await fileToSlot(original, (v) => {
    value = v;
    if (v?.uploading) releases.push(uploads.show(v.preview));
  }, "image", { signal: abort.signal, keep: true });
  return {
    current: () => value as SlotValue | null,
    abort, release: () => releases.forEach((release) => release()),
  };
}

describe("Composer portrait uploads", () => {
  afterEach(() => vi.clearAllMocks());
  it("retries the selected file under the same attachment id after a transient failure", async () => {
    const tile = await interruptedPortrait();
    const first = tile.current()!;
    const url = "/api/files/uploads/pebble.png";
    send.mockResolvedValueOnce({ kind: "image", url } as Awaited<ReturnType<typeof postFileWithProgress>>);
    const pending = uploads.get(first.preview)!;
    expect(pending.failed).toBeTruthy();
    pending.retry!();
    const second = tile.current()!;
    expect(second.preview).not.toEqual(first.preview);
    expect(uploads.get(first.preview)).toBeUndefined();
    const old = { slots: { image: { ...first, id: "portrait" } }, refs: [] };
    expect(replaceAttachment<SlotValue>(old, "portrait", second)?.slots?.image).toMatchObject({ id: "portrait", uploading: true });
    await vi.waitFor(() => expect(tile.current()?.ref).toBe(url));
    expect(send.mock.calls.map(([file]) => file)).toEqual([original, original]);
    expect(uploads.get(second.preview)).toBeUndefined();
    tile.release();
  });
  it("drops a retry and releases the preview if a failed tile is replaced or unmounted", async () => {
    const tile = await interruptedPortrait();
    const key = tile.current()!.preview;
    const retry = uploads.get(key)!.retry!;
    tile.release();
    tile.abort.abort();
    expect(uploads.get(key)).toBeUndefined();
    retry();
    expect(send).toHaveBeenCalledTimes(1);
  });
});
