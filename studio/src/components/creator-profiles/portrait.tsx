import { useId } from "react";
import type { Drawing } from "./plan";

const skin = [
  ["#f2b06f", "#ce6044", "#923b3f"], ["#a95f42", "#763628", "#48222b"],
  ["#f8c9b2", "#d58c76", "#8f414f"], ["#d27d54", "#aa4e39", "#661f36"],
];
const coats = [
  ["#136570", "#37b39d"], ["#922f40", "#f3553e"], ["#42285e", "#936cd6"], ["#bb7226", "#ffbf48"],
];
const backdrops = [
  ["#144256", "#27abac", "#f2fcdd"], ["#80274c", "#f67e4f", "#ffefa7"],
  ["#1a3054", "#835b9d", "#e3bdff"], ["#d58352", "#ffda9f", "#fff3d3"],
];

export function Portrait({ look }: { look: Drawing }) {
  const id = "p" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [light, mid, dark] = skin[look.face];
  const [ink, cloth] = coats[look.dress];
  const [night, hue, sun] = backdrops[look.background];
  const curls = look.hair === 2;
  return <svg viewBox="0 0 720 900" role="img" aria-label="Illustrated portrait preview" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id={id + "sky"} x1="0" x2=".65" y1="1" y2="0"><stop stopColor={night}/><stop offset="1" stopColor={hue}/></linearGradient>
      <linearGradient id={id + "skin"} x2="1" y2=".45"><stop stopColor={light}/><stop offset=".56" stopColor={light}/><stop offset="1" stopColor={mid}/></linearGradient>
    </defs>
    <rect width="720" height="900" fill={"url(#" + id + "sky)"}/>
    <circle cx="302" cy="384" r="281" fill={sun}/>
    <circle cx="302" cy="384" r="300" stroke={sun} strokeWidth="2" fill="none"/>
    <path d="M0 647L395 521 720 623V900H0Z" fill={night} opacity=".42"/>
    <path d="M0 721L140 652 461 741 720 613V900H0Z" fill={night}/>
    <g fill="#241e33">
      {look.hair === 0 && <path d="M160 307Q124 494 94 537Q40 607 116 670Q53 750 153 836L591 812Q676 765 604 676Q706 620 614 547L550 242Z" />}
      {look.hair === 1 && <g><ellipse cx="463" cy="163" rx="116" ry="111"/><path d="M419 78Q545 59 551 198M396 94Q535 92 539 170" fill="none" stroke="#ab585d" strokeWidth="5"/></g>}
      <ellipse cx="358" cy="370" rx="210" ry="237" />
      {curls && [[172,300],[207,233],[275,184],[357,159],[434,170],[513,205],[545,277],[551,363]].map(([cx,cy]) => <circle key={cx} cx={cx} cy={cy} r="68"/>)}
    </g>
    <path d="M260 518L236 686 375 798 515 681 457 496Z" fill={mid}/>
    <path d="M265 541L246 640Q298 717 436 570L465 527Z" fill={dark}/>
    <path d="M92 900Q76 704 241 653L351 751 491 637Q694 683 714 900Z" fill={ink}/>
    <path d="M230 640L352 751 295 824 179 713ZM488 622L352 751 403 831 556 686Z" fill={cloth}/>
    <path d="M342 764L352 900M568 741Q611 815 602 900" fill="none" stroke={cloth} strokeWidth="5"/>
    <ellipse cx="512" cy="433" rx="51" ry="67" fill={mid} transform="rotate(14 512 433)"/>
    <path d="M515 422Q562 383 522 464" fill="none" stroke={dark} strokeWidth="13" strokeLinecap="round"/>
    <path d="M186 346Q177 271 286 221Q426 169 505 305L499 452Q481 543 392 601Q322 648 247 597Q176 537 177 420Z" fill={"url(#" + id + "skin)"}/>
    <path d="M356 437L414 402 487 425 474 478 394 523 358 481Z" fill={mid} opacity=".35"/>
    <path d="M289 386L264 460 310 473 321 456 292 443Z" fill={mid}/>
    <path d="M265 461L300 469" stroke={dark} strokeWidth="6" strokeLinecap="round"/>
    <g fill="#241e33">
      <path d="M180 357Q203 330 265 352L268 365Q220 350 180 366ZM336 350Q421 316 463 368Q402 347 335 364Z" />
      {look.hair === 0 && <path d="M161 378Q132 263 226 195Q411 76 526 288L499 414Q451 302 384 248Q329 320 167 314Z"/>}
      {look.hair === 1 && <path d="M168 353Q263 230 364 230Q385 279 510 347L513 226Q278 64 186 264Z"/>}
      {curls && <path d="M153 277Q186 358 245 296Q308 344 348 276Q393 325 453 291Q480 349 512 349L501 225 316 158Z"/>}
      {look.hair === 3 && <path d="M138 304Q115 157 333 130Q513 122 573 293L477 334Q413 282 411 217Q323 318 138 304"/>}
    </g>
    <g fill="#fff6e0"><path d="M184 395Q221 360 263 397Q224 424 184 395"/><path d="M344 394Q388 354 440 390Q396 426 344 394"/></g>
    {[219,386].map((cx) => <g key={cx}><ellipse cx={cx} cy="393" rx="13" ry="16" fill="#191827"/><circle cx={cx-3} cy="387" r="4" fill="#fff"/></g>)}
    <path d="M181 393Q220 361 262 396M345 391Q391 354 443 390" fill="none" stroke="#241e33" strokeWidth="8" strokeLinecap="round"/>
    <path d="M254 510L297 495 318 502 341 495 397 502Q329 588 254 510Z" fill="#ad3049"/>
    <path d="M260 510Q330 527 395 502" stroke="#631f31" strokeWidth="5" fill="none"/>
    {look.glasses && <g stroke="#23253d" strokeWidth="11" fill="none">
      <circle cx="220" cy="401" r="68"/><circle cx="391" cy="399" r="77"/>
      <path d="M287 390Q296 380 315 389M468 374L526 393" />
    </g>}
    <path d="M532 497L546 561 517 591 507 558Z" fill="#ffe69d"/>
    <path d="M221 234Q263 155 391 168M229 218Q291 129 431 169M261 226Q296 176 355 179" stroke="#f59077" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".48"/>
  </svg>;
}
