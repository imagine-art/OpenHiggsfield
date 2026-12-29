import { coverArt } from "@/lib/cover-art";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const svg = coverArt((await params).file.join("/"));
  if (!svg) return new Response(null, { status: 404 });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
