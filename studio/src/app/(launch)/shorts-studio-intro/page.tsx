import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { ShortForm } from "@/components/short-form/short-form";

export const metadata = { title: "Restyle a short video" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><ShortForm page="shorts-studio-intro" /></main>
    </div>
  );
}
