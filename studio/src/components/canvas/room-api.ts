import type { RoomReply } from "@/lib/canvas-room";

export async function roomAction(body: Record<string, unknown>, keepalive = false): Promise<RoomReply> {
  const json = JSON.stringify(body);
  const response = await fetch("/api/canvas/room", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: json,
    keepalive: keepalive && new Blob([json]).size < 60_000,
  });
  const reply = await response.json();
  if (!response.ok) throw Object.assign(new Error(reply.error || "The room couldn't be reached. Try again."), { status: response.status });
  return reply;
}

export const sessionSlot = (id: string) => "canvas.room." + id;

/** The link carries a single-use invite in its fragment. The joined session stays in this tab only. */
export function keepSession({ room, session }: RoomReply) {
  if (!session) throw new Error("The room couldn't be opened. Try again.");
  const id = room.board.id;
  sessionStorage.setItem(sessionSlot(id), session);
  return "/canvas/room#room=" + id;
}
