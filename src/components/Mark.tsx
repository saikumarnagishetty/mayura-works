/** Three eyes, one shaft: three founders growing from a single quill. */
const drop = (top: number, w: number) => {
  const h = 46 - top;
  return `M24 46C${24 - w * 1.3} ${46 - h * 0.2} ${24 - w * 1.22} ${top} 24 ${top}C${24 + w * 1.22} ${top} ${24 + w * 1.3} ${46 - h * 0.2} 24 46Z`;
};

export function Mark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 48 70" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title} fill="none">
      <path d={drop(2, 20)} stroke="#D4AF37" strokeWidth="1.7" />
      <path d={drop(11, 14)} fill="#008F72" />
      <path d={drop(20, 8.6)} fill="#1649A5" />
      <path d={drop(29, 4)} fill="#050706" />
      <path d="M24 45C24 54 23.4 62 21.6 68.5" stroke="#D4AF37" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <Mark className="h-9 w-auto" />
      <span className="font-display text-[1.18rem] leading-none tracking-[0.02em]">MAYURA WORKS</span>
    </span>
  );
}
