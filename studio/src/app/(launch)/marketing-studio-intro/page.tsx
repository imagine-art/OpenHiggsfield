import { CampaignIntro } from "@/components/launch/film-campaign";
import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";

export const metadata = { title: "Product marketing studio" };

export default function Page() {
  return <div className={css.page}><LaunchHeader/><CampaignIntro mode="studio"/></div>;
}
