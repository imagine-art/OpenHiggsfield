"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { defaultGame, gameDocument, gameUrl, palettes, type Playable } from "@/lib/av/playable";
import { useHydrated } from "@/lib/api";
import css from "./playable.module.css";

export function GameInvite({ compact = false }: { compact?: boolean }) {
  const [draft, setDraft] = useState(() => defaultGame(compact ? "catch" : "pairs"));
  const hydrated = useHydrated();
  const choose = (game: Playable["game"]) => {
    const next = defaultGame(game);
    setDraft(draft.title === defaultGame(draft.game).title ? next : { ...next, title: draft.title });
  };
  return <>
    <section className={compact ? css.feature : css.games}>
      <div>
        {compact ? <h1>Let people play your idea</h1> :
          <h1>Make a <span>game</span> to play <span>with</span> your friends</h1>}
        <p>Pick a game. Change its colours and add your own picture. Save a playable copy to share.</p>
        <form action="/playable" method="get">
          <input name="title" aria-label="Game name" disabled={!hydrated} value={draft.title} maxLength={64} required placeholder="Name your game" onChange={event => setDraft({ ...draft, title: event.target.value })} />
          <input type="hidden" name="game" value={draft.game}/>
          <div>{(["pairs", "catch"] as const).map(kind => <button key={kind} type="button" disabled={!hydrated} aria-pressed={kind === draft.game}
            onClick={() => choose(kind)}>{kind === "pairs" ? "Match pairs" : "Catch a target"}</button>)}</div>
          <div>
            <select aria-label="Colours" name="palette" value={draft.palette} disabled={!hydrated} onChange={event => setDraft({ ...draft, palette: event.target.value as Playable["palette"] })}>
              {Object.keys(palettes).map(name => <option key={name}>{name}</option>)}
            </select>
            <button type="submit" disabled={!hydrated || !draft.title.trim()}>Open editor <ArrowRight size={17}/></button>
          </div>
        </form>
      </div>
      <article>
        <iframe title="Playable example" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={gameDocument(draft, "preview")} />
      </article>
    </section>
    <section className={css.learn}>
      <h2>Play, change and share</h2>
      <div>
        <Link href={gameUrl(draft)}><strong>Playtest</strong>Change the time limit. Test the game with a keyboard or a tap.</Link>
        <Link href="/playable"><strong>Reopen on this device</strong>Return to your latest game, restore an earlier version or open a saved project.</Link>
        <Link href="/supercomputer/marketplace/games"><strong>Pick another game</strong>Compare the memory puzzle and the timed arcade game.</Link>
      </div>
    </section>
  </>;
}
