import type { Metadata } from "next";
import { EditingRoom } from "@/components/editing-room/editing-room";

export const metadata: Metadata = { title: "Editing Room" };

export default function Page() {
  return <EditingRoom />;
}
