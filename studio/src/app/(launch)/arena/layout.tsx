import type { ReactNode } from "react";
import { ResultsProvider } from "@/components/arena/review";
import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";

export default function Layout({ children }: { children: ReactNode }) {
  return <div className={css.page}><LaunchHeader/><ResultsProvider>{children}</ResultsProvider></div>;
}
