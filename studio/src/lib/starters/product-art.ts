/** Original product studies used for both the starter card and the saved product. */
const art = {
  bottle: "/brand/art/kit-seaglass.svg",
  bag: "/brand/art/kit-cognac.svg",
} as const;
export type Illustration = keyof typeof art;

export function productArtPath(id: string) {
  switch (id) {
    case "ads.maison-verre":
    case "c2a.eau-de-verre":
    case "mk.perfume-moss":
      return art.bottle;
    case "ads.studio-marlow":
    case "c2a.marlow-bag":
    case "mk.bag-packshot":
      return art.bag;
  }
}

export function illustrationOf(src: string): Illustration | undefined {
  return src === art.bottle ? "bottle" : src === art.bag ? "bag" : undefined;
}

const glass = `
<defs>
  <linearGradient id="glass">
    <stop stop-color="#276057"/><stop offset=".05" stop-color="#5d9b8c"/>
    <stop offset=".13" stop-color="#eaefbf"/><stop offset=".28" stop-color="#99cab3"/>
    <stop offset=".76" stop-color="#65a68e"/><stop offset=".89" stop-color="#2c766c"/>
    <stop offset=".96" stop-color="#c5e8c6"/><stop offset="1" stop-color="#13483d"/>
  </linearGradient>
  <linearGradient id="cap" y2=".2">
    <stop stop-color="#73451f"/><stop offset=".22" stop-color="#f2d7ac"/>
    <stop offset=".65" stop-color="#b27036"/><stop offset="1" stop-color="#573719"/>
  </linearGradient>
  <linearGradient id="water" x2=".15" y2="1">
    <stop stop-color="#b9e0be"/><stop offset=".54" stop-color="#5ead94"/>
    <stop offset=".83" stop-color="#398674"/><stop offset="1" stop-color="#13463f"/>
  </linearGradient>
</defs>
<rect x="414" y="249" width="132" height="131" fill="url(#glass)" rx="15"/>
<path d="M420 310 H540 C549 366 673 322 688 443 V769 Q688 818 630 818 H330 Q272 818 272 769 V443 C287 322 411 366 420 310Z" fill="url(#glass)" stroke="#478772" stroke-width="4"/>
<rect x="310" y="398" width="340" height="376" rx="54" fill="url(#water)"/>
<path d="M319 433 Q339 418 384 422 T630 428" stroke="#e2f1bd" fill="none" stroke-width="7"/>
<path d="M305 712 V455 Q302 374 426 360 M318 794 Q482 811 637 791" fill="none" stroke="#ffffe8" stroke-opacity=".66" stroke-width="11" stroke-linecap="round"/>
<rect x="351" y="483" width="258" height="220" rx="4" fill="#fffee5"/>
<rect x="362" y="494" width="236" height="198" fill="none" stroke="#c6a15c" stroke-width="3"/>
<g transform="translate(480 573)" fill="#225746">
  <path d="M0 0 Q-50 -20 -42 -58 Q-5 -42 0 0 M0 0 Q17 -53 53 -49 Q45 -10 0 0 M0 33 Q-17 -6 -57 -8 Q-48 33 0 33 M0 33 Q63 30 61 -12 Q20 -9 0 33"/>
  <path d="M-2 51 V-7" stroke="#225746" stroke-width="4"/>
</g>
<path d="M410 650 H550 M441 663 H519" stroke="#b69857" stroke-width="5"/>
<rect x="407" y="269" width="146" height="39" rx="8" fill="url(#gold)"/>
<rect x="374" y="167" width="212" height="107" rx="12" fill="url(#cap)"/>
<path d="M389 178 H574 M389 260 H574" stroke="#572806" stroke-opacity=".4" stroke-width="4"/>`;

const leather = `
<defs>
  <linearGradient id="body" x2=".6" y2="1">
    <stop stop-color="#b56534"/><stop offset=".54" stop-color="#91401f"/><stop offset="1" stop-color="#54200f"/>
  </linearGradient>
  <linearGradient id="flap" x2=".7" y2="1">
    <stop stop-color="#f1a467"/><stop offset=".62" stop-color="#bd5e2d"/><stop offset="1" stop-color="#8c341a"/>
  </linearGradient>
</defs>
<g stroke-linecap="round" fill="none">
  <path d="M321 420 Q328 201 478 204 T639 420" stroke="#44190f" stroke-width="44"/>
  <path d="M321 420 Q328 201 478 204 T639 420" stroke="url(#flap)" stroke-width="32"/>
  <path d="M321 420 Q328 201 478 204 T639 420" stroke="#efb47a" stroke-width="3" stroke-dasharray="8 7"/>
</g>
<path d="M218 391 H742 L806 763 Q813 801 770 804 H190 Q157 801 157 769Z" fill="url(#body)" stroke="#572211" stroke-width="6"/>
<path d="M232 445 H727 L777 765 Q780 783 763 782 H198 Q184 781 185 765Z" fill="none" stroke="#da844d" stroke-width="3" stroke-dasharray="7 6"/>
<path d="M235 389 H728 L760 511 Q757 626 480 645 Q209 628 198 510Z" fill="#471904" fill-opacity=".7"/>
<path d="M241 373 H719 Q745 372 749 397 L764 480 Q777 600 480 622 Q183 600 196 480 L211 397 Q213 372 241 373Z" fill="url(#flap)" stroke="#732911" stroke-width="6"/>
<path d="M228 396 L212 484 Q210 583 480 604 Q750 583 748 484 L732 396Z" fill="none" stroke="#f5c28e" stroke-width="3" stroke-dasharray="7 6"/>
<g fill="url(#gold)" stroke="#67381b" stroke-width="5">
  <rect x="285" y="352" width="83" height="55" rx="9"/><rect x="592" y="352" width="83" height="55" rx="9"/>
  <rect x="428" y="552" width="104" height="110" rx="17"/>
  <rect x="439" y="592" width="82" height="27" rx="10"/>
</g>
<path d="M301 345 H349 V378 H301Z M611 345 H659 V378 H611Z" fill="#8c341a"/>`;

export function productArtwork(kind: Illustration): string {
  const bottle = kind === "bottle";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 960" width="960" height="960">
    <defs>
      <linearGradient id="room" x2=".92" y2=".54"><stop stop-color="${bottle ? "#305e53" : "#9d5547"}"/><stop offset=".63" stop-color="${bottle ? "#cfe7ca" : "#f1c0a1"}"/><stop offset="1" stop-color="#fff6da"/></linearGradient>
      <linearGradient id="gold"><stop stop-color="#6d461c"/><stop offset=".25" stop-color="#e5b766"/><stop offset=".43" stop-color="#fff7cd"/><stop offset=".68" stop-color="#ad651d"/><stop offset="1" stop-color="#ffe29a"/></linearGradient>
      <radialGradient id="shadow"><stop stop-color="#1f130e" stop-opacity=".75"/><stop offset="1" stop-color="#1f130e" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="960" height="960" fill="url(#room)"/>
    <path fill="#fffbe7" opacity=".36" d="M0 507 L457 0 H622 L0 703 Z M0 724 L664 0 H822 L202 724 Z"/>
    <path fill="#fffbe7" opacity=".64" d="M0 644 L960 570 V960 H0Z"/>
    <g transform="translate(168 159) scale(.65)">
      <ellipse cx="412" cy="805" rx="409" ry="66" fill="url(#shadow)"/>
      ${bottle ? glass : leather}
    </g>
  </svg>`;
}
