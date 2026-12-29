import { nodeLabel } from "@/lib/catalog/canvas";
import type { CanvasPage } from "@/lib/catalog/canvas-board";

export type CanvasMatch = { pageId: string; id: string; pageName: string; title: string; detail: string };
export const MATCH_LIMIT = 60;

/** Only index visible board content. URLs, file handles and private generation metadata stay out. */
export function findOnCanvas(pages: CanvasPage[], active: string, query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const results: CanvasMatch[] = [];
  let count = 0;
  const first = [...pages.filter(p => p.id === active), ...pages.filter(p => p.id !== active)];
  for (const page of first) {
    const add = (id: string, title: string, ...parts: (string | undefined)[]) => {
      const detail = parts.filter(Boolean).join(" · ");
      const text = [page.name, title, detail].join(" ").toLowerCase();
      if (!terms.every(term => text.includes(term))) return;
      count++;
      if (results.length >= MATCH_LIMIT) return;
      const match = terms.map(term => detail.toLowerCase().indexOf(term)).find(index => index >= 0) ?? 0;
      const start = Math.max(0, match - 24);
      results.push({ pageId: page.id, pageName: page.name, id, title, detail: (start ? "…" : "") + detail.slice(start, start + 120) });
    };
    for (const n of page.graph.nodes) {
      const d = n.data;
      add(n.id, nodeLabel(n), d.text, d.prompt, d.columns?.join(" "), d.rows?.map(r => r.join(" ")).join(" · "), ...Object.values(d.kinetic?.fields ?? {}));
    }
    for (const g of page.graph.groups ?? []) add(g.id, g.title, "Group");
    for (const s of page.graph.shapes ?? []) if (s.kind === "text") add(s.id, "Text", s.text);
    for (const c of page.graph.comments ?? []) add(c.id, c.resolved ? "Resolved comment" : "Comment", c.text, ...c.replies?.map(r => r.text) ?? []);
  }
  return { results, count };
}
