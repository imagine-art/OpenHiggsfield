import type { Metadata } from "next";
import { PixelStudio } from "@/components/studio/pixel-studio";

export const metadata: Metadata = { title: "Pixel art" };
export default function Page() { return <PixelStudio />; }
