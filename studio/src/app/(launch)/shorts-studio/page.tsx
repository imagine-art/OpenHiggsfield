import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import { ShortForm } from "@/components/short-form/short-form";

export const metadata = { title: "Short video looks" };

export default function Page() {
  return (
    <div className={css.page}>
      <LaunchHeader />
      <main><ShortForm page="shorts-studio" /></main>
    </div>
  );
}
