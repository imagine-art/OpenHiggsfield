import { encode, paletteFile, pixels, sample, spriteModel, steps, vocabFile } from "@/lib/pixel-art";
import { fetchVerified, withModel } from "@/components/audio-tools/voice/model-runtime.js";

function progress(fraction: number, label: string) {
  self.postMessage({ fraction, label });
}

self.onmessage = async ({ data }: MessageEvent<{ caption: string; seed: number; files: File[] }>) => {
  try {
    const { caption, seed, files } = data;
    const vocab = await fetchVerified(vocabFile, "the word list", progress, files);
    const ids = encode(caption, JSON.parse(new TextDecoder().decode(vocab)));
    const palette = await fetchVerified(paletteFile, "the palette", progress, files);
    const rgba = await withModel(spriteModel, async ({ ort, session }) => {
      const cap_ids = new ort.Tensor("int64", ids, [2, 12]);
      try {
        const result = await sample(seed, async (noise, time, i) => {
          progress(i / steps, `Drawing · ${i + 1} of ${steps}`);
          const z = new ort.Tensor("float32", noise, [2, 4, 16, 16]);
          const t = new ort.Tensor("float32", new Float32Array([time, time]), [2]);
          try {
            const prediction = await session.run({ z, t, cap_ids });
            try {
              return prediction[session.outputNames[0]].data.slice();
            } finally {
              Object.values(prediction).forEach((tensor) => tensor.dispose());
            }
          } finally {
            z.dispose();
            t.dispose();
          }
        });
        return pixels(result, new Uint8Array(palette));
      } finally {
        cap_ids.dispose();
      }
    }, progress, files);
    self.postMessage({ rgba });
  } catch (e) {
    const msg = e instanceof Error && /^(Use |Could not |Try |The (image|model))/.test(e.message)
      ? e.message : "Could not draw this sprite. Use a current browser with WebAssembly and try again.";
    self.postMessage({ error: msg });
  }
};
