import { FilmBrief } from "@/components/launch/film-brief";
import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";

export const metadata = { title: "Film portrait", description: "Choose the light and shape of a film still. Bring a picture or start with a shot description." };

export default function Page() {
  return <div className={css.page}><LaunchHeader/><FilmBrief/></div>;
}
