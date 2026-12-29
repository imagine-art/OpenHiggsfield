import type { Metadata } from "next";
import { Studio } from "@/components/studio/studio";
import { exampleRow } from "@/lib/examples/catalog";
import { localVideo } from "@/lib/self-hosted-studios";

export const metadata: Metadata = { title: "Create video" };

export default function Page() {
  return <Studio config={localVideo} examples={exampleRow("studio:video")} />;
}
