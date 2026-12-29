// Adapted from OpenHiggsfield for this studio (Apache-2.0). See CREDITS.md.
import { RUNTIME, type FileSpec } from "./model-runtime.js";

// Apache-2.0. The Hub's LFS digests cover the file contents, not the pointer files.
const root = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/";
// The mixed float16 graph can return non-finite samples for some English voices.
const weights = { url: root + "onnx/model_quantized.onnx", size: 92361116, sha256: "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478" };
export const kokoro = { name: "Kokoro", files: { wasm: weights } };
const voice = (id: string, sha256: string): FileSpec => ({ url: root + "voices/" + id + ".bin", size: 522240, sha256 });
export const voices = {
  af_heart: voice("af_heart", "d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b"),
  af_bella: voice("af_bella", "f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b"),
  am_michael: voice("am_michael", "1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1"),
  am_adam: voice("am_adam", "162b035ed91cfc48b6046982184c645f72edcdd1b82843347f605d7bf7b15716"),
};
// CMUdict, BSD-like. Only the word list is used.
export const dictionary = {
  url: "https://cdn.jsdelivr.net/gh/cmusphinx/cmudict@74790861f652b15e4ac49015a90074ad62a27690/cmudict.dict",
  size: 3618488,
  sha256: "81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22",
};

export type Voice = keyof typeof voices;
export const filename = (file: FileSpec) => file.url.split("/").pop()!;
export const speechFiles = (id: Voice) => [weights, voices[id], dictionary, RUNTIME.lib, RUNTIME.wasm];

export function planSpeechFiles(id: Voice, localFiles: Pick<File, "name" | "size">[]) {
  const required = speechFiles(id);
  const supported = [...required, ...Object.values(voices)];
  const names = new Set<string>();
  for (const file of localFiles) {
    const spec = supported.find((candidate) => filename(candidate) === file.name);
    if (!spec) return { error: `Unsupported voice file “${file.name}”. Choose files from the list above.` };
    if (names.has(file.name)) return { error: `Choose only one copy of ${file.name}.` };
    if (file.size !== spec.size) return { error: `Could not verify the size of ${file.name}. Select the original file.` };
    names.add(file.name);
  }
  const missing = required.filter((file) => !names.has(filename(file)));
  return { missing, bytes: missing.reduce((sum, file) => sum + file.size, 0) };
}
