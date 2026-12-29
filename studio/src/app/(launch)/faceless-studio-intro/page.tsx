import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { ShortForm } from "@/components/short-form/short-form";

export const metadata = { title: "Make a narrated series" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><ShortForm page="faceless-studio-intro" /></main>
    </div>
  );
}
