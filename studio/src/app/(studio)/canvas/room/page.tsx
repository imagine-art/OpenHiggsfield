import type { Metadata } from "next";
import { CanvasRoom } from "@/components/canvas/room";

export const metadata: Metadata = { title: "Canvas room", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function RoomPage() {
  return <CanvasRoom />;
}
