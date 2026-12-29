import type { Canvas } from "@/lib/catalog/canvas";

export type RoomRole = "host" | "editor" | "viewer";
export type RoomMember = { id: string; role: RoomRole; name: string; pending: boolean; online: boolean; expires: number };
export interface RoomState {
  board: Canvas;
  version: number;
  expires: number;
  role: RoomRole;
  members: RoomMember[];
  history?: { version: number; at: number }[];
}

export interface RoomReply {
  room: RoomState;
  session?: string;
  invitation?: string;
}
