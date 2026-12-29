import { cn } from "@/lib/utils";

/** Original board illustrations. The cards are drawings, never presented as generated results. */
export function CanvasArt({ sprite = false, className }: { sprite?: boolean; className?: string }) {
  return sprite ? (
    <svg viewBox="0 0 160 160" className={cn("block size-full", className)} aria-hidden>
      <rect width="160" height="160" fill="#ffb46a" />
      <circle cx="80" cy="74" r="60" fill="#ffd17d" />
      <ellipse cx="79" cy="138" rx="47" ry="5" fill="#cf754c" />
      <path fill="#135651" d="M68 109V90H45V82H37V54H45V46H53V54H58V73H68V35H75V27H88V35H96V69H106V53H114V45H122V53H127V78H120V85H96V109Z" />
      <path fill="#3bb088" d="M68 90H45V82H37V54H45V46H53V76H68V35H76V27H87V35H79V103H68ZM96 69H106V53H114V45H122V53H115V75H96Z" />
      <path stroke="#bae66d" strokeWidth="5" d="M74 40V52M74 59V65M43 55V66M112 57V64"/>
      <path fill="#8a383a" d="M47 101H114V114H106V129H99V137H61V129H54V114H47Z" />
      <path fill="#e65a46" d="M47 101H107V109H47ZM54 115H95V129H90V137H61V129H54Z" />
      <path stroke="#fc9770" strokeWidth="5" d="M52 105H69M61 120V128" />
      <path fill="#fff4e1" d="M36 22H40V28H46V32H40V38H36V32H30V28H36ZM128 97H131V101H135V104H131V108H128V104H124V101H128Z"/>
    </svg>
  ) : (
    <svg className={cn("block size-full", className)} viewBox="0 0 240 155" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="240" height="155" fill="#ff9170" />
      <path d="M0 0H240V32L0 55Z" fill="#d8778d" />
      <path d="M0 0H240V14L0 28Z" fill="#716190" />
      <circle cx="152" cy="64" r="34" fill="#ffe899" />
      <path d="M0 94L49 58L88 83L112 76L132 90L198 63L240 89V155H0Z" fill="#b45473" />
      <path d="M0 76L62 96L138 103L199 90L240 60V155H0Z" fill="#553f72" />
      <path d="M0 101H240V155H0Z" fill="#dd8190" />
      <path d="M0 132L103 108L133 116L240 95V155H0Z" fill="#44507d" />
      <path d="M0 155V104L116 155ZM97 155L240 110V155" fill="#16374a" />
      <path d="M45 44Q54 42 59 50Q62 43 72 42M89 34Q93 32 97 37Q101 32 106 33" fill="none" stroke="#47375b" strokeWidth="2" />
      <path d="M103 108H151M112 112H144M121 116H137" stroke="#ffdc98" strokeWidth="2" />
    </svg>
  );
}

export function CanvasBackdrop({ guide = false }: { guide?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className={cn("absolute inset-0", guide ? "bg-[radial-gradient(ellipse_at_top,#09423f_0%,#0b202d_50%,#10171f_88%)]" : "bg-[radial-gradient(ellipse_at_top,#114979_0%,#0c203f_52%,#10171f_91%)]")} />
      <div className={cn("absolute inset-0 bg-[radial-gradient(circle,#a8ebff42_0.7px,transparent_1px)] bg-size-[12px_12px]", guide && "opacity-45")} />
      <div className="absolute inset-0 bg-linear-to-t from-background via-transparent to-transparent" />
    </div>
  );
}
