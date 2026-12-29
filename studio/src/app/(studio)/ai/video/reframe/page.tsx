import Workspace from "@/app/(studio)/reframe/page";
import styles from "../../workspace.module.css";

export { metadata } from "@/app/(studio)/reframe/page";

export default function Page() {
  return <div className={styles.video}><Workspace /></div>;
}
