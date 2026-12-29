import type { Metadata } from "next";
import { Studio } from "@/components/studio/studio";
import { exampleRow } from "@/lib/examples/catalog";
import { localEdit } from "@/lib/self-hosted-studios";

export const metadata: Metadata = { title: "Edit image" };

export default function Page() {
  return <Studio config={localEdit} examples={exampleRow("studio:edit")} />;
}
