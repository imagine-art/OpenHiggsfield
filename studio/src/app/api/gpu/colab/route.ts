import { readFile } from "node:fs/promises";
import path from "node:path";

/** Serve the notebook from this checkout, including on forks without a public GitHub URL. */
export async function GET() {
  const file = await readFile(path.join(process.cwd(), "notebooks/OpenHiggsfield-Colab.ipynb"));
  return new Response(file, {
    headers: {
      "Content-Type": "application/x-ipynb+json",
      "Content-Disposition": 'attachment; filename="OpenHiggsfield-Colab.ipynb"',
    },
  });
}
