import { describe, expect, it } from "vitest";
import { joinSamples, localAudioPath, parseJoinDraft, readRecording } from "@/components/audio-tools/join-local";
import { encodeWav } from "@/lib/av/split";

describe("Audio joins in the browser", () => {
  it("reads streamed files without trusting a declared transfer size", async () => {
    const response = (length?: number) => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(Uint8Array.of(1, 2));
        controller.enqueue(Uint8Array.of(3, 4));
        controller.close();
      },
    }), { headers: length ? { "Content-Length": String(length) } : {} });
    expect(new Uint8Array(await readRecording(response(), 1, 4))).toEqual(Uint8Array.of(1, 2, 3, 4));
    await expect(readRecording(response(1), 2, 3)).rejects.toThrow("Add clip 2");
    await expect(readRecording(response(10), 3, 4)).rejects.toThrow("Add clip 3");
    await expect(readRecording(new Response(""), 4)).rejects.toThrow("empty");
    await expect(readRecording(new Response(null, { status: 404 }), 5)).rejects.toThrow("unavailable");
  });
  const a = Float32Array.of(0, 0.25, 0.5, 1, 1, 1);
  const b = Float32Array.of(0, 0, 0, -0.5, -0.25, 0);
  it("concatenates at exact sample boundaries and duplicates a mono source to stereo", () => {
    const { output } = joinSamples([[a], [a, b]], 10, 0, "linear");
    expect(Array.from(output[0])).toEqual([...a, ...a]);
    expect(Array.from(output[1])).toEqual([...a, ...b]);
    const bytes = encodeWav(output, 10);
    const view = new DataView(bytes.buffer);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(40, true)).toBe(48);
    expect(view.getInt16(44 + 9 * 4 + 2, true)).toBe(-16384);
  });
  it("fades to the next recording without altering the input buffers or the order", () => {
    const { output, reduced } = joinSamples([[a], [b]], 10, 0.3, "linear");
    expect(Array.from(output[0])).toEqual([0, 0.25, 0.5, 1, 0.5, 0, -0.5, -0.25, 0]);
    expect(reduced).toBe(false);
    expect(a[4]).toBe(1);
  });
  it("protects correlated recordings from clipping across an equal-power seam", () => {
    const constant = Float32Array.from(a, () => 1);
    const { output, reduced } = joinSamples([[constant], [constant]], 10, 0.3, "equal-power");
    expect(reduced).toBe(true);
    expect(Math.max(...output[0])).toBeCloseTo(1);
    expect(output[0][0]).toBeCloseTo(Math.SQRT1_2);
  });
  it("rejects invalid channels, impossible overlaps, oversized outputs and unsupported rates", () => {
    expect(() => joinSamples([[a], [b, b, b]], 10, 0, "linear")).toThrow(/mono/);
    expect(() => joinSamples([[a], [b]], 10, 1, "linear")).toThrow();
    expect(() => joinSamples([[a], [new Float32Array(190)]], 1, 0, "linear")).toThrow(/longer/);
    expect(() => joinSamples([[a], [b]], 0, 0, "linear")).toThrow();
  });
  it("restores the ordered local files and never loads remote or malformed references from drafts", () => {
    const valid = { clips: [{ ref: "/api/files/uploads/voice.wav", name: "Voice" }], seconds: 0.2, curve: "linear" };
    expect(parseJoinDraft(valid)).toEqual(valid);
    for (const ref of ["https://example.org/voice.wav", "/api/files/../private", "/api/files/user/audio?query=x", "blob:local", null]) {
      expect(localAudioPath(ref)).toBe(false);
      expect(parseJoinDraft({ ...valid, clips: [{ ref }] })).toBeNull();
    }
    expect(parseJoinDraft({ ...valid, seconds: -1 })).toBeNull();
  });
});
