import { useStorageClaimed } from "@/components/storage-claim";
import { useStoredList } from "@/components/studio/stored-list";
import { creatorId, type Project } from "@/lib/community";

// This personal storage prefix is cleared on a viewer change. No email, file address or hidden metadata is kept.
export function useFollowing() {
  const ready = useStorageClaimed();
  const [creators, update] = useStoredList("fuobe.studioMemory.communityFollowing");
  return {
    ready,
    follows: (project: Project) => ready && creators.includes(creatorId(project)),
    toggle: (project: Project) => {
      if (!ready) return;
      const id = creatorId(project);
      update((ids) => ids.includes(id) ? ids.filter((key) => key !== id) : [...ids, id]);
    },
  };
}

export function Follow({ project }: { project: Project }) {
  const { ready, follows, toggle } = useFollowing();
  const on = follows(project);
  return <button type="button" disabled={!ready} onClick={() => toggle(project)} aria-pressed={on}
    aria-label={(on ? "Unfollow " : "Follow ") + project.creator} title="Remember this creator in this browser"
    className="h-8 shrink-0 rounded-lg bg-white px-3 text-sm font-medium text-black hover:bg-emerald-200 aria-pressed:bg-white/10 aria-pressed:text-white">
    {on ? "Following" : "Follow"}
  </button>;
}

export function useLocalMarks(kind: "saved" | "practice") {
  const ready = useStorageClaimed();
  const [ids, update] = useStoredList("fuobe.studioMemory.community." + kind);
  return {
    ready,
    marked: (id: string) => ready && ids.includes(id),
    toggle: (id: string) => {
      if (ready) update((previous) => previous.includes(id) ? previous.filter((key) => key !== id) : [...previous, id]);
    },
  };
}

export function SaveProject({ project }: { project: Project }) {
  const { ready, marked, toggle } = useLocalMarks("saved");
  const on = marked(project.id);
  return <button disabled={!ready} aria-pressed={on} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20"
    title="Remember this project on this device" onClick={() => toggle(project.id)}>
    {on ? "Unsave project" : "Save project"}
  </button>;
}
