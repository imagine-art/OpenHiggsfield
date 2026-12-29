import type { Metadata } from "next";
import { CampaignStudio } from "@/components/ads/campaign-studio";

export const metadata: Metadata = { title: "Campaign" };

export default function Page() {
  return <CampaignStudio />;
}
