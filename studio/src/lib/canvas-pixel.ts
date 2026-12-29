import type { CanvasGraph, CanvasNodeData } from "@/lib/catalog/canvas";

export function pixelInput(graph: CanvasGraph, id: string, data: CanvasNodeData) {
  const source = graph.edges.find(e => e.target === id && e.targetHandle === "prompt")?.source;
  const caption = ((source ? graph.nodes.find(n => n.id === source)?.data.text : data.prompt) ?? "").trim();
  const seed = data.params?.seed ?? 42;
  // Include the model version, so future weight changes won't silently reuse old results.
  const signature = JSON.stringify(["L-P1", seed, caption]);
  const result = signature === data.pixelSignature && data.url?.startsWith("/api/files/") ? data.url : null;
  return { source, caption, seed, signature, result };
}
