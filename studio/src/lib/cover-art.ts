import { illustrationOf, productArtwork } from "./starters/product-art";

/** Small editorial illustrations. Only numbers and internal palette values reach the SVG. */
const palettes = [
  ["#161535", "#8a73ff", "#f5b8ff", "#78f8ff"],
  ["#361733", "#e45646", "#ffe6a4", "#ffac70"],
  ["#062f40", "#047d91", "#b6ffcd", "#e9fa7c"],
  ["#0e2147", "#2881ff", "#9cfcff", "#eee8fe"],
  ["#421844", "#c23f94", "#ffa9b8", "#ffde92"],
  ["#122e2c", "#4d8d67", "#ebffb8", "#f9dfa8"],
];

const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join("");

export function coverArt(file: string): string | undefined {
  if (file.length > 320 || !/^[a-z0-9/_.-]+\.(?:jpg|jpeg|png|avif|webp|svg)$/i.test(file)) return;
  const product = illustrationOf("/brand/art/" + file);
  if (product) return productArtwork(product);
  const id = file.split("/").pop()!.split(".")[0];
  let seed = 2166136261;
  for (const c of id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  const special = ["image", "video", "cinema", "audio", "effects", "editor"].indexOf(id);
  const kind = special < 0 ? seed % 6 : special;
  const [ink, shade, light, accent] = palettes[special < 0 ? (seed >>> 8) % palettes.length : special];
  const x = 376 + ((seed >>> 12) % 104);
  const tilt = (seed % 35) - 17;
  let motif: string;
  switch (kind) {
    case 0:
      motif = `<circle r="143" fill="url(#sun)"/>` + repeat(20, (i) =>
        `<path d="M-670 ${40+i*8} Q-265 ${-130+i*8} -100 ${14+i*7} T320 ${-60+i*10}" stroke="${light}" stroke-width="2" fill="none"/>`);
      break;
    case 1:
      motif = repeat(19, (i) => `<rect x="${-220+i*13}" y="-108" width="144" height="242" rx="18" transform="rotate(${i*3-34})" fill="url(#sun)" stroke="${ink}" stroke-width="1.5"/>`);
      break;
    case 2:
      motif = `<circle r="124" fill="${accent}"/>` + repeat(7, (i) =>
        `<path fill="${i%2 ? shade : ink}" opacity="${0.36+i*0.1}" d="M-650 310V${120-i*14} L${-116+i*30} ${-100+i*34} l90 54 144 -105 316 105V310Z"/>`);
      break;
    case 3:
      motif = repeat(58, (i) => {
        const height = Math.round((1+Math.sin(i*0.31 + seed%4))*48+45+40*Math.sin(i*0.66));
        return `<rect x="${i*12-448}" y="${-height}" width="8" height="${2*height}" rx="4" fill="url(#sun)"/>`;
      });
      break;
    case 4:
      motif = repeat(34, (i) => `<ellipse rx="174" ry="72" fill="none" stroke="${i%4 ? light : accent}" stroke-width="2" transform="rotate(${i*5.3}) translate(28 0)"/>`);
      break;
    default:
      motif = repeat(10, (i) => `<path d="M-290 0 0 -82 202 0 0 82Z" fill="url(#sun)" stroke="${ink}" transform="translate(0 ${110-i*24})"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 420" width="720" height="420" preserveAspectRatio="xMidYMid slice">
<defs>
<radialGradient id="sky" cx="74%" cy="26%" r="84%"><stop stop-color="${shade}"/><stop offset="1" stop-color="${ink}"/></radialGradient>
<linearGradient id="sun" x2="0.32" y2="1"><stop stop-color="${accent}"/><stop offset=".38" stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></linearGradient>
</defs><path d="M0 0H720V420H0Z" fill="url(#sky)"/><g transform="translate(${x} 192) rotate(${tilt})">${motif}</g></svg>`;
}
