import { useId } from "react";

// Original color studies of a coastal railway. Shared geometry keeps the framing
// consistent as the viewer changes the light.
export function RailStudy({ hour }: { hour: number }) {
  const id = useId();
  const [sky, air, water, far, near, ink, sun] = [
    ["#172640", "#bb7e7b", "#ce825b", "#a16150", "#413344", "#151624", "#ffe8b2"],
    ["#0b2042", "#586aa2", "#203a61", "#4e5481", "#282f57", "#0d1129", "#dbeafa"],
    ["#2f525a", "#e5d4a1", "#86a6a0", "#8f8876", "#2f5153", "#102631", "#fffbd4"],
  ][hour]!;
  return <svg viewBox="0 0 1440 920" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id={id+"air"} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor={sky}/><stop offset=".33" stopColor={air}/><stop offset=".55" stopColor={sun}/><stop offset=".58" stopColor={water}/><stop offset="1" stopColor={sky}/>
      </linearGradient>
      <radialGradient id={id+"sun"}><stop stopColor={sun} stopOpacity=".82"/><stop offset="1" stopColor={sun} stopOpacity="0"/></radialGradient>
      <pattern id={id+"windows"} width="12" height="16" patternUnits="userSpaceOnUse"><rect width="7" height="8" fill={sun}/></pattern>
      <pattern id={id+"arches"} width="182" height="370" patternUnits="userSpaceOnUse">
        <path d="M0 370V0H182V370H167V176A76 85 0 0 0 15 176V370Z" fill={ink}/>
      </pattern>
    </defs>
    <rect width="1440" height="920" fill={"url(#"+id+"air)"}/>
    <circle cx="799" cy="294" r="379" fill={"url(#"+id+"sun)"}/>
    <circle cx="799" cy="294" r={hour===1?39:94} fill={sun}/>
    {Array.from({ length: 37 }, (_, i) => <ellipse key={i} cx={i*263%1440} cy={100+i*31%297} rx={47+i*39%212} ry={1+i*3%7} fill={i%3?air:sun} opacity=".18" />)}
    <path fill={far} d="M0 451V311L169 201 218 234 269 227 487 370 605 306 688 355 710 352 811 381 980 254 1015 271 1111 214 1243 325 1345 240 1440 312V507H0Z"/>
    <path fill={near} opacity=".72" d="M0 527V213L219 323 340 301 586 435 709 419 773 450 1048 328 1090 354 1298 241 1440 284V521Z"/>
    {Array.from({ length: 128 }, (_, i) => {
      const h=21+(i*37%81)*(1+Math.cos(i*.11));
      return <g key={i} transform={"translate("+i*12+" "+(525-h)+")"}>
        <rect width={14+i%16} height={h} fill={i%4?near:ink}/>
        <rect y="6" width="14" height={Math.round(h*.61)} opacity={i%5*.13} fill={"url(#"+id+"windows)"}/>
      </g>;
    })}
    {Array.from({ length: 120 }, (_, i) => <path key={i} d={"M"+(i*47%1440)+" "+(526+i*67%330)+"h"+(i*23%154)} stroke={i%5?air:sun} opacity=".42" strokeWidth={1+i%4}/>)}
    <g transform="translate(-48 515) rotate(-5)">
      <rect width="1640" height="370" fill={"url(#"+id+"arches)"}/>
      {Array.from({ length: 7 }, (_, i) => <g key={i} transform={"translate("+i*155+" 0)"}>
        <path fill={ink} d="M0 0V-45Q0 -50 5 -50H123Q134 -50 137 -40L157 -8V0Z"/>
        <rect y="-32" x="7" width="125" height="12" fill={"url(#"+id+"windows)"}/>
        <path stroke={air} strokeWidth="2" d="M0 -10H146"/>
        {i===6 && <path d="M149 -21L324 -32V4L154 -15Z" fill={sun} opacity=".68"/>}
      </g>)}
      <path d="M0 -98H1670M0 -101H1670" stroke={ink} strokeWidth="1.3"/>
      {Array.from({ length: 8 }, (_, i) => <path key={i} stroke={ink} strokeWidth="6" d={"M"+(i*224+12)+" 0V-122h24"}/>)}
    </g>
    <path fill={ink} d="M0 437L304 505 389 675 622 779 792 750 1055 653 1230 487 1440 300V920H0Z"/>
  </svg>;
}
