import type { Metadata } from "next";
import { Suspense } from "react";
import Editor from "@/components/editor";
import { storedPath } from "@/lib/share";

export const metadata: Metadata = { title: "Editor" };

export default function Page(props: PageProps<"/editor">) {
  return <Suspense fallback={null}><OpenEdit {...props} /></Suspense>;
}

async function OpenEdit({ searchParams }: PageProps<"/editor">) {
  const { id, media, kind } = await searchParams;
  const project = typeof id === "string" && /^[\w-]{12}$/.test(id) ? id : undefined;
  const path = typeof media === "string" && !project && storedPath(media);
  const file = path ? "/api/files/" + path : undefined;
  const type = kind === "video" || kind === "audio" || kind === "image" ? kind : undefined;
  return <Editor key={JSON.stringify([project, file, type])} id={project} media={file} kind={type} />;
}
