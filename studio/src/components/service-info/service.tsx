import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LaunchHeader } from "@/components/launch/launch";
import base from "@/components/launch/launch.module.css";
import { helpPath } from "@/lib/studio-learning";
import { BRAND } from "@/lib/brand";
import { CostPlanner, NoteMaker } from "./tools";
import css from "./service.module.css";

const sections = {
  about: {
    headline: "A creative studio that runs on your own computer",
    body: `${BRAND.name} builds on Fuobe. Plan a project, work with your own models, edit media and export it from one workspace.`,
    links: [["/gpu", "Choose a GPU"], ["/academy", "Take a lesson"], ["/settings/licences", "Credits and licences"]],
  },
  partners: {
    headline: "Plan your next partnership with a creator",
    body: "Prepare a brief for a collaborator. This installation has no central partnership programme or application inbox.",
    links: [["#prepare", "Write a brief"], ["/community", "Browse community work"], ["/affiliate/terms-of-use-agreement", "Referral policy"]],
  },
  grants: {
    headline: "Plan the support your project needs",
    body: "There is no grant fund attached to this installation. Assemble a proposal for a funding opportunity you have found.",
    links: [["#prepare", "Prepare a proposal"], ["/pricing", "Estimate costs"]],
  },
  team: {
    headline: "Choose a studio setup for your team",
    body: "Choose how colleagues will access the studio, where files will live and which machines can run each job. This page creates no subscriptions.",
    links: [["/enterprise", "Review administration"], ["/pricing", "Plan costs"], ["/trust", "Check privacy"]],
  },
  trust: {
    headline: "Verify where your work goes",
    body: "The operator of this installation controls access, storage and connected services. Review those choices before bringing in private material.",
    links: [["/privacy-policy", "Privacy policy"], ["/cookie-notice", "Browser storage"], ["/terms-of-use-agreement", "Terms of use"], ["/contact", "Prepare a support request"]],
  },
  contact: {
    headline: "Get support",
    body: "For a self-hosted installation, contact its operator. This studio has no central support inbox. Start with a local note you can review before sharing.",
    links: [[helpPath, "Search help"], ["/gpu", "Check your setup"]],
  },
  pricing: {
    headline: "Plan your costs",
    body: "The self-hosted software has no built-in subscription fee. Budget for computing, storage and any providers you choose. Your operator may apply separate limits.",
    links: [["/gpu", "Compare ways to run"], ["/settings#engine", "Review engine options"]],
  },
  enterprise: {
    headline: "Set up your own private workspace for a creative team",
    body: "Plan access and capacity with the operator of your installation. Review available settings before sharing the server.",
    links: [["/settings#security", "Access settings"], ["/settings/workers", "Worker capacity"], ["/settings/runs", "Run history"]],
  },
} as const;

const administration = [
  ["Start with access", "Keep personal installations private. Review sign-in requirements and active sessions. Never give colleagues your owner password.", "/settings#security"],
  ["Choose processing", "Use a machine you control or review the terms of a remote service. Check the destination before transferring project files.", "/gpu"],
  ["Agree on delivery", "Save local copies of approved results. Decide who can distribute a link, when it expires and who will remove it.", "/library"],
];

export function ServiceInfo({ name }: { name: keyof typeof sections }) {
  const item = sections[name];
  const packet = name === "contact" || name === "partners" || name === "grants";
  return <div className={base.page}>
    <LaunchHeader />
    <div role="main" className={css.main} data-topic={name}>
      <section className={css.lead}>
        <h1>{item.headline}</h1>
        <p>{item.body}</p>
        <nav aria-label="Next steps">{item.links.map(([link, label]) => link.startsWith("#") ?
          <a key={link} href={link}>{label} <ArrowUpRight size={15}/></a> :
          <Link key={link} href={link} prefetch={false}>{label} <ArrowUpRight size={15}/></Link>)}</nav>
      </section>
      {packet ? <NoteMaker kind={name}/> : name === "pricing" || name === "team" ? <CostPlanner/> :
        <section className={css.cards}>{administration.map(([title, detail, href]) => <Link key={href} href={href} prefetch={false}>
          <h2>{title} <ArrowUpRight size={17}/></h2><p>{detail}</p>
        </Link>)}</section>}
    </div>
  </div>;
}
