import type { Metadata } from "next";
import { Studio } from "@/components/studio/studio";
import { exampleRow } from "@/lib/examples/catalog";
import { localInpaint } from "@/lib/self-hosted-studios";

export const metadata: Metadata = { title: "Inpaint" };

export default function Page() {
  return <Studio config={localInpaint} examples={exampleRow("studio:inpaint")} />;
}
