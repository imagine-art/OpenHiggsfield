import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { LaunchHeader } from "@/components/launch/launch";
import css from "@/components/launch/launch.module.css";
import styles from "./storyboard.module.css";

export const metadata = {
  title: "Storyboard planner",
  description: "Plan scenes, make illustrated frames with your own models and take your selection to a timeline.",
};

const tasks = [
  ["Frame a product", "Plan a close-up, a reveal and a final shot that gives the product room to breathe.", "/storyboard/start/storyboard.perfume-ad"],
  ["Build suspense", "Cut from a wide view to a small detail that changes what the audience knows.", "/storyboard/start/storyboard.heist"],
  ["Explore a location", "Use one palette across a wide view, a portrait and a landscape.", "/storyboard/start/storyboard.capri-swim"],
  ["Sketch an illustration", "Use paint, masks and transparent layers to make a visual reference for your next board.", "/layers"],
  ["Revise a still", "Change light, weather or one detail before it becomes the visual anchor for a sequence.", "/edit"],
  ["Block a shot", "Place people and objects on the stage. Preview the camera path before rendering it.", "/cinema"],
  ["Add movement", "Choose a saved frame as the opening for a moving shot.", "/video"],
  ["Plan a narrated series", "Carry a visual treatment and narration settings across episodes.", "/faceless"],
  ["Time the sequence", "Line up your chosen frames. Set their duration and mix in speech or sound.", "/editor"],
];

const answers = [
  ["Can I plan before connecting a model?", "Yes. Type an idea, choose a frame count and select Plan frames locally. Edit or rearrange the suggestions before you make pictures."],
  ["How do I keep a character consistent?", "Attach the same reference picture to the board. Use one you have permission to use. Each later frame also depends on the preceding picture."],
  ["Can I replace just one picture?", "Use Retake on a completed frame or Retry after a failed attempt. The take picker keeps earlier versions available. Retaking a picture leaves the later pictures alone."],
  ["What can I do with the result?", "Pick the frames you want and send them to Editor for a timed sequence. Add transitions, captions and sound, then export an MP4."],
  ["Where do the pictures come from?", "Choose a model on your computer or your connected GPU. If you choose an external provider, its own terms and prices apply. Demo mode produces placeholders."],
];

function Landscape({ shot }: { shot: number }) {
  const sky = "harbor-sky-" + shot;
  const sun = 92 + (shot * 53) % 260;
  const scale = 0.6 + (shot % 3) * 0.47;
  const x = shot % 2 ? 286 : 125;
  return (
    <svg viewBox="0 0 480 300" aria-hidden="true" className={styles.image} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={sky} x2="0" y2="1">
          <stop stopColor="#234663" />
          <stop offset=".64" stopColor="#ef9973" />
          <stop offset="1" stopColor="#ffc394" />
        </linearGradient>
      </defs>
      <g style={{ filter: "hue-rotate(" + (Math.floor(shot / 3) % 4) * 30 + "deg)" }}>
        <path d="M0 0H480V300H0Z" fill={"url(#" + sky + ")"} />
        <circle cx={sun} cy={114 + shot % 4 * 21} r={36 + shot % 4 * 13} fill="#ffe5ad" />
        <path d="M0 176L36 158 77 165 130 144 157 149 198 168 268 146 326 157 380 148 430 125 480 133V214H0Z" fill="#775665" opacity=".8" />
        <path d="M0 200L58 188 136 194 179 186 232 199 317 170 348 173 430 153 480 162V227H0Z" fill="#314257" />
        <path d="M0 203H480V300H0Z" fill="#446172" />
        {Array.from({ length: 20 }, (_, i) => (
          <path key={i} d={`M${sun - i * 2 + i % 4 * 11} ${205 + i * 4}h${(i * 5) % 42 + 8}`} stroke="#fac19a" strokeWidth={i % 3 + 1} opacity=".63" />
        ))}
        <g transform={`translate(${x},224) scale(${scale})`}>
          <path d="M-96 18L-51 -1 -32 -4 -2 -2 22 -9 68 11 108 17 45 21 -74 21Z" fill="#182437" />
          <path d="M-18 0L-10 -113H10L18 0Z" fill="#f3d29a" />
          <path d="M-18 0L-11 -113H-3L-4 0ZM-14 -47L-13 -68H14L15 -47Z" fill="#933e3e" />
          <path d="M-17 -111H17V-119H-17ZM-13 -119V-139H13V-119ZM-19 -139L0 -152 19 -139Z" fill="#172639" />
          <path d="M-9 -123V-135H9V-123" fill="#ffe29d" />
          <path d="M2 -129L230 -168V-115Z" fill="#ffe5b1" opacity=".2" />
        </g>
        <path d="M0 244L91 267 164 269 218 296 356 279 428 255 480 249V300H0Z" fill="#101725" />
      </g>
    </svg>
  );
}

function Start() {
  return <Link className={styles.start} href="/storyboard">Plan a storyboard <ArrowRight size={19} /></Link>;
}

export default function Page() {
  return <div className={css.page}>
    <LaunchHeader />
    <main className={styles.main}>
      <section className={styles.hero}>
        <h1>From a story idea<br />to the first frame</h1>
        <p>Build a storyboard with your models. Keep your cast and setting consistent, explore alternate takes and choose the final sequence.</p>
        <Start />
        <div className={styles.reel} role="img" aria-label="A lighthouse at sunset in three different framings">
          {[0, 1, 2].map((i) => <div key={i}><Landscape shot={i} /><span>0{i + 1}</span></div>)}
        </div>
      </section>
      <section className={styles.section}>
        <h2>Plan the sequence<br />in three steps</h2>
        <ol className={styles.grid}>
          <li><strong>01 · Describe the scene</strong><p>Start from a single idea or give each shot its own short description.</p></li>
          <li><strong>02 · Attach a reference</strong><p>Add a picture of your subject. Pick a look and set the frame shape.</p></li>
          <li><strong>03 · Pick your takes</strong><p>Keep your favorite versions. Change their order and move the selection into the Editor.</p></li>
        </ol>
      </section>
      <section className={styles.section}>
        <h2>Try a story or a tool</h2>
        <div className={styles.grid}>
          {tasks.map(([name, desc, target], i) => <article key={target}>
            <Link href={target}>
              <Landscape shot={i + 3} />
              <div><h3>{name}<ArrowUpRight size={21} /></h3><p>{desc}</p></div>
            </Link>
          </article>)}
        </div>
      </section>
      <section className={styles.section}>
        <h2>Before you start</h2>
        {answers.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        <Start />
      </section>
    </main>
  </div>;
}
