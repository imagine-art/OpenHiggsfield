import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";
import Link from "next/link";
import { Cloud, CodeXml, ImageUp, Palette, Sparkles, Users } from "lucide-react";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { rightsPath } from "@/lib/studio-learning";

export const metadata: Metadata = { title: "Terms", description: "Simple terms for a creative studio." };

export default function Page() {
  return (
    <LegalPage title="Terms" lead="Simple terms for a creative studio." updated="29 December 2026">
      <LegalSection title={`Using ${BRAND.name}`} icon={Sparkles}>
        <p>{BRAND.name} is a free, open-source creative studio. Use the studio responsibly and follow the rules of the installation you access.</p>
      </LegalSection>
      <LegalSection title="What you upload" icon={ImageUp}>
        <p>Upload things you own or have permission to use.</p>
      </LegalSection>
      <LegalSection title="What you make" icon={Palette}>
        <p>
          Check your rights to the inputs, the licence of the model and the terms of each service you use. Ownership and commercial permissions can vary. Use the <Link href={rightsPath}>rights checklist</Link> before publishing.
        </p>
      </LegalSection>
      <LegalSection title="Fair use" icon={Users}>
        <p>Operators can set storage limits and restrict access to shared resources. Check usage limits and charges with your operator and providers before running a job.</p>
      </LegalSection>
      <LegalSection title="The service" icon={Cloud}>
        <p>
          {BRAND.name} keeps getting better, so features may change. It&apos;s offered as it is, and <Link href="/privacy">Privacy</Link> explains how long
          your files are kept.
        </p>
      </LegalSection>
      <LegalSection title="The code" icon={CodeXml}>
        <p>
          {BRAND.name} uses Apache-2.0 for new code and MIT for the original studio. See <Link href="/settings/licences">acknowledgements and licences</Link> for third-party components.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
