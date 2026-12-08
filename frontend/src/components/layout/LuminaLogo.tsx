interface LuminaLogoProps {
  size?: number;
  showText?: boolean;
  className?: string;
}

export function LuminaMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Raios superiores */}
      <g stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
        <line x1="60" y1="8" x2="60" y2="20" />
        <line x1="46" y1="12" x2="50" y2="22" />
        <line x1="74" y1="12" x2="70" y2="22" />
        <line x1="33" y1="19" x2="40" y2="27" />
        <line x1="87" y1="19" x2="80" y2="27" />
        <line x1="22" y1="29" x2="31" y2="34" />
        <line x1="98" y1="29" x2="89" y2="34" />
      </g>

      {/* Olho */}
      <path
        d="M32 42C40 31.5 49.5 27.5 60 27.5C70.5 27.5 80 31.5 88 42C80 51.5 70.5 55.5 60 55.5C49.5 55.5 40 51.5 32 42Z"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinejoin="round"
      />
      <circle cx="60" cy="41.5" r="10" stroke="currentColor" strokeWidth="2.8" />
      <circle cx="60" cy="41.5" r="6.2" fill="currentColor" />
      <circle cx="57.4" cy="38.8" r="2" fill="#FFFBF2" />

      {/* Raios inferiores */}
      <g stroke="currentColor" strokeWidth="2.8" strokeLinecap="round">
        <line x1="60" y1="60" x2="60" y2="68" />
        <line x1="49" y1="59" x2="46" y2="66" />
        <line x1="71" y1="59" x2="74" y2="66" />
      </g>

      {/* Livro aberto */}
      <path
        d="M60 76C49 70 35 68 22 70L16 99C31 96.5 47 98.5 60 104C73 98.5 89 96.5 104 99L98 70C85 68 71 70 60 76Z"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinejoin="round"
      />
      <line x1="60" y1="76" x2="60" y2="104" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />

      {/* Capa externa / borda inferior das folhas */}
      <path
        d="M14 82L10 107C28 104.5 46 106.5 55.5 110.5C57.5 112 62.5 112 64.5 110.5C74 106.5 92 104.5 110 107L106 82"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Linhas sutis nas páginas */}
      <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.85">
        <path d="M29 82H45" />
        <path d="M27 89H43" />
        <path d="M75 82H91" />
        <path d="M77 89H93" />
      </g>
    </svg>
  );
}

export default function LuminaLogo({ size = 40, showText = true, className = "" }: LuminaLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        style={{ width: size, height: size }}
        className="grid shrink-0 -rotate-6 place-items-center rounded-[14px] bg-[#F7C948] text-[#1A1726] shadow-[4px_4px_0_#B79AFF]"
      >
        <LuminaMark size={Math.round(size * 0.74)} className="rotate-6" />
      </span>
      {showText && (
        <span className="font-serif text-2xl font-black tracking-tight text-foreground">
          Lumina
        </span>
      )}
    </span>
  );
}
