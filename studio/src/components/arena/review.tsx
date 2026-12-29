"use client";

import Link from "next/link";
import { createContext, useContext, useState, type ReactNode, type SyntheticEvent } from "react";
import { ArrowUpRight, Download, Film, Images, ListOrdered, Trophy } from "lucide-react";
import { CompareSlider } from "@/components/studio/compare-slider";
import { MediaSlot, type SlotValue } from "@/components/studio/media-slot";
import { VideoCompare } from "@/components/studio/video-compare";
import { useHydrated } from "@/lib/api";
import { useKeptDraft } from "@/lib/kept-draft";
import { categories, leaderboardKey, methods, pairError, rankings, readMatches, roundLimit, type ArenaKind, type Match, type Track } from "./records";
import css from "./arena.module.css";

const labels = { video: "Video", motion: "Motion design", image: "Image" };

// The router can keep a hidden rankings screen mounted while a pair is judged.
// A single writer in the shared layout prevents an old screen overwriting new results.
const ResultsContext = createContext<readonly [Match[], (rows: Match[]) => void] | null>(null);
export function ResultsProvider({ children }: { children: ReactNode }) {
  const [votes, update] = useState<Match[]>([]);
  useKeptDraft(leaderboardKey, votes, readMatches, update, value => !value.length);
  return <ResultsContext.Provider value={[votes, update]}>{children}</ResultsContext.Provider>;
}
function useResults() {
  const results = useContext(ResultsContext);
  if (!results) throw new Error("Open the review from the rankings page.");
  return results;
}
export function ReviewRail({ page, children }: { page: ArenaKind | "home"; children: ReactNode }) {
  return <div className={css.base}>
    <nav className={css.side} aria-label="Review tools">
      <Link aria-current={page === "home" ? "page" : undefined} href="/arena"><ListOrdered size={18}/> Rankings</Link>
      <Link aria-current={page === "video" ? "page" : undefined} href="/arena/video"><Film size={18}/> Video</Link>
      <Link aria-current={page === "image" ? "page" : undefined} href="/arena/image"><Images size={18}/> Image</Link>
      <Link href="/contests/arena-zero"><Trophy size={18}/> Challenge</Link>
    </nav>
    <div role="main" className={css.content}>{children}</div>
  </div>;
}
function Results({ votes }: { votes: Match[] }) {
  if (!votes.length) return null;
  return <a className={css.download} download="studio-rounds.json" href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(votes, null, 2))}>
    <Download size={16}/> Save {votes.length} {votes.length === 1 ? "round" : "rounds"}
  </a>;
}
export function Leaderboard({ initialTrack }: { initialTrack: Track }) {
  const interactive = useHydrated();
  const [votes, update] = useResults();
  const [track, setTrack] = useState<Track>(initialTrack);
  const [method, setMethod] = useState<"All" | Match["method"]>("All");
  const rows = rankings(votes, track, method);
  const path = track === "image" ? "/arena/image" : track === "motion" ? "/arena/video?motion=1" : "/arena/video";
  return <ReviewRail page="home">
    <section className={css.hero}>
      <div className={css.orbit} aria-hidden="true"><span/><span/><span/></div>
      <h1>Which take<br/>works best?</h1>
      <p>Review two files with their names hidden. Rank the sources you tried in your own studio.</p>
    </section>
    <div className={css.body}>
      <div className={css.row}>
        <div className={css.tabs} aria-label="Format" role="group">{categories.map(item =>
          <button key={item} disabled={!interactive} aria-pressed={track === item} onClick={() => setTrack(item)}>{labels[item]}</button>)}</div>
        <Link href={path} className={css.primary}>Compare a pair <ArrowUpRight size={17}/></Link>
      </div>
      <div className={css.row}>
        <h2>{labels[track]} rankings</h2>
        <div className={css.tabs} role="group" aria-label="Source type">
          {(["All", ...methods] as const).map(item => <button key={item} disabled={!interactive} aria-pressed={method === item} onClick={() => setMethod(item)}>{item}</button>)}
        </div>
      </div>
      {!rows.length ? <div className={css.empty}><ListOrdered size={24}/> No votes for this selection yet.<Link href={path}>Start a comparison</Link></div>
      : <table className={css.table}>
        <thead><tr><th>Source</th><th>Score</th><th>Wins</th><th>Ties</th><th>Rounds</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.name}>
          <th>{row.name}</th><td>{row.score}</td><td>{row.winRate}%</td><td>{row.ties}</td><td>{row.rounds}</td>
        </tr>)}</tbody>
      </table>}
      <p>Personal results for this tab only. Each format starts at 1,000 points. A win over a stronger opponent adds more points. A tie splits the result. Changing the filter recalculates the scores from matching rounds.</p>
      <div className={css.row}><Results votes={votes}/>{!!votes.length && <button className={css.undo} onClick={() => update(votes.slice(0,-1))}>Undo last round</button>}</div>
      {!!votes.length && <details><summary>All recent rounds</summary>{votes.slice().reverse().map((vote, index) => <article key={votes.length-index}>
        <strong>{labels[vote.type]} · {vote.first} / {vote.second}</strong>
        <p>{vote.winner === "tie" ? "Tie" : vote[vote.winner] + " won"} · {vote.method}{vote.note && " · " + vote.note}</p>
      </article>)}</details>}
    </div>
  </ReviewRail>;
}

type Pair = { left: string; right: string; swapped: boolean };
export function Comparison({ kind, initialMotion = false }: { kind: ArenaKind; initialMotion?: boolean }) {
  const [votes, update] = useResults();
  const interactive = useHydrated();
  const [a, setA] = useState<SlotValue | null>(null);
  const [b, setB] = useState<SlotValue | null>(null);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [method, setMethod] = useState<Match["method"]>("Text");
  const [motion, setMotion] = useState(initialMotion && kind === "video");
  const [pair, setPair] = useState<Pair>();
  const [last, setRecorded] = useState<Match>();
  const recorded = last && votes.includes(last) ? last : undefined;
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const video = kind === "video";

  function begin() {
    const one = a?.ref ?? "", two = b?.ref ?? "";
    const problem = pairError(first, second, one, two, kind);
    if (problem) return setError(problem);
    const swapped = Math.random() < .5;
    setLoaded(false);
    setError("");
    setRecorded(undefined);
    setPair({ left: swapped ? two : one, right: swapped ? one : two, swapped });
  }
  function vote(side: "left" | "right" | "tie") {
    if (!pair || !loaded || error || recorded || votes.length >= roundLimit) return;
    const winner: Match["winner"] = side === "tie" ? "tie" : (side === "right") === pair.swapped ? "first" : "second";
    const entry = { first: first.trim(), second: second.trim(), method, type: motion ? "motion" as const : kind, winner, note: note.trim() };
    update([...votes, entry]);
    setRecorded(entry);
  }
  function ready(e: SyntheticEvent<HTMLDivElement>) {
    const players = [...e.currentTarget.querySelectorAll("video,img")];
    setLoaded(players.length === 2 && players.every(el => el instanceof HTMLVideoElement ? el.readyState >= 2 : el instanceof HTMLImageElement && el.naturalWidth > 0));
  }
  return <ReviewRail page={kind}>
    <div className={css.body} inert={!interactive}>
      <h1>{video ? "Video" : "Image"} comparison</h1>
      <p>These votes and notes stay in this tab. Uploads go to your studio Library.</p>
      {!pair ? <>
        <div className={css.pair}>
          {([["First", a, setA, first, setFirst], ["Second", b, setB, second, setSecond]] as const).map(([title, asset, pick, name, change]) =>
            <div key={title} className={css.pick}>
              <MediaSlot label={title} kind={kind} value={asset} onChange={v => { pick(v); setError(""); }} size="lg" slotKey={"pair-" + title.toLowerCase()}/>
              <label>{title} source<input value={name} maxLength={48} placeholder="Model or take name" onChange={e => { change(e.target.value); setError(""); }}/></label>
            </div>)}
        </div>
        <div className={css.row}>
          <div className={css.tabs} role="group" aria-label="Source type">
            {methods.map(item => <button key={item} aria-pressed={method===item} onClick={() => setMethod(item)}>{item}</button>)}
          </div>
          {video && <label><input type="checkbox" checked={motion} onChange={e => setMotion(e.target.checked)}/> Motion design</label>}
        </div>
        <p>Choose different {video ? "clips" : "pictures"} from the same brief. We shuffle their order and hide both labels until you decide.</p>
        <button className={css.primary} disabled={!!a?.uploading || !!b?.uploading || votes.length>=roundLimit} onClick={begin}>Start blind review <ArrowUpRight size={17}/></button>
      </> : <>
        <div className={css.player} onLoadCapture={ready} onLoadedDataCapture={ready} onErrorCapture={() => setError("A file could not be opened. Return to the pair and choose another.")}>
          {video ? <VideoCompare before={pair.left} after={pair.right} label="Reveal either clip"/> :
          <CompareSlider before={pair.left} after={pair.right} fill/>}
        </div>
        {!recorded ? <>
          <label>What stood out?<input maxLength={200} placeholder="Optional notes" value={note} onChange={e => setNote(e.target.value)}/></label>
          <div className={css.vote}>
            <button disabled={!loaded || !!error} onClick={() => vote("left")}>Left wins</button>
            <button disabled={!loaded || !!error} onClick={() => vote("tie")}>Tie</button>
            <button disabled={!loaded || !!error} onClick={() => vote("right")}>Right wins</button>
          </div>
          <button className={css.undo} onClick={() => { setPair(undefined); setError(""); }}>Back to pair</button>
        </> : <>
          <h2 role="status">{recorded.winner === "tie" ? "Tied" : recorded[recorded.winner] + " wins"}</h2>
          <p>Left · {pair.swapped ? second : first} &nbsp; Right · {pair.swapped ? first : second}</p>
          <div className={css.row}>
            <button className={css.primary} onClick={() => { setA(null); setB(null); setNote(""); setPair(undefined); setRecorded(undefined); }}>Next pair</button>
            <button className={css.undo} onClick={() => { update(votes.filter(row => row !== recorded)); setRecorded(undefined); }}>Undo vote</button>
            <Link href={"/arena?kind=" + recorded.type}>See rankings</Link>
          </div>
        </>}
      </>}
      {votes.length >= roundLimit && <p role="alert">This tab holds {roundLimit} rounds. Save the report before starting a new tab.</p>}
      {error && <p role="alert">{error}</p>}
      <Results votes={votes}/>
    </div>
  </ReviewRail>;
}
