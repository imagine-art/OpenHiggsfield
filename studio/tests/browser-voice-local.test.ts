import { afterEach, describe, expect, it, vi } from "vitest";
import { speak } from "@/components/audio-tools/voice/client";
import { filename, planSpeechFiles, speechFiles } from "@/components/audio-tools/voice/files";
import { fetchVerified } from "@/components/audio-tools/voice/model-runtime";

const files = speechFiles("af_heart").map((spec) => ({ name: filename(spec), size: spec.size }));
const fixture = {
  url: "https://example.invalid/model.onnx",
  size: 3,
  sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Kokoro files from this computer", () => {
  it("calculates just the missing downloads for each voice", () => {
    expect(speechFiles("af_heart")[0]).toMatchObject({
      url: expect.stringMatching(/\/onnx\/model_quantized\.onnx$/),
      size: 92361116,
      sha256: "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478",
    });
    expect(planSpeechFiles("af_heart", []).bytes).toBe(123401490);
    const partial = planSpeechFiles("af_heart", files.slice(0, 2));
    expect(partial.bytes).toBe(30518134);
    expect(partial.missing?.every((file) => new URL(file.url).host === "cdn.jsdelivr.net")).toBe(true);
    expect(planSpeechFiles("af_heart", files)).toEqual({ missing: [], bytes: 0 });
    expect(planSpeechFiles("am_adam", files).missing?.map(filename)).toEqual(["am_adam.bin"]);
  });

  it("rejects duplicates, partial files and unexpected names before download consent", () => {
    expect(planSpeechFiles("af_heart", [...files, files[0]!]).error).toMatch(/one copy/);
    expect(planSpeechFiles("af_heart", [{ ...files[0]!, size: 1 }]).error).toMatch(/size/);
    expect(planSpeechFiles("af_heart", [{ name: "anything.bin", size: 3 }]).error).toMatch(/Unsupported/);
  });

  it("checks selected bytes without creating a second copy or falling back to a download", async () => {
    const open = vi.fn();
    const fetch = vi.fn();
    vi.stubGlobal("caches", { open });
    vi.stubGlobal("fetch", fetch);
    const check = (text: string) => fetchVerified(fixture, "model", vi.fn(), [new File([text], "model.onnx")]);
    expect(new TextDecoder().decode(await check("abc"))).toBe("abc");
    await expect(check("xyz")).rejects.toThrow(/Could not verify model.onnx/);
    await expect(check("ab")).rejects.toThrow(/Could not verify model.onnx/);
    expect(fetch).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("reuses a worker only while the same local files are selected", async () => {
    vi.useFakeTimers();
    const terminate = vi.fn();
    const posts: File[][] = [];
    vi.stubGlobal("Worker", class {
      terminate = terminate;
      onmessage!: (reply: { data: { blob: Blob } }) => void;
      postMessage({ localFiles }: { localFiles: File[] }) {
        posts.push(localFiles);
        this.onmessage({ data: { blob: new Blob(["voice"]) } });
      }
    });
    const first = [new File(["abc"], "model.onnx")];
    const second = [new File(["xyz"], "model.onnx")];
    const say = (localFiles: File[]) => speak({ agreed: true, text: "Hello", voice: "af_heart", speed: 1, localFiles });
    await say(first);
    await say(first);
    expect(terminate).not.toHaveBeenCalled();
    await say(second);
    expect(terminate).toHaveBeenCalledOnce();
    expect(posts).toEqual([first, first, second]);
    vi.runAllTimers();
    expect(terminate).toHaveBeenCalledTimes(2);
  });
});
