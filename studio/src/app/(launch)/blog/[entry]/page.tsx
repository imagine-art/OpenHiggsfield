import { Suspense } from "react";
import { notFound } from "next/navigation";
import { notes, noteBySlug } from "@/components/journal/notes";
import { Reader } from "@/components/journal/reader";

export function generateStaticParams() {
  return notes.map(n=>({entry:n.slug}));
}

type Props = {params:Promise<{entry:string}>};
export async function generateMetadata({params}:Props) {
  const note=noteBySlug((await params).entry);
  return note ? {title:note.title, description:note.why} : {};
}
async function Article({params}:Props) {
  const note=noteBySlug((await params).entry);
  if (!note) notFound();
  return <Reader note={note}/>;
}
export default function Page(props:Props) {
  return <Suspense fallback={<p role="status" className="p-6">Opening journal…</p>}><Article {...props}/></Suspense>;
}
