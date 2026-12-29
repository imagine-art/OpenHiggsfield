import Workspace from "@/app/(studio)/video/page";
import styles from "../workspace.module.css";

export { metadata } from "@/app/(studio)/video/page";

export default function Page() {
  return <div className={styles.video}><Workspace /></div>;
}
