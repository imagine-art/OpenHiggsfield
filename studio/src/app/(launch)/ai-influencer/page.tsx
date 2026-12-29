import { Cast } from "@/components/launch/cast";
import { LaunchHeader } from "@/components/launch/launch";
import styles from "@/components/launch/launch.module.css";

export const metadata = { title: "Digital cast" };

export default function Page() {
  return <div className={styles.page}><LaunchHeader /><div role="main"><Cast /></div></div>;
}
