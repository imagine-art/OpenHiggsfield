import type { LaunchMode } from "@/lib/launch-draft";
import css from "./launch.module.css";

// Original artwork. Each layer is drawn at the current viewport's resolution.
export function Scene({ mode, tag }: { mode: LaunchMode; tag: string }) {
  const video = mode === "video";
  const edit = mode === "edit";
  const main = video ? "#f18952" : edit ? "#dfa8d3" : "#60baca";
  const rim = video ? "#ffde8c" : edit ? "#fff1bd" : "#d5f1de";
  const sea = video ? "#27283c" : edit ? "#2d1b46" : "#14344c";
  const ref = (name: string) => "url(#" + tag + name + ")";
  const x = edit ? 1014 : video ? 428 : 1049;
  const y = edit ? 399 : 227;
  return <svg className={css.scene} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id={tag+"s"} x2="0" y2="1">
        <stop stopColor={sea}/><stop offset=".46" stopColor={main}/><stop offset=".62" stopColor={rim}/>
        <stop offset=".64" stopColor={main}/><stop offset="1" stopColor="#0b1725"/>
      </linearGradient>
      <radialGradient id={tag+"glow"}><stop stopColor="#fff6db"/><stop offset=".28" stopColor={rim} stopOpacity=".6"/><stop offset="1" stopColor={main} stopOpacity="0"/></radialGradient>
      <linearGradient id={tag+"metal"} x1=".18" x2=".88" y2="1">
        <stop stopColor={rim}/><stop offset=".03" stopColor={main}/><stop offset=".33" stopColor={sea}/><stop offset=".48" stopColor="#050b16"/>
        <stop offset=".52" stopColor={main}/><stop offset=".545" stopColor={rim}/><stop offset=".63" stopColor={sea}/><stop offset=".95" stopColor="#050b16"/><stop offset="1" stopColor={rim}/>
      </linearGradient>
      <radialGradient id={tag+"glass"} fx=".2" fy=".13">
        <stop stopColor="#fff" stopOpacity=".99"/><stop offset=".28" stopColor={main} stopOpacity=".4"/>
        <stop offset=".72" stopColor={sea} stopOpacity=".86"/><stop offset=".94" stopColor={main} stopOpacity=".7"/><stop offset="1" stopColor={rim}/></radialGradient>
      <linearGradient id={tag+"petal"} x1="1" y1="1" x2="0" y2="0">
        <stop stopColor="#332354" /><stop offset=".35" stopColor="#a46891"/><stop offset=".68" stopColor="#f7c6b6"/><stop offset="1" stopColor="#fff6cc"/>
      </linearGradient>
      <pattern id={tag+"dust"} width="197" height="139" patternUnits="userSpaceOnUse">
        {Array.from({length:22},(_,i)=><circle key={i} cx={(i*73)%197} cy={(i*i*79)%139} r={0.35+(i%6)/9} fill="#fdf9dc" opacity={0.22+(i%4)/6}/>)}
      </pattern>
    </defs>
    <rect width="1440" height="900" fill={ref("s")}/>
    <rect width="1440" height="390" fill={ref("dust")} opacity=".65"/>
    <circle cx={x} cy={y} r="628" fill={ref("glow")}/>
    {!edit && <>
      <g fill="none" stroke={rim} strokeWidth=".8" opacity=".45" transform={"rotate(-26 "+x+" "+y+")"}>
        <ellipse cx={x} cy={y} rx="696" ry="112"/><ellipse cx={x} cy={y} rx="581" ry="211"/>
        <circle cx={x-546} cy={y+73} r="6" fill={rim}/>
      </g>
      <g className={video ? css.drifting : undefined}>
        <circle cx={x} cy={y} r={video?125:174} fill={ref(video?"glass":"metal")}/>
        <circle cx={x-265} cy={y-112} r="36" fill={ref("glass")}/>
        <circle cx={x+327} cy={y+69} r="46" fill={ref("metal")}/>
        <circle cx={x+265} cy={y+162} r="9" fill={rim}/>
      </g>
      <path d="M0 332Q89 345 138 405T311 487L404 435L509 510L712 550L880 478L927 498L1100 410L1220 474L1440 345V579H0Z" fill={sea} opacity=".47"/>
      <path d="M0 451Q148 340 261 465T703 546Q1113 528 1213 422T1440 241V583H0Z" fill={sea} opacity=".75"/>
      <g fill={rim} opacity=".28">
        {Array.from({length:100},(_,i)=><ellipse key={i} cx={(i*271)%1440} cy={584+(i*i*149)%342} rx={18+(i*27)%178} ry={0.4+i%3*0.36}/>)}
      </g>
      <g fill={ref("metal")}>
        <path d="M0 87L99 186L156 463L268 546L344 646L0 705Z"/>
        <path d="M1440 56L1210 323L1174 538L1001 648L1440 764Z"/>
        <path d="M422 368L468 359L490 592L445 600Z"/>
      </g>
      <path d="M0 620L356 685L467 804L891 835L1033 717L1258 692L1440 522V900H0Z" fill="#0a1422" opacity=".89"/>
      {video && <g className={css.sail}>
        <path d="M1090 565L1138 490L1124 568Z" fill="#fee9ca"/><path d="M1138 492V569L1164 569Z" fill="#f3a85f"/>
        <path d="M1080 574H1173L1154 586H1092Z" fill={sea}/>
      </g>}
    </>}
    {edit && <g transform="translate(1010,410) rotate(-22)">
      <circle r="455" fill={ref("glass")} opacity=".78"/>
      {Array.from({length:34},(_,i)=><g key={i} transform={"rotate("+137.508*i+") scale("+(1.25-i/34)+")"}>
        <path d="M-10 45C-94-30-220-258-54-390Q36-470 106-345C177-190 74 2-10 45Z" fill={ref("petal")} stroke="#ffe4d9" strokeWidth=".6"/>
        <path d="M-10 45Q59-188-54-390C-4-185-30-150-10 45Z" fill="#e8aec0" opacity=".6"/>
        {[-1,1].map(sign=><path key={sign} transform={"scale("+sign+",1)"} stroke="#fff5ea" opacity=".5" fill="none" d="M0 18Q136-173 38-333"/>)}
      </g>)}
      <circle r="52" fill={ref("metal")}/>
    </g>}
  </svg>;
}
