import { notFound } from "next/navigation";
import { Suspense } from "react";
import { findModelPage, modelVersions } from "@/components/launch/model-pages";
import { ModelIntro } from "@/components/launch/model-intro";

export function generateStaticParams() {
  return modelVersions;
}

type Props = { params: Promise<{slug:string; version:string}> };

export async function generateMetadata({params}:Props) {
  const {slug,version} = await params;
  return {title:findModelPage(slug+"/"+version)?.title};
}

async function Screen({params}:Props) {
  const {slug,version} = await params;
  const model = findModelPage(slug+"/"+version);
  if (!model) notFound();
  return <ModelIntro page={model}/>;
}

export default function Page(props:Props) {
  return <Suspense fallback={<p role="status" className="p-6">Opening model guide…</p>}><Screen {...props}/></Suspense>;
}
