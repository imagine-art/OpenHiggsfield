"use client";

import Image from "next/image";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Film, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useIsAccount, useIsOwner, type Asset } from "@/lib/api";
import { communityType, GENRES, type CommunityFeed, type Project } from "@/lib/community";

const key = ["community"];
export function useGallery() {
  const owner = useIsOwner();
  const member = useIsAccount();
  const enabled = owner || member;
  const query = useQuery({
    queryKey: [...key, owner ? "owner" : member ? "member" : "guest"],
    enabled, retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: true, refetchInterval: 30_000,
    queryFn: async ({ signal }): Promise<CommunityFeed> => {
      const response = await fetch("/api/community", { cache: "no-store", signal });
      if (!response.ok) throw new Error("Could not load shared work.");
      return response.json();
    },
  });
  return {
    owner, busy: enabled && query.isPending, failed: enabled && query.isError, reload: query.refetch,
    projects: enabled && query.isSuccess ? query.data.projects : [],
    unavailable: owner && query.isSuccess ? query.data.unavailable ?? [] : [],
  };
}

function useSubmit(method: "POST" | "DELETE", done: (id?: string) => void) {
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async (body: object) => {
      const response = await fetch("/api/community", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error ?? "Could not update the gallery. Reload and try again.");
      return result.id as string | undefined;
    },
    onSuccess: async (id) => {
      await client.invalidateQueries({ queryKey: key });
      done(id);
    },
  });
}

export function Withdraw({ project, leave }: { project: Pick<Project, "id" | "title">; leave?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const remove = useSubmit("DELETE", () => {
    setOpen(false);
    if (leave) router.replace("/community/projects");
  });
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!remove.isPending) setOpen(next); }}>
      <DialogTrigger asChild><button className="rounded-md px-3 py-2 text-sm text-rose-300 hover:bg-white/10">Remove listing</button></DialogTrigger>
      <DialogContent>
        <DialogTitle>Stop sharing “{project.title}”?</DialogTitle>
        <DialogDescription>Members lose access to this listing. Your original file stays in Library. Copies people already saved stay with them.</DialogDescription>
        {remove.error && <p role="alert">{remove.error.message}</p>}
        <div className="flex justify-end gap-2">
          <DialogClose asChild><Button variant="outline">Keep sharing</Button></DialogClose>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate({ id: project.id })}>Stop sharing</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function LibraryPicker({ choose }: { choose: (asset: Asset) => void }) {
  const library = useInfiniteQuery({
    queryKey: ["community-files", "owner"],
    initialPageParam: "",
    retry: false, gcTime: 0,
    queryFn: async ({ pageParam, signal }): Promise<Asset[]> => {
      const qs = new URLSearchParams({ limit: "36" });
      if (pageParam) qs.set("before", pageParam);
      const response = await fetch("/api/assets?" + qs, { signal, cache: "no-store" });
      if (!response.ok) throw new Error("Could not open your library.");
      return (await response.json()).items;
    },
    getNextPageParam: (last) => last.length === 36 ? last[35].createdAt + ":" + last[35].id : undefined,
  });
  const choices = library.data?.pages.flat().filter((file) => communityType(file.contentType)) ?? [];
  return (
    <>
      {library.isPending && <p role="status">Loading Library…</p>}
      {library.error && <Button variant="outline" onClick={() => library.refetch()}>Try loading Library again</Button>}
      {library.isSuccess && !choices.length && !library.hasNextPage && <div className="rounded-lg border border-dashed p-5 text-center">
        <p className="mb-3">Upload a PNG, JPEG, WebP, MP4 or WebM in Library to get started.</p>
        <Button asChild variant="outline"><Link href="/library">Open Library</Link></Button>
      </div>}
      <div className="grid max-h-[51dvh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
        {choices.map((file, index) => (
          <button type="button" key={file.id} onClick={() => choose(file)} className="overflow-hidden rounded-lg bg-muted text-left text-xs hover:ring-2 hover:ring-inset">
            <span className="relative block aspect-square">
              {file.kind === "video" ? <><video src={file.url} muted playsInline preload="metadata" className="size-full object-cover"/><Film className="absolute top-1 right-1 size-5 rounded bg-black/60 p-0.5 text-white"/></> :
                <Image unoptimized fill src={file.url} loading="lazy" alt="" className="size-full object-cover"/>}
            </span>
            <span className="block truncate p-1.5">{file.name || (file.kind === "video" ? "Clip " : "Image ") + (index + 1)}</span>
          </button>
        ))}
      </div>
      {library.hasNextPage && <Button variant="outline" disabled={library.isFetchingNextPage} onClick={() => library.fetchNextPage()}>Load more files</Button>}
    </>
  );
}

function Submission({ select, asset, submit }: { select: () => void; asset: Asset; submit: ReturnType<typeof useSubmit> }) {
  const [permit, setPermit] = useState(false);
  return (
    <form className="grid gap-3" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      submit.mutate({
        assetId: asset.id, title: data.get("title"), creator: data.get("creator"), description: data.get("description"), genre: data.get("genre"),
        ...(permit ? { permission: "prompt", prompt: data.get("prompt") } : { permission: "view" }),
        rights: data.has("rights"), audience: "studio-members",
      });
    }}>
      <div className="flex items-center justify-between gap-3">
        {asset.kind === "video" ? <video controls playsInline src={asset.url} className="aspect-video h-24 rounded bg-muted"/> :
          <Image unoptimized width={160} height={96} src={asset.url} alt="Chosen file" className="h-24 max-w-2/3 rounded-lg object-contain"/>}
        <Button type="button" variant="outline" disabled={submit.isPending} onClick={select}>Change file</Button>
      </div>
      <label>Title<Input required name="title" maxLength={80}/></label>
      <label>Creator credit<Input required name="creator" maxLength={40} placeholder="Name or studio"/></label>
      <label>Category
        <select name="genre" className="block h-10 w-full rounded-lg border bg-popover px-2" defaultValue="Other">
          {GENRES.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label>Description (optional)<Textarea name="description" maxLength={500}/></label>
      <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={permit} onChange={(event) => setPermit(event.target.checked)}/>Let members reuse a prompt</label>
      {permit && <label>Prompt to share<Textarea required name="prompt" maxLength={600} placeholder="Only the words you type here will be shared."/></label>}
      <label className="flex items-start gap-2"><input name="rights" required className="mt-1" type="checkbox"/>I have permission to share this work{permit ? " and grant reuse of this prompt" : ""} with studio members.</label>
      {submit.error && <p className="text-sm text-destructive" role="alert">{submit.error.message}</p>}
      <Button disabled={submit.isPending} type="submit">{submit.isPending ? "Saving…" : "Share with studio members"}</Button>
    </form>
  );
}

export function AddWork() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Asset>();
  const submit = useSubmit("POST", (id) => {
    setOpen(false);
    router.push("/community/projects/" + id);
  });
  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (submit.isPending) return;
      if (next) { setChosen(undefined); submit.reset(); }
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <button aria-label="Add work" className="flex size-8 shrink-0 items-center justify-center gap-1 rounded-lg bg-white font-medium text-black hover:bg-emerald-200 sm:h-7 sm:w-auto sm:px-3">
          <Plus className="size-4"/><span className="hidden sm:inline">Add work</span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>Share one file</DialogTitle>
        <DialogDescription>Only members of this studio can see it. They can save copies. Your library, existing links and original prompts stay private.</DialogDescription>
        {chosen ? <Submission asset={chosen} select={() => { setChosen(undefined); submit.reset(); }} submit={submit}/> : <LibraryPicker choose={setChosen}/>}
      </DialogContent>
    </Dialog>
  );
}
