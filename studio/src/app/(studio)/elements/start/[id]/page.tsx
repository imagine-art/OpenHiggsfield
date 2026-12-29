import { Suspense } from "react";
import { redirect } from "next/navigation";
import { designLink, ELEMENT_DESIGNS, elementDesign } from "@/lib/element-designs";
import type { Metadata } from "next";
import { starterMetadata, starterParams, StarterRoute } from "@/components/starters/starter-route";

export function generateStaticParams() {
  return [...starterParams("elements"), ...ELEMENT_DESIGNS.map(({ id }) => ({ id }))];
}

export async function generateMetadata({ params }: PageProps<"/elements/start/[id]">): Promise<Metadata> {
  const design = elementDesign((await params).id);
  if (design) return { title: design.name, description: design.description };
  return starterMetadata("elements", params);
}

async function Selection({ params }: Pick<PageProps<"/elements/start/[id]">, "params">) {
  const design = elementDesign((await params).id);
  if (design) redirect(designLink(design));
  return <StarterRoute surface="elements" params={params} />;
}

export default function Page({ params }: PageProps<"/elements/start/[id]">) {
  return <Suspense fallback={null}><Selection params={params} /></Suspense>;
}
