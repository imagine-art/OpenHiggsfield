import type { Metadata } from "next";
import { CanvasGuide } from "@/components/canvas/canvas-guide";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "A first project in Canvas",
  description: "Build a film from connected steps, adjust one part at a time and invite people to edit a working copy.",
};

export default function CanvasIntroPage() {
  return <PageShell wide><CanvasGuide /></PageShell>;
}
