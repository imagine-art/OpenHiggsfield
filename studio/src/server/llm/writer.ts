import "server-only";
import { engineMode, getSetting } from "../settings";
import { tenant } from "../tenant";
import { chatHosted, endpointFor } from "./hosted";

/** Resolve only an explicitly selected model on the owner's registered provider. */
export function selectedWriter() {
  if (tenant() || engineMode() === "open" || getSetting("enhanceProvider") !== "hosted") return null;
  const [provider, id] = getSetting("helperModel").split("|");
  const endpoint = endpointFor(provider);
  const model = endpoint?.provider.models.find(m => m.id === id);
  if (!endpoint || !model || (model.expires && model.expires < new Date().toISOString().slice(0, 10))) return null;
  return { endpoint, model };
}

export async function writeHosted(system: string, user: string, images: { data: Buffer; contentType: string }[] = [], signal?: AbortSignal) {
  const writer = selectedWriter();
  if (!writer) throw new Error("Choose a text provider and connect its key in Settings.");
  const { endpoint, model } = writer;
  if (images.length && !model.vision) throw new Error("Select a text model that accepts pictures.");
  const result = await chatHosted(endpoint, model, {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user, ...(images.length && { images: images.map(i => ({ ...i, data: i.data.toString("base64") })) }) },
    ],
    effort: "low",
    maxTokens: Math.min(model.maxOut, 8192),
    signal,
  });
  if (!result.text.trim() || result.stop !== "end") throw new Error("The text model did not finish its reply.");
  return result.text.trim();
}
