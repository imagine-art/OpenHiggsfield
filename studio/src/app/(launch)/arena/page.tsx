import { Suspense } from "react";
import { Leaderboard } from "@/components/arena/review";

export const metadata = { title: "Personal rankings" };

type Props = { searchParams: Promise<{ kind?: string }> };

async function Results({ searchParams }: Props) {
  const { kind } = await searchParams;
  const track = kind === "image" || kind === "motion" ? kind : "video";
  return <Leaderboard key={track} initialTrack={track}/>;
}

export default function Page(props: Props) {
  return <Suspense fallback={<p role="status">Opening rankings…</p>}><Results {...props}/></Suspense>;
}
