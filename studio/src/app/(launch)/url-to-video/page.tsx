import { CampaignIntro } from "@/components/launch/film-campaign";
import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";

export const metadata = { title: "Product link to video" };

export default function Page() {
  return <div className={css.page}><LaunchHeader/><CampaignIntro mode="product"/></div>;
}
