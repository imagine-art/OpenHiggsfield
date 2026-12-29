import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const metadata = { title: "Browser storage" };

export default function Page() {
  return <LegalPage title="Browser storage" updated="29 December 2026" lead="What this studio stores on your device and how to manage it.">
    <LegalSection title="Sign-in"><p>The studio can set a session cookie after a successful sign-in. It uses that cookie to recognize this browser. Signing out ends the active session here. Review other sessions in Settings.</p></LegalSection>
    <LegalSection title="Returning to a task"><p>When you connect an application, the studio can keep a temporary record of where to return after sign-in.</p></LegalSection>
    <LegalSection title="Device preferences"><p>The browser keeps interface choices, recent tools and bookmarks. These can remain available to another person using the same browser profile.</p></LegalSection>
    <LegalSection title="Drafts and versions"><p>Tools such as the game editor can keep working drafts, including pictures, on this device. Download any project you want to keep before clearing site data.</p></LegalSection>
    <LegalSection title="Clearing data"><p>Use the site data controls in your browser to remove saved cookies and storage for this installation. Server files and external services have their own controls.</p></LegalSection>
    <LegalSection title="More information"><p><Link href="/privacy-policy">Read the privacy policy</Link></p></LegalSection>
  </LegalPage>;
}
