import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const metadata = { title: "Referral agreement" };

export default function Page() {
  return <LegalPage title="Referral agreement" updated="29 December 2026" lead="What happens when someone follows a link to your studio.">
    <LegalSection title="Programme status"><p>This studio has no built-in affiliate programme. A shared project or invitation creates no referral relationship.</p></LegalSection>
    <LegalSection title="Links"><p>A share link opens the work selected by its creator. It carries no promise of a payment, credit or discount.</p></LegalSection>
    <LegalSection title="Independent arrangements"><p>If a third party invites you to a programme, ask that party for its terms, contact details and payment rules. The studio cannot confirm external arrangements.</p></LegalSection>
    <LegalSection title="Your material"><p>Before sharing a campaign, check permission for the inputs and outputs. Decide with collaborators how to handle review, attribution and withdrawal.</p></LegalSection>
    <LegalSection title="Questions"><p>Prepare a note for the operator if you need to ask about a specific link. Keep private URLs and sign-in details out of that note.</p></LegalSection>
    <LegalSection title="More information"><p><Link href="/contact">Prepare a note</Link></p></LegalSection>
  </LegalPage>;
}
