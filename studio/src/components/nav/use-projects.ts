"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useViewer } from "@/lib/api";
import { profileProjects, recentProjects, type Room } from "@/lib/profile-projects";
import { viewerStamp } from "@/lib/viewer-storage";

function useProjectList(room: Room, person: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["profile-projects", person, room],
    enabled: enabled && !!person,
    gcTime: 0,
    retry: 1,
    queryFn: async ({ signal }) => {
      const path = room === "cinema" ? "/api/cinema/projects" : "/api/canvases";
      const response = await fetch(path, { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]), cache: "no-store", redirect: "error" });
      if (!response.ok) throw new Error("Project list unavailable");
      return profileProjects(room, await response.json());
    },
  });
}

/** Canvas boards belong to the installation owner. Cinema also has private account projects. */
export function useProjects(enabled = true) {
  const { data: viewer } = useViewer();
  const person = viewer && (viewer.owner || viewer.account) ? viewerStamp(viewer) : null;
  const boards = useProjectList("canvas", viewer?.owner ? person : null, enabled);
  const films = useProjectList("cinema", person, enabled);
  const items = useMemo(() => recentProjects(boards.data, films.data), [boards.data, films.data]);
  return { items, boards, films, loading: boards.isLoading || films.isLoading };
}
