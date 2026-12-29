import Workspace from "@/app/(studio)/image/page";
import styles from "../workspace.module.css";

export { metadata } from "@/app/(studio)/image/page";

export default function Page() {
  return <div className={styles.image}><Workspace /></div>;
}
