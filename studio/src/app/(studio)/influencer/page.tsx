import type { Metadata } from "next";
import { InfluencerBuilder } from "@/components/influencer/influencer-builder";

export const metadata: Metadata = { title: "Character builder" };

export default function Page() {
  return <InfluencerBuilder />;
}
