"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Mark, Wordmark } from "@/components/Mark";

const items = [
  ["services", "Services"],
  ["ideas", "Idea Lab"],
  ["founders", "Founders"],
  ["process", "Process"],
] as const;

type SectionLinkProps = { id: string; className?: string; children: React.ReactNode; onClick?: () => void };

/** On the home page a hash link glides there. From any other page it is a normal navigation. */
export function SectionLink({ id, className, children, onClick }: SectionLinkProps) {
  const home = usePathname() === "/";
  return home ? (
    <a href={`#${id}`} className={className} onClick={onClick}>{children}</a>
  ) : (
    <Link href={`/#${id}`} className={className} onClick={onClick}>{children}</Link>
  );
}

export function Nav() {
  const menu = useRef<HTMLDialogElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const close = () => menu.current?.close();
  // clear over the opening view, shaded once content starts passing underneath
  useEffect(() => {
    const paint = () => { if (shade.current) shade.current.style.opacity = String(Math.min(1, window.scrollY / 240)); };
    paint();
    window.addEventListener("scroll", paint, { passive: true });
    return () => window.removeEventListener("scroll", paint);
  }, []);
  return (
    <header className="behind-intro pointer-events-none fixed inset-x-0 top-0 z-40">
      <a href="#main" className="skip-link pointer-events-auto">Skip to content</a>
      <div ref={shade} aria-hidden className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-ink from-25% via-ink/80 via-60% to-transparent opacity-0" />
      <div className="wrap relative flex h-20 items-center justify-between md:h-24">
        <Link href="/" className="pointer-events-auto" aria-label="MAYURA WORKS, home"><Wordmark /></Link>
        <nav aria-label="Main" className="pointer-events-auto hidden items-center gap-9 lg:flex">
          {items.map(([id, label]) => (
            <SectionLink key={id} id={id} className="py-2 transition-colors hover:text-gold">{label}</SectionLink>
          ))}
          <Link href="/client" className="py-2 transition-colors hover:text-gold">Client login</Link>
          <SectionLink id="enquiry" className="btn btn-line min-h-11! px-6!">Start a project</SectionLink>
        </nav>
        <button type="button" className="pointer-events-auto -mr-2 min-h-12 px-3 font-[560] lg:hidden" onClick={() => menu.current?.showModal()}>Menu</button>
      </div>
      <dialog ref={menu} data-lenis-prevent aria-label="Menu" className="pointer-events-auto m-0 h-dvh max-h-none w-screen max-w-none bg-ink-2 text-ivory backdrop:bg-ink">
        <div className="wrap flex h-full flex-col">
          <div className="flex h-20 shrink-0 items-center justify-between">
            <Mark className="h-9 w-auto" />
            <button type="button" className="-mr-2 min-h-12 px-3 font-[560]" onClick={close}>Close</button>
          </div>
          <nav aria-label="Main, mobile" className="flex flex-1 flex-col justify-center gap-2 pb-16">
            {items.map(([id, label]) => (
              <SectionLink key={id} id={id} onClick={close} className="display display-lg py-2">{label}</SectionLink>
            ))}
            <div className="mt-8 flex flex-wrap items-center gap-6">
              <SectionLink id="enquiry" onClick={close} className="btn btn-gold">Start a project</SectionLink>
              <Link href="/client" className="text-link py-3" onClick={close}>Client login</Link>
            </div>
          </nav>
        </div>
      </dialog>
    </header>
  );
}
