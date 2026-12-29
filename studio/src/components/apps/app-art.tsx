import type { AppDestination } from "@/lib/app-destinations";

const artColours = {
  camera: ["#133339", "#5aefbc", "#efa040"],
  face: ["#543649", "#fea66e", "#f55e58"],
  film: ["#2b183c", "#b798fe", "#fe6a88"],
  light: ["#183454", "#6d92fd", "#f8b950"],
  scene: ["#12455e", "#ffd583", "#fb8362"],
  style: ["#534856", "#dfc8eb", "#a658e6"],
};

// A small library of original paper illustrations. The colourways separate the tools within each collection.
export function AppArt({ item }: { item: AppDestination }) {
  const [dark, light, accent] = artColours[item.artwork];
  const angle = Array.from(item.slug).reduce((x, c) => x + c.charCodeAt(0), 0) % 97;
  return (
    <svg aria-hidden viewBox="0 0 400 480" preserveAspectRatio="xMidYMid slice" className="size-full"
      style={{ filter: "hue-rotate(" + (angle - 43) + "deg)" }}>
      <rect width="400" height="480" fill={dark}/>
      {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={190 + i * 6} cy="198" r={340 - i * 18} fill={light} opacity=".075"/>)}
      {item.artwork === "camera" ? (
        <g transform="rotate(-15 200 238)">
          <rect x="47" y="145" width="310" height="203" rx="34" fill="#0c1922" opacity=".6"/>
          <rect x="60" y="133" width="293" height="193" rx="30" fill="#152026"/>
          <path d="M138 151L164 100H242L271 151Z" fill={dark}/>
          <path d="M148 133L162 106H244L260 133Z" fill="#d2e2ed"/>
          <path d="M60 158Q60 133 92 133H321Q353 133 353 163V180H60Z" fill="#e4ebe9"/>
          <rect x="82" y="122" width="46" height="12" rx="3" fill={accent}/>
          <circle cx="307" cy="157" r="11" fill={dark}/>
          {[99, 92, 80, 74, 70, 63, 42, 36].map((r, i) => <circle key={r} cx="208" cy="236" r={r} fill={["#070d1c", "#a7bbbc", dark, light, dark, "#080d19", light, "#153047"][i]}/>)}
          <path d="M158 241Q206 242 213 183Q174 179 158 241Z" fill={light}/>
          <circle cx="222" cy="212" r="10" fill="white"/>
          <path d="M48 74H102M75 47V101M323 340H363M343 320V360" stroke="white" strokeWidth="6"/>
        </g>
      ) : item.artwork === "face" ? (
        <g>
          <circle cx="206" cy="204" r="155" fill={accent}/>
          <path d="M84 394Q8 343 67 194C37 51 179 24 236 67Q324 46 324 170Q391 314 313 392Z" fill="#1f172b"/>
          <path d="M0 480Q2 360 125 332L178 310 258 321Q397 362 400 480Z" fill={light}/>
          <path d="M134 364L159 228H234L260 358Q193 392 134 364Z" fill="#b8635b"/>
          <path d="M116 142L211 85 277 161 285 221Q268 302 221 304 152 300 127 223L98 219Q70 147 121 181Z" fill="#f7b78b"/>
          <path d="M117 130L192 82 246 134Q184 136 145 193 141 261 216 304 135 277 126 223L105 211Z" fill="#d58362"/>
          <path d="M215 101Q147 131 111 183L92 154 148 79 252 78 304 164Q260 172 215 101Z" fill="#1f172b"/>
          <path d="M163 183Q187 166 207 180M245 179Q259 166 275 179" stroke="#3a2033" strokeWidth="7" fill="none" strokeLinecap="round"/>
          <path d="M165 202Q186 183 205 203Q184 215 165 202ZM244 201Q259 184 277 201Q259 211 244 201Z" fill="#fff4dd"/>
          <circle cx="189" cy="200" r="8" fill="#25162a"/><circle cx="262" cy="199" r="7" fill="#25162a"/>
          <path d="M227 201L242 234 221 235" fill="#ce6b57"/>
          <path d="M200 256Q219 245 227 251Q238 245 251 254Q228 276 200 256Z" fill="#ae3944"/>
          <path d="M88 310L208 385 126 423ZM268 314L208 385 281 418Z" fill="#fff2de"/>
          <circle cx="108" cy="231" r="16" fill="#ffdb62"/>
        </g>
      ) : item.artwork === "style" ? (
        <g transform="rotate(8 200 216)">
          <path d="M183 91C185 54 235 60 214 86L200 99V112L83 165H319L200 112" fill="none" stroke="white" strokeWidth="7"/>
          <path d="M55 179L160 121 232 121 343 179 383 374 330 390 290 246 301 420H99L110 246 70 390 17 374Z" fill={accent}/>
          <path d="M160 121L200 173 232 121 260 135 200 262 133 135Z" fill={dark}/>
          <path d="M160 121L200 173 158 209 121 148ZM232 121L200 173 235 209 275 144Z" fill="#fff0c6"/>
          <path d="M141 257V295H176V257ZM221 257V295H256V257Z" stroke={light} fill="none" strokeWidth="4"/>
          <path d="M201 192V416" stroke={light} strokeWidth="2"/>
          {[226, 258, 290, 322, 354].map((y) => <circle key={y} cx="210" cy={y} r="5" fill="white"/>)}
        </g>
      ) : item.artwork === "film" ? (
        <g transform="rotate(-15 200 210)">
          <path d="M-100 96H500V358H-100Z" fill="#151623"/>
          {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${i * 40 - 60} 105h21v15h-21ZM${i * 40 - 60} 331h21v15h-21Z`} fill={light}/>)}
          {[-127, 97, 321].map((x, i) => <g key={x} transform={"translate(" + x + ",135)"}>
            <rect width="206" height="183" fill={[light, accent, light][i]} rx="8"/>
            <circle cx={130 - i * 26} cy="86" r="65" fill={dark}/>
            <path d="M82 48L148 91 82 135Z" fill="white"/>
          </g>)}
        </g>
      ) : item.artwork === "scene" ? (
        <g>
          <circle cx="240" cy="153" r="81" fill={light}/>
          <path d="M-10 267L99 141 167 217 200 195 295 253 400 134V480H0Z" fill={accent}/>
          <path d="M-10 267L99 141 135 182 101 170Z" fill="white"/>
          <path d="M0 195L132 262 212 237 296 271 400 190V480H0Z" fill={dark}/>
          <path d="M0 300H400V444L200 388 141 317Z" fill={light}/>
          <path d="M36 116H94V122H42V171H36ZM313 116H369V171H363V122H313ZM36 291H42V340H94V346H36ZM313 340H363V291H369V346H313Z" fill="white"/>
        </g>
      ) : (
        <g>
          <path d="M0 0H230L380 480H0Z" fill={light}/>
          <path d="M0 0H80L357 480H211Z" fill="white" opacity=".28"/>
          <ellipse cx="180" cy="358" rx="112" ry="30" fill={dark}/>
          <circle cx="194" cy="231" r="116" fill={accent}/>
          {Array.from({ length: 11 }, (_, i) => <ellipse key={i} cx={158 + i * 4} cy={194 + i * 4} rx={59 + i * 3} ry={65 + i * 4} fill="#fff7d5" opacity=".09"/>)}
          <path d="M177 120C240 116 280 280 205 346Q294 338 310 241Q313 125 177 120" fill={dark} opacity=".65"/>
        </g>
      )}
    </svg>
  );
}
