import Image from "next/image";
import { useId } from "react";
import { mediaPath, type Art, type Project } from "@/lib/community";
import styles from "./motion.module.css";

const palettes: Record<Art, string[]> = {
  harbour: ["#141938", "#396884", "#f88867", "#ffd688", "#112346", "#0c1629"],
  dawn: ["#6fa199", "#ecc894", "#ffe488", "#fffedd", "#1d655b", "#163f44"],
  dunes: ["#b44357", "#f18154", "#ffc276", "#ffe3a1", "#9c354a", "#4d284a"],
  flight: ["#104265", "#70adbd", "#ffd8a6", "#fff6cf", "#255675", "#0d243e"],
  radio: ["#210c2e", "#be464b", "#ff9f60", "#ffe39f", "#ffb780", "#411730"],
  orbit: ["#161035", "#745eaf", "#ec91c2", "#f8d8ff", "#4a2c64", "#17102b"],
};

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function Drawing({ art, animate }: { art: Art; animate: boolean }) {
  const id = useId().replaceAll(":", "");
  const [night, sky, light, sun, middle, near] = palettes[art];
  const optic = art === "radio" || art === "orbit";
  const beacon = art === "harbour";
  const dune = art === "dunes";
  const x = beacon ? 495 : art === "dawn" ? 420 : 690;

  return (
    <svg viewBox="0 0 1200 700" aria-hidden="true" preserveAspectRatio="xMidYMid slice"
      className={styles.drawing} data-moving={animate}>
      <defs>
        <linearGradient id={id + "sky"} x2="0" y2="1">
          <stop stopColor={night}/><stop offset=".44" stopColor={sky}/><stop offset=".68" stopColor={light}/><stop offset="1" stopColor={near}/>
        </linearGradient>
        <linearGradient id={id + "sea"} x2="0" y2="1">
          <stop stopColor={sky}/><stop offset="1" stopColor={night}/>
        </linearGradient>
        <linearGradient id={id + "ray"}>
          <stop stopColor={sun} stopOpacity=".95"/><stop offset="1" stopColor={sun} stopOpacity="0"/>
        </linearGradient>
        <clipPath id={id + "disc"}><circle cx="599" cy="342" r="191"/></clipPath>
      </defs>
      <rect width="1200" height="700" fill={optic ? night : "url(#" + id + "sky)"}/>
      {(beacon || optic) && <g fill={sun}>
        {range(156).map((i) => <circle key={i} cx={(i * i * 53 + i * 11) % 1201} cy={(i * i * 13 + i * 7) % (optic ? 697 : 327)} r={i % 4 * .43 + .3} opacity={.3 + i % 5 * .14}/>)}
      </g>}
      {optic ? (
        <g>
          <circle cx="599" cy="342" r="191" fill={"url(#" + id + "sky)"}/>
          <g clipPath={"url(#" + id + "disc)"} transform="rotate(-18 600 342)">
            {range(42).map((i) => <path key={i} d={`M360 ${121 + i * 11}q156 ${55 + i} 520 -32`} fill="none" stroke={night} strokeWidth={i % 5 + 1} opacity=".4"/>)}
          </g>
          {art === "radio" ? (
            <g className={styles.pulse} transform-origin="600 342">
              {range(32).map((i) => <ellipse key={i} rx={260 + i * 5} ry={53 + i * 6} cx="600" cy="342" strokeWidth="2" fill="none" stroke={middle} transform={`rotate(${i * 7} 600 342)`}/>)}
            </g>
          ) : (
            <g transform="rotate(-19 600 342)">
              {range(14).map((i) => <path key={i} d={`M410 ${302 - i} A${310 + i * 7} ${60 + i * 2} 0 1 0 790 ${302 - i}`} fill="none" stroke={sun} strokeWidth={i % 3 ? 2 : .5} opacity=".6"/>)}
              <circle cx="0" cy="0" r="20" fill={sun} className={styles.moon}/>
            </g>
          )}
        </g>
      ) : (
        <>
          <circle cx={x} cy={beacon ? 253 : 300} r={beacon ? 59 : 144} fill={sun}/>
          {range(7).map((i) => <path key={i} d={`M${i % 2 ? 100 : 547} ${211 + i * 21}h${260 + (i * 71) % 340}l-190 ${3 + i}z`} fill={sun} opacity=".24"/>)}
          {dune ? <>
            <path d="M0 461Q280 201 586 434T1200 322V700H0Z" fill={sky}/>
            <path d="M0 450Q271 538 645 381T1200 450V700H0Z" fill={middle}/>
            <path d="M0 600Q364 366 660 509T1200 448V700H0Z" fill={near}/>
            <path d="M250 700Q844 579 660 509Q347 439 714 354Q372 436 687 505Q912 590 411 700Z" fill={light}/>
          </> : <>
            <path d="M0 360L171 245 249 300 336 256 560 410 715 360 819 370 1024 242 1200 272V453H0Z" opacity=".82" fill={middle}/>
            <path d="M0 320L158 380 224 345 571 441 742 402 825 409 955 378 1200 328V455H0Z" fill={near}/>
            <rect y="453" width="1200" height="247" fill={"url(#" + id + "sea)"}/>
            <g stroke={sun} strokeLinecap="round">
              {range(28).map((i) => <path key={i} d={`M${x - 59 + i * 37 % 157} ${457 + i * 7}h${i * 23 % 55 + 9}`} strokeWidth={1 + i % 4} opacity={.84 - i * .025}/>)}
            </g>
            <path d="M0 387L320 438 381 494 71 517 265 576 314 561 472 614 620 700H0ZM1200 339L892 486 1116 510 865 591 771 585 559 700H1200Z" fill={near}/>
            {beacon && <g>
              <path d="M526 494L585 455 670 426 699 439 744 425 836 475 899 497Z" fill={near}/>
              <path d="M647 447L663 235H701L717 447Z" fill="#ffd1a1"/>
              <path d="M647 447L652 386H713L718 447ZM658 307L661 269H705L708 307Z" fill="#df624b"/>
              <path d="M683 235H701L717 447H686Z" fill={near} opacity=".7"/>
              <path d="M645 253H719V241H645ZM649 199L682 175 715 199Z" fill={near}/>
              <rect x="658" y="199" width="48" height="42" fill={sun} stroke={near} strokeWidth="7"/>
              <path d="M682 208L1260 80V354L682 232Z" fill={"url(#" + id + "ray)"} className={styles.beam}/>
              <path d="M589 444L616 424 646 444V467H589Z" fill={near}/>
              <rect x="609" y="442" width="12" height="12" fill={sun}/>
            </g>}
            {art === "flight" && <path fill={near} d="M527 148q45 12 88 51 48 -26 98 -15 -65 7 -104 45 -29 -44 -82 -81ZM394 216q23 9 49 27 23 -13 50 -7 -31 2 -54 22 -20 -26 -45 -42ZM644 96q22 4 48 23 20 -10 46 -6 -35 5 -49 19 -18 -24 -45 -36Z"/>}
          </>}
        </>
      )}
    </svg>
  );
}

export function WorkArt({ project: p, animate = false, player = false }: { project: Project; animate?: boolean; player?: boolean }) {
  if (p.art) return <Drawing art={p.art} animate={animate}/>;
  if (p.kind === "video") return <video src={mediaPath(p.id)} preload="metadata" playsInline controls={player} muted={!player} className={player ? "size-full object-contain" : "size-full object-cover"} aria-label={p.title}/>;
  return <span className="relative block size-full"><Image unoptimized fill loading={player ? "eager" : "lazy"} src={mediaPath(p.id)} alt={p.title} className={player ? "object-contain" : "object-cover"}/></span>;
}
