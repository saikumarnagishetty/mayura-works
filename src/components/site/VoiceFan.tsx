const SIDE = 6; // feathers on each side of the middle one

/**
 * The peacock's fan. It opens as the call connects, and each voice runs outward from the
 * middle feather to the edges: CallAgent sets --v0 (now) to --v6 (a moment ago) on a parent.
 */
export function VoiceFan({ open }: { open: number }) {
  const feathers = Array.from({ length: SIDE * 2 + 1 }, (_, i) => i - SIDE).sort((a, b) => Math.abs(b) - Math.abs(a));
  return (
    <svg viewBox="0 0 360 172" aria-hidden className="voice-fan block w-full" style={{ "--fan": open } as React.CSSProperties}>
      {feathers.map((n) => (
        <g key={n} className="fan-feather" style={{ "--turn": `${n * 13}deg`, "--v": `var(--v${Math.abs(n)}, 0)` } as React.CSSProperties}>
          <path d="M180 170V62" stroke="#d4af37" strokeOpacity="0.55" strokeWidth="1.1" />
          <path d="M180 120C166 104 163 88 168 70M180 120C194 104 197 88 192 70M180 138C168 126 162 112 160 98M180 138C192 126 198 112 200 98" stroke="#008f72" strokeOpacity="0.6" strokeWidth="1" fill="none" />
          <g className="fan-eye">
            <path d="M180 74C163 62 163 30 180 24C197 30 197 62 180 74Z" fill="#06302f" stroke="#d4af37" strokeWidth="1.3" />
            <path d="M180 68C168 59 168 38 180 34C192 38 192 59 180 68Z" fill="#008f72" />
            <path d="M180 63C172 57 172 45 180 42C188 45 188 57 180 63Z" fill="#1649a5" />
            <ellipse cx="180" cy="55" rx="3.4" ry="4.6" fill="#050706" />
            <path className="fan-light" d="M180 74C163 62 163 30 180 24C197 30 197 62 180 74Z" fill="#f4dc94" />
          </g>
        </g>
      ))}
    </svg>
  );
}
