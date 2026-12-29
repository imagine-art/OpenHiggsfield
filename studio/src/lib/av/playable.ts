import { imageSize } from "@/lib/image-size";

export const mechanics = ["pairs", "catch"] as const;
export const palettes = {
  Lagoon: ["#082434", "#10576d", "#77ffd9", "#d7fbf0"],
  Plum: ["#241536", "#5e3478", "#ffc4ed", "#fcf1ff"],
  Dusk: ["#261613", "#874028", "#ffe099", "#fff4e3"],
} as const;
export type Mechanic = typeof mechanics[number];
export interface Playable {
  game: Mechanic;
  title: string;
  palette: keyof typeof palettes;
  duration: 20 | 30 | 60;
  picture: string;
  end: string;
  destination: string;
}

export const defaultGame = (game: Mechanic = "pairs"): Playable => ({
  game, title: game === "pairs" ? "Find the pairs" : "Catch the light", palette: game === "pairs" ? "Lagoon" : "Plum",
  duration: 30, picture: "", end: "Learn more", destination: "",
});

export function startGame(query: URLSearchParams) {
  const game = query.get("game");
  if (game !== "pairs" && game !== "catch") return null;
  const draft = defaultGame(game);
  draft.title = query.get("title")?.trim().slice(0, 64) || draft.title;
  const color = query.get("palette");
  if (color && Object.hasOwn(palettes, color)) draft.palette = color as Playable["palette"];
  return draft;
}

export function gameUrl(project: Playable) {
  const { title, game, palette } = project;
  return "/playable?" + new URLSearchParams({ title: title.trim(), game, palette });
}

export function safeDestination(raw: string) {
  try {
    const text = raw.trim();
    const url = new URL(text);
    return /^https:\/\//i.test(text) && !/[\\\s]/.test(text) && url.protocol === "https:" && !url.username && !url.password && raw.length <= 1000;
  } catch {
    return false;
  }
}

export function readGame(raw: string): Playable {
  if (raw.length > 270000) throw new Error("Project too large");
  const p = JSON.parse(raw);
  if (!p || !mechanics.includes(p.game) || ![20, 30, 60].includes(p.duration) ||
      typeof p.palette !== "string" || !Object.hasOwn(palettes, p.palette) ||
      typeof p.title !== "string" || p.title.length > 64 ||
      typeof p.end !== "string" || p.end.length > 32 ||
      typeof p.destination !== "string" || p.destination.length > 1000 ||
      typeof p.picture !== "string" || (p.picture &&
        (!/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(p.picture) || p.picture.length > 260000)))
    throw new Error("Unrecognized project");
  const { game, title, palette, duration, picture, end, destination } = p;
  if (picture) {
    const rawBytes = atob(picture.slice(picture.indexOf(",") + 1));
    const bytes = Uint8Array.from(rawBytes, c => c.charCodeAt(0));
    const isPng = bytes[0] === 137 && bytes[1] === 80;
    const isJpeg = bytes[0] === 255 && bytes[1] === 216;
    const size = imageSize(bytes);
    if (!(picture.startsWith("data:image/png;") ? isPng : isJpeg) || !size || size.width > 320 || size.height > 320)
      throw new Error("Unreadable game picture");
  }
  return { game, title, palette, duration, picture, end, destination };
}

export type ExportTarget = "browser" | "host";

export function projectError(draft: Playable, target: ExportTarget) {
  if (!draft.title.trim()) return "Give the game a name.";
  if (target === "host" && !draft.destination.trim()) return "Add the destination your ad player will open.";
  if (draft.destination.trim() && !safeDestination(draft.destination)) return "Use a complete HTTPS destination without sign-in details.";
  if (draft.destination.trim() && !draft.end.trim()) return "Name the button that opens your destination.";
}

export function projectLabel(draft: Playable) {
  return draft.title.trim().normalize("NFKC").replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 50) || "playable";
}

/** All editable values are data, never HTML, selectors, CSS or evaluated code. The palette is a fixed allow-list. */
export function gameDocument(value: Playable, target: ExportTarget | "preview") {
  const draft = readGame(JSON.stringify(value));
  const invalid = projectError(draft, target === "host" ? "host" : "browser");
  if (target !== "preview" && invalid) throw new Error(invalid);
  const [background, tile, accent, color] = palettes[draft.palette];
  const settings = JSON.stringify({
    title: draft.title.trim() || "Game preview", game: draft.game, duration: draft.duration, picture: draft.picture,
    end: draft.end, destination: target === "preview" ? "" : draft.destination.trim(), target,
  }).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e").replaceAll("&", "\\u0026");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>Game</title>
<style>
*{box-sizing:border-box}
body{margin:0;text-align:center;background:radial-gradient(ellipse at 35% -15%,${tile},transparent 65%),${background};color:${color};font:15px/1.45 system-ui,sans-serif;min-height:100vh;min-height:100dvh;display:grid;place-items:center}
main{padding:16px;width:min(100vw,530px)}
h1{font-size:clamp(22px,7vw,36px);letter-spacing:-.045em;line-height:1.12;margin:0 auto 10px;overflow-wrap:anywhere;text-wrap:balance}
p{margin:10px auto}
button,a{color:${background};background:${accent};border:none;border-radius:25px;padding:11px 22px;cursor:pointer;font:650 15px system-ui,sans-serif;display:inline-block;touch-action:manipulation;text-decoration:none;overflow-wrap:anywhere;max-width:100%;margin:4px}
button:focus-visible,a:focus-visible{outline:3px solid white;outline-offset:3px}
#board{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(5px,1.5vw,10px);width:min(100%,max(190px,70vh));margin:15px auto}
#board button{aspect-ratio:1;border-radius:18%;margin:0;padding:0;border:1px solid #ffffff30;font-size:clamp(18px,min(8vw,6vh),40px);display:grid;place-items:center;background:${tile};color:${color};user-select:none}
#board .lit{background:${accent};color:${background}}
#board .done{opacity:.5}
#board img{width:100%;height:100%;border-radius:inherit;object-fit:cover}
#hud{display:flex;justify-content:space-between;margin:14px auto 0;color:${accent};font-variant-numeric:tabular-nums}
#art{width:min(155px,39vw,27vh);height:min(155px,39vw,27vh);object-fit:cover;border-radius:34%;margin-bottom:20px;box-shadow:0 18px 44px #0003}
[hidden]{display:none!important}
</style></head>
<body><main>
<img id="art" alt="" hidden>
<h1></h1><div id="hud" hidden><span id="score"></span><span id="clock"></span></div>
<p id="notice" role="status"></p><div id="board" hidden></div>
<button id="start">Play</button><button id="pause" hidden>Pause</button><a id="more" href="#" hidden></a>
</main>
<script>
"use strict";
const p=${settings};
const byId=id=>document.getElementById(id);
const start=byId("start"),pause=byId("pause"),board=byId("board"),notice=byId("notice"),score=byId("score"),clock=byId("clock"),hud=byId("hud"),art=byId("art"),more=byId("more");
const pairs=p.game==="pairs",symbols=["◆","☀","★","▲","◉","♥"];
document.title=p.title;document.querySelector("h1").textContent=p.title;
if(p.picture){art.src=p.picture;art.hidden=false}
notice.textContent=pairs?"Turn over two cards at a time. Find all six pairs.":"Catch the bright tile ten times before time runs out.";
let cards,tiles,first,second,found,goal,remaining,deadline,tick,reveal,active=false,waiting=false;
function controls(){
 score.textContent=pairs?found+" of 6 pairs":found+" of 10 hits";
 clock.textContent=Math.ceil(remaining/1000)+" s";
}
function hide(i){
 const tile=tiles[i]; tile.replaceChildren();tile.className="";
 if(p.picture&&pairs){const img=new Image();img.alt="";img.src=p.picture;tile.append(img)}
 else tile.textContent=pairs?"?":"·";
 tile.setAttribute("aria-label","Tile "+(i+1));
}
function show(i,symbol){
 const tile=tiles[i];tile.textContent=symbol;tile.className="lit";tile.setAttribute("aria-label","Tile "+(i+1)+" "+symbol);
}
function target(){
 if(goal!==-1)hide(goal);
 let next=Math.floor(Math.random()*(goal===-1?12:11));if(goal!==-1&&next>=goal)next++;
 goal=next;show(goal,"✦");
}
function end(won){
 active=false;clearInterval(tick);clearTimeout(reveal);board.hidden=pause.hidden=true;hud.hidden=false;
 notice.textContent=won?"You did it!":"Time is up. Try a different strategy.";
 start.textContent="Play again";start.hidden=false;start.focus();
 art.hidden=!p.picture;
 if(p.destination){more.textContent=p.end;more.hidden=false}
}
more.onclick=event=>{
 event.preventDefault();
 if(p.target==="host"){
   if(typeof window.mraid?.open==="function")window.mraid.open(p.destination);
   else notice.textContent="Open this game in an MRAID player to use this button.";
 }else if(p.target==="browser")window.open(p.destination,"_blank","noopener,noreferrer");
};
function refresh(){
 remaining=Math.max(0,deadline-performance.now());controls();
 if(remaining===0)end(false);
}
function pick(i){
 if(!active||waiting)return;
 refresh();if(!active)return;
 if(!pairs){
   if(i!==goal)return;
   found++;controls();if(found===10)end(true);else target();
   return;
 }
 if(i===first||tiles[i].classList.contains("done"))return;
 show(i,cards[i]);
 if(first===-1){first=i;return}
 second=i;
 if(cards[first]===cards[second]){
   tiles[first].classList.add("done");tiles[second].classList.add("done");
   found++;controls();first=-1;if(found===6)end(true);
 }else{
   waiting=true;
   reveal=setTimeout(()=>{hide(first);hide(second);first=-1;waiting=false},620);
 }
}
function begin(){
 clearInterval(tick);clearTimeout(reveal);
 first=-1;goal=-1;found=0;active=true;waiting=false;
 remaining=p.duration*1000;deadline=performance.now()+remaining;
 cards=[...symbols,...symbols];
 for(let n=cards.length-1;n>0;n--){const j=Math.floor(Math.random()*(n+1));[cards[n],cards[j]]=[cards[j],cards[n]]}
 notice.textContent=pairs?"Find two matching symbols.":"Tap the bright star.";
 start.hidden=art.hidden=more.hidden=true;pause.hidden=board.hidden=hud.hidden=false;
 pause.textContent="Pause";board.replaceChildren();tiles=[];
 for(let i=0;i<12;i++){const tile=document.createElement("button");tiles.push(tile);tile.onclick=()=>pick(i);hide(i);board.append(tile)}
 controls();if(!pairs)target();tiles[0].focus();tick=setInterval(refresh,125);
}
pause.onclick=()=>{
 if(active){refresh();if(!active)return;clearInterval(tick);active=false;board.hidden=true;notice.textContent="Paused";pause.textContent="Resume"}
 else {deadline=performance.now()+remaining;active=true;board.hidden=false;notice.textContent=pairs?"Find two matching symbols.":"Tap the bright star.";pause.textContent="Pause";tick=setInterval(refresh,125)}
};
document.addEventListener("visibilitychange",()=>{if(document.hidden&&active)pause.click()});
start.onclick=begin;
</script></body></html>`;
}
