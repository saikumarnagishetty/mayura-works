"use client";

const barbs = [8, 13, 18, 23, 28, 33, 38];

/** A small quill that lifts off when pressed and carries the page back up. */
export function BackToTop() {
  const lift = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.currentTarget.querySelector("svg")?.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: "translateY(-46px) rotate(14deg)", opacity: 0, offset: 0.7 },
        { transform: "translateY(20px)", opacity: 0, offset: 0.71 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 1500, easing: "cubic-bezier(.3,.6,.2,1)" },
    );
  };
  return (
    <a href="#top" className="group flex items-center gap-4 py-2 font-[540]" onClick={lift}>
      <span className="group-hover:text-gold">Back to top</span>
      <svg viewBox="0 0 24 56" className="h-14 w-6 transition-transform duration-500 group-hover:-translate-y-1.5" fill="none" aria-hidden>
        <path d="M12 54C12 40 12 24 12 3" stroke="#D4AF37" strokeWidth="1.4" strokeLinecap="round" />
        {barbs.map((y, i) => (
          <path
            key={y}
            d={`M12 ${y + 6}C8 ${y + 4} 5 ${y + 1} ${4 + i * 0.3} ${y - 3}M12 ${y + 6}C16 ${y + 4} 19 ${y + 1} ${20 - i * 0.3} ${y - 3}`}
            stroke="#D4AF37" strokeOpacity={0.85 - i * 0.07} strokeWidth="1" strokeLinecap="round"
          />
        ))}
      </svg>
    </a>
  );
}
