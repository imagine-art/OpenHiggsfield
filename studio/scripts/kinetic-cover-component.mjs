// Compile the same development entry for an isolated browser document. The production route must remain unavailable.
import { createRequire } from "node:module";
import { resolve } from "node:path";

export async function coverComponent() {
  const project = createRequire(import.meta.url);
  const tooling = createRequire(project.resolve("vitest/package.json"));
  const { build } = await import(tooling.resolve("vite"));
  const entry = resolve("scripts/__kinetic-review.tsx");
  const result = await build({
    configFile: false, envFile: false, publicDir: false, logLevel: "error",
    resolve: { alias: { "@": resolve("src") } },
    define: { "process.env.NEXT_PUBLIC_STUDIO_ART": '"1"', "process.env.NODE_ENV": '"production"' },
    plugins: [{
      name: "cover-component-review",
      resolveId(id) { if (id === entry) return id; },
      load(id) {
        if (id === entry) return `
          import { createRoot } from "react-dom/client";
          import { KineticCovers } from "@/app/dev/kinetic-covers/covers";
          createRoot(document.getElementById("app")).render(<KineticCovers />);
        `;
      },
    }],
    build: {
      target: "esnext", write: false, minify: false,
      lib: { entry, formats: ["iife"], name: "KineticReview" },
    },
  });
  const parts = (Array.isArray(result) ? result : [result]).flatMap(build => build.output).filter(item => item.type === "chunk");
  if (parts.length !== 1) throw new Error("Expected one self-contained client bundle");
  return parts[0].code;
}
