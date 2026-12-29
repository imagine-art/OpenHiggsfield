import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import Link from "next/link";
import css from "@/components/learning/lessons.module.css";

export const metadata = { title: "Ownership and commercial use" };

export default function Page() {
  return <div className={base.page}>
    <LaunchHeader />
    <main className={css.rights}><article>
      <h1>What rights do I have in my work, and can I use it commercially?</h1>
      <p>Saving or exporting a result doesn’t establish who owns it. This studio is a tool you run yourself. It supplies no blanket commercial clearance. Review your inputs, the model, any provider and the rules where you intend to publish.</p>
      <h2>What did you bring into the project?</h2>
      <p>List the photographs, clips, typefaces, voices, music, logos and other material involved. Keep the permissions and releases you have. Check that they cover your planned use, including paid campaigns and distribution to clients.</p>
      <h2>Which model and service did you use?</h2>
      <p>Open the result in <Link href="/library">Library</Link> to identify the model, then review its licence and the terms of the provider used for the run. Save those terms with the project. A local run still uses model weights with their own licence.</p>
      <h2>What work did you create yourself?</h2>
      <p>Keep drafts and edit history documenting your decisions. Rules on copyright depend on the country and the human contribution. For US guidance, read the <a href="https://www.copyright.gov/newsnet/2025/1060.html" target="_blank" rel="noreferrer">Copyright Office’s report on AI outputs</a>. For a consequential release, consult a qualified adviser in your jurisdiction.</p>
      <h2>Before you deliver</h2>
      <p>Review the final work for recognizable people, protected material and misleading claims. Resolve any unclear rights before publishing.</p>
      <Link className={css.action} href="/creator-hub/help-center">Back to help</Link>
    </article></main>
  </div>;
}
