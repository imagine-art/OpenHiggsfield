import Workspace from "@/app/(studio)/video-edit/page";
import styles from "../../workspace.module.css";

export { metadata } from "@/app/(studio)/video-edit/page";

export default function Page() {
  return <div className={styles.video}><Workspace /></div>;
}
