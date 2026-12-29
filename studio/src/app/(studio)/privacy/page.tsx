import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy", description: "Where this installation stores your files and how to remove them." };

export default function Page() {
  return (
    <LegalPage title="Privacy" lead={`How ${BRAND.name} handles your files depends on where you run the studio and which services you choose.`} updated="29 December 2026">
      <LegalSection title="What we keep">
        <p>The machine running the studio stores project records, prompts, uploads and generated files. If you register an account, the server also stores your email address, account information and a password hash.</p>
      </LegalSection>
      <LegalSection title="How long we keep it">
        <p>On installations with public accounts, the scheduled cleanup removes account uploads after 14 days and runs and their files after 30 days. This cleanup excludes the studio owner. The operator may apply other limits or backups. Download anything you need to keep.</p>
      </LegalSection>
      <LegalSection title="Who can see it">
        <p>The people operating the server can access its stored data. Anyone with a working share link can see what that link shares. Revoking a link cannot erase someone else’s downloaded copy.</p>
        <p>When you choose a provider, its service can receive the instructions and files needed for that task. Review the provider’s privacy and retention terms before sending anything sensitive.</p>
      </LegalSection>
      <LegalSection title="Your GPU">
        <p>Open models run on the engine you connect. If that engine runs on a different computer, inputs travel to it. A Google Colab task transfers any material you send to the notebook. Check <Link href="/gpu">where the work runs</Link> before starting.</p>
      </LegalSection>
      <LegalSection title="Cookies">
        <p>The studio uses session cookies for sign-in. Your browser also keeps preferences and some drafts. See <Link href="/cookie-notice">browser storage</Link> for details.</p>
      </LegalSection>
      <LegalSection title="Deleting your account">
        <p>For a registered account, use Delete account in <Link href="/settings">Settings</Link> to remove your account and associated studio files. Contact the operator about backups. For a personal installation, manage files in <Link href="/library">Library</Link> and review saved project copies separately.</p>
      </LegalSection>
      <LegalSection title="Open source">
        <p>Check the code and configuration of the version you are running. See <Link href="/settings/licences">acknowledgements and licences</Link> for package information.</p>
      </LegalSection>
    </LegalPage>
  );
}
