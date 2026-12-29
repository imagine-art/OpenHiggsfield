import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { ShortForm } from "@/components/short-form/short-form";

export const metadata = { title: "Film a script" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><ShortForm page="script-to-video" /></main>
    </div>
  );
}
