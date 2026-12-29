import Link from "next/link";
import { ArrowRight, Images } from "lucide-react";
import css from "./board-brand.module.css";

// Five original color studies show one lighting direction across different subjects.
function Study({ index }: { index: number }) {
  const id = "study-" + index;
  const turn = [9, 40, 137, 22, 76][index];
  const tint = ["#a2d1cb", "#b46d46", "#bd8465", "#ffdb8a", "#51858c"][index];
  return (
    <svg aria-hidden="true" className={css.study} viewBox="0 0 228 300">
      <defs>
        <linearGradient id={id} gradientTransform={`rotate(${turn} .5 .5)`}>
          <stop stopColor="#0c232d" />
          <stop offset=".53" stopColor={tint} />
          <stop offset="1" stopColor="#ffe6bb" />
        </linearGradient>
        <radialGradient id={id + "a"} cx="76%" cy="20%" r="78%">
          <stop stopColor="#ffe7b5" />
          <stop offset=".5" stopColor={tint} />
          <stop offset="1" stopColor="#15343c" />
        </radialGradient>
      </defs>
      <path fill={`url(#${id})`} d="M0 0h228v300H0z" />
      {index === 0 && <>
        <circle cx="110" cy="100" r="41" fill="#ffebbe" />
        <path fill="#24535b" d="M0 152l52-21 44 25 27-17 105 39v122H0z" />
        <path fill="#162f36" d="M0 185l108-25 120 36v104H0z" />
        <path fill="#f6b77d" d="M109 171l-8 23 8 28-31 78H57l46-79-6-28z" />
      </>}
      {index === 1 && <>
        <path d="M0 0h105v300H0z" fill="#f4c184" opacity=".3" />
        <path d="M0 0l210 300H0z" fill="#202427" opacity=".56" />
        <ellipse cx="89" cy="221" rx="102" ry="17" fill="#152325" opacity=".55" />
        <path fill={`url(#${id}a)`} d="M93 218q-39-26-5-86 23-30 12-80h33q-9 58 15 83 28 59-5 83z" />
        <ellipse cx="116" cy="51" rx="17" ry="4" fill="#292d2d" stroke="#efc184" />
      </>}
      {index === 2 && <>
        <path fill="#14343c" d="M0 0h228v300H0z" />
        <path d="M36 300V111a78 78 0 0 1 156 0v189" fill={`url(#${id})`} />
        <circle cx="139" cy="122" r="32" fill="#ffdf94" />
        <path d="M36 180l22-15 70 17 64-12v130H36z" fill="#61372d" />
        <path d="M36 172l63 22 93-9v115H36z" fill="#bc714a" />
        {[0, 1, 2, 3, 4, 5].map(i => <rect key={i} x={18-i*4} y={206+i*16} width={192+i*8} height="12" fill={`url(#${id})`} />)}
      </>}
      {index === 3 && <>
        <path d="M0 77Q165 96 228 1v299H0z" fill="#15313a" />
        {[0, 1, 2, 3, 4, 5].map(i => <path key={i} transform={`translate(${20*i} ${14*i})`} d="M5 300Q60 58 228 45v255z" fill={`url(#${id}a)`} />)}
      </>}
      {index === 4 && <>
        <path fill="#183c45" d="M0 147h228v153H0z" />
        {[0, 1, 2, 3].map(i => <ellipse key={i} cx={123-i*12} cy={166-i*20} rx={66-i*10} ry={52-i*8} fill={`url(#${id}a)`} />)}
        <path stroke="#87bfc1" strokeWidth="2" opacity=".36" d="M0 192h89m-26 11h71m-21 7h115m-169 9h67m42 29h60" />
      </>}
    </svg>
  );
}

export function MoodboardIntro() {
  return (
    <div role="main" className={css.intro}>
      <div className={css.stack} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((index) => <Study key={index} index={index} />)}
      </div>
      <h1>Give your images a shared look</h1>
      <p>Collect five or more pictures with similar light, colors or textures. Arrange them on a moodboard, save the collages locally and reuse the look in Image.</p>
      <div className={css.actions}>
        <Link href="/moodboards?create=1"><Images size={18} />Start a moodboard</Link>
        <Link href="/moodboards">Browse moodboards<ArrowRight size={16} /></Link>
      </div>
    </div>
  );
}
