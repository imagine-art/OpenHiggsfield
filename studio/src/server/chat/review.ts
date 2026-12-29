import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { ChatThreadView } from "@/lib/chat/types";
import { db } from "../db";
import { getPrefs, prefsVersion, threadMemory } from "./store";

export interface ReviewedReply {
  model: string;
  version: number;
}

/** No provider token or transcript is stored with a receipt. Replacing the selected
 * key, editing the history or changing the model requires a fresh decision. */
export function reviewReply(request: Request, who: string, thread: ChatThreadView, draft: unknown): Response | ReviewedReply | undefined {
  const receipt = request.headers.get("x-fuobe-chat-review");
  const prefs = getPrefs(who);
  const changed = () => Response.json({ code: "changed", error: "This chat or its model changed. Please review the reply again." }, { status: 409 });
  if (prefs.engine !== "key" || !prefs.key) return receipt ? changed() : undefined;
  const approval = { model: prefs.key.model, version: prefsVersion(who) };
  const state = [who, thread.id, thread.kind, thread.characterCard, thread.messages, threadMemory(who, thread.id), draft, approval];
  const fingerprint = createHash("sha256").update(JSON.stringify(state)).digest("hex");
  const d = db();
  d.exec("CREATE TABLE IF NOT EXISTS chat_reply_reviews (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL)");
  const now = Date.now();
  if (receipt) {
    const used = d.prepare("DELETE FROM chat_reply_reviews WHERE id = ? AND fingerprint = ? AND expires > ?").run(receipt, fingerprint, now);
    return used.changes === 1 ? approval : changed();
  }
  const id = randomUUID();
  d.prepare("DELETE FROM chat_reply_reviews WHERE expires <= ?").run(now);
  d.prepare("INSERT OR REPLACE INTO chat_reply_reviews (id, fingerprint, expires) VALUES (?, ?, ?)").run(id, fingerprint, now + 600_000);
  return Response.json({ code: "chat-review", id, model: approval.model, error: "Confirm before sending this chat to OpenRouter." },
    { status: 409, headers: { "Cache-Control": "no-store", "x-fuobe-chat-review": "required" } });
}
