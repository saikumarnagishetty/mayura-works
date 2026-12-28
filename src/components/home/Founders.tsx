"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import type { Founder } from "@/content/site";

/** Photos that exist in /public/founders, listed when the site is built (see next.config.ts). */
const localPhotos = (process.env.NEXT_PUBLIC_FOUNDER_PHOTOS ?? "").split(",").filter(Boolean);

const photoFor = (f: Founder) => {
  if (!f.photo_url) return null;
  if (!f.photo_url.startsWith("/founders/")) return f.photo_url;
  return localPhotos.includes(f.photo_url.slice("/founders/".length)) ? f.photo_url : null;
};

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("");
const plume = [0.22, 0.8, 0.24, 1] as const;

function Portrait({ founder, index, mx, my }: { founder: Founder; index: number; mx: MotionValue<number>; my: MotionValue<number> }) {
  const photo = photoFor(founder);
  const side = index - 1;
  const rotateY = useTransform(mx, [-1, 1], [side * -9 - 7, side * -9 + 7]);
  const rotateX = useTransform(my, [-1, 1], [5, -5]);
  const x = useTransform(mx, [-1, 1], [-16, 16]);
  const y = useTransform(my, [-1, 1], [-10, 10]);
  const light = useTransform(() => `radial-gradient(75% 60% at ${50 + mx.get() * 34}% ${26 + my.get() * 20}%, rgb(245 242 234 / .17), transparent 70%)`);
  const links = founder.links.filter((l) => /^https:\/\//.test(l.url));

  return (
    <motion.figure className="founder" initial="off" whileInView="on" viewport={{ once: true, amount: 0.35 }} style={{ marginTop: `calc(${[0, 1, 0.4][index] ?? 0} * var(--stagger, 0rem))` }}>
      <motion.div className="relative aspect-[3/4.1] [transform-style:preserve-3d]" style={{ rotateY, rotateX }}>
        <div className="absolute inset-0 overflow-hidden bg-ink-2 [clip-path:url(#founder-arch)]">
          <div aria-hidden className="founder-back absolute inset-0" data-index={index} />
          {photo ? (
            <motion.div className="absolute -inset-5" style={{ x, y }}>
              <Image src={photo} alt={`Portrait of ${founder.name}`} fill sizes="(max-width: 768px) 90vw, 30vw" quality={85} className="object-cover" />
            </motion.div>
          ) : (
            <motion.span aria-hidden className="display founder-initials foil absolute inset-0 grid place-items-center" style={{ x, y }}>{initials(founder.name)}</motion.span>
          )}
          <motion.div aria-hidden className="absolute inset-0" style={{ background: light }} />
          <motion.div
            aria-hidden className="absolute inset-0 origin-bottom bg-ink"
            variants={{ off: { scaleY: 1 }, on: { scaleY: 0 } }}
            transition={{ duration: 1.5, delay: 0.15 + index * 0.16, ease: plume }}
          />
        </div>
        {/* The gold edge is drawn from the foot of the frame upwards. */}
        <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible [transform:translateZ(26px)]" viewBox="0 0 300 410" preserveAspectRatio="none" fill="none">
          <motion.path
            d="M0.5 409.5V96C0.5 40 44 0.5 150 0.5S299.5 40 299.5 96V409.5Z"
            stroke="#D4AF37" strokeWidth="1.4" vectorEffect="non-scaling-stroke"
            variants={{ off: { pathLength: 0 }, on: { pathLength: 1 } }}
            transition={{ duration: 1.9, delay: index * 0.16, ease: [0.5, 0, 0.2, 1] }}
          />
        </svg>
      </motion.div>
      <figcaption className="mt-7">
        <h3 className="display display-md">{founder.name}</h3>
        <p className="mt-2 text-gold">{founder.role}</p>
        {founder.bio && <p className="mt-3 max-w-[40ch] text-ivory/82">{founder.bio}</p>}
        {links.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-5">
            {links.map((l) => (
              <li key={l.url}>
                <a className="text-link inline-block py-1.5" href={l.url} target="_blank" rel="noopener">{l.label}<span className="sr-only"> of {founder.name}</span></a>
              </li>
            ))}
          </ul>
        )}
      </figcaption>
    </motion.figure>
  );
}

export function Founders({ founders }: { founders: Founder[] }) {
  const still = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const mx = useSpring(x, { stiffness: 60, damping: 18 });
  const my = useSpring(y, { stiffness: 60, damping: 18 });

  const track = (e: React.PointerEvent) => {
    if (still || e.pointerType === "touch") return;
    x.set((e.clientX / window.innerWidth) * 2 - 1);
    y.set((e.clientY / window.innerHeight) * 2 - 1);
  };

  return (
    <section id="founders" data-section="founders" aria-labelledby="founders-title" className="relative py-36 md:py-48">
      <div aria-hidden className="absolute inset-0 -z-[5] bg-deep/45" />
      {/* the same arch as the gold edge below, as a clip */}
      <svg aria-hidden width="0" height="0" className="absolute"><clipPath id="founder-arch" clipPathUnits="objectBoundingBox"><path d="M0 1V.2341C0 .0975 .1467 0 .5 0S1 .0975 1 .2341V1Z" /></clipPath></svg>
      <div className="wrap" onPointerMove={track}>
        <h2 id="founders-title" className="display display-lg max-w-[13ch]">The three minds behind the work</h2>
        <div className="mt-16 grid gap-x-12 gap-y-20 [perspective:1600px] md:grid-cols-3 md:[--stagger:5.5rem]">
          {founders.map((f, i) => <Portrait key={f.slug} founder={f} index={i} mx={mx} my={my} />)}
        </div>
      </div>
    </section>
  );
}
