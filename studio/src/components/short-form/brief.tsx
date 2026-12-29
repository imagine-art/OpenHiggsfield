"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useStorageClaimed } from "@/components/storage-claim";
import { readComposerDraft, saveComposerDraft } from "@/lib/chat/composer-draft";
import { FACELESS_START_KEY, parseFacelessStart } from "@/lib/faceless-draft";
import { readKept, saveKept } from "@/lib/kept-draft";
import { GENRES, MAX_IDEA, MAX_TOPIC } from "@/lib/catalog/faceless";
import { save } from "@/components/editor/media";
import s from "./short-form.module.css";

export function Brief({ index, placeholder, script = false }: { index: number; placeholder: string; script?: boolean }) {
  const genre = GENRES[index]?.id ?? "education";
  const claimed = useStorageClaimed();
  const router = useRouter();
  const [value, setValue] = useState("");
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState("");
  const href = script ? "/explainer" : "/faceless";
  function start(e: FormEvent) {
    e.preventDefault();
    const text = value.trim();
    if (!text || !claimed) return;
    const channel = script ? null : readKept(FACELESS_START_KEY, parseFacelessStart);
    const prior = script ? readComposerDraft("explainer")?.text : channel?.idea;
    if (!replace && ((prior && prior !== text) || (channel && (channel.reference || channel.genre !== genre)))) return setReplace(true);
    if (script) saveComposerDraft("explainer", { text, files: [] });
    else saveKept(FACELESS_START_KEY, { idea: text, genre, reference: "" });
    const saved = script ? readComposerDraft("explainer")?.text : readKept(FACELESS_START_KEY, parseFacelessStart)?.idea;
    if (saved !== text) return setError("This tab could not keep the draft. Copy the text and paste it in the studio.");
    router.push(href);
  }
  return (
    <form className={s.brief} data-script={script} onSubmit={start}>
      <div>
        <textarea
          aria-label={script ? "Script" : "Channel idea"} maxLength={script ? MAX_TOPIC : MAX_IDEA}
          value={value} placeholder={placeholder}
          onChange={(event) => { setValue(event.target.value); setReplace(false); setError(""); }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing && (!script || event.ctrlKey || event.metaKey) && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button type="submit" disabled={!claimed || !value.trim()} aria-label={replace ? "Replace draft" : "Continue"}>
          <span>{replace ? "Replace draft" : script ? "Adapt in Explainer" : "Continue"}</span><ArrowRight size={16} />
        </button>
      </div>
      {script && (
        <button type="button" disabled={!value.trim()} onClick={() => save(new Blob([value], { type: "text/plain" }), "episode.txt")}>
          Save exact script as text
        </button>
      )}
      {replace && <p role="alert">There is already a draft here. <Link href={href}>Open it</Link> or replace it with this text.</p>}
      {error && <p role="alert">{error} <Link href={href}>Open studio</Link></p>}
    </form>
  );
}
