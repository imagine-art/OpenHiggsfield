import { notFound } from "next/navigation";
import { Suspense } from "react";
import { findModelPage, modelPages } from "@/components/launch/model-pages";
import { ModelIntro } from "@/components/launch/model-intro";
import { Tool } from "@/components/launch/tool";
import { toolFor, toolRoutes } from "@/components/launch/tools";

export function generateStaticParams() {
  return [...toolRoutes, ...modelPages.filter(m=>!m.slug.includes("/"))].map(({ slug }) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const tool = toolFor((await params).slug);
  return tool ? { title: tool.title, description: tool.detail } : {title:findModelPage((await params).slug)?.title};
}

async function Screen({ params }: Props) {
  const tool = toolFor((await params).slug);
  const model = findModelPage((await params).slug);
  if (model) return <ModelIntro page={model}/>;
  if (!tool) notFound();
  return <Tool tool={tool} />;
}

export default function Page(props: Props) {
  return <Suspense fallback={<p role="status" className="p-6">Opening studio…</p>}><Screen {...props} /></Suspense>;
}
