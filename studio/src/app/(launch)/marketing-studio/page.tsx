import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { Showcase } from "@/components/marketing/showcase";

export const metadata = { title: "Marketing templates" };

export default function Page() {
  return <div className={css.page}><LaunchHeader/><Showcase/></div>;
}
