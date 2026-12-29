import { Suspense } from "react";
import { Comparison } from "@/components/arena/review";

export const metadata = { title: "Compare videos" };

type Props = { searchParams: Promise<{ motion?: string }> };

async function Review({ searchParams }: Props) {
  const motion = (await searchParams).motion === "1";
  return <Comparison key={motion ? "motion" : "video"} kind="video" initialMotion={motion}/>;
}

export default function Page(props: Props) {
  return <Suspense fallback={<p role="status">Opening review…</p>}><Review {...props}/></Suspense>;
}
