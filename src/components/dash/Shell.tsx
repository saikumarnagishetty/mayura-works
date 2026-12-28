"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { signOut } from "@/app/auth/actions";
import { Mark } from "@/components/Mark";

export type NavItem = readonly [href: string, label: string, count?: number];

/** Side navigation on a wide screen, a menu on a narrow one. Shared by /admin and /client. */
export function Shell({ home, title, items, person, children }: { home: string; title: string; items: NavItem[]; person: string; children: React.ReactNode }) {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (menu.current) menu.current.open = false; }, [path]);
  const nav = (
    <ul className="space-y-0.5">
      {items.map(([href, label, count]) => {
        const on = href === home ? path === home : path === href || path.startsWith(`${href}/`);
        return (
          <li key={href}>
            <Link href={href} aria-current={on ? "page" : undefined} className="flex min-h-11 items-center justify-between rounded-lg px-3 text-ivory/82 hover:bg-ivory/8 hover:text-ivory aria-[current]:bg-ivory/10 aria-[current]:font-[560] aria-[current]:text-gold">
              {label}
              {count ? <span className="tnum rounded-full bg-gold px-2 text-[0.88rem] leading-6 font-[600] text-ink">{count}</span> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
  const foot = (
    <div className="border-t border-line pt-4">
      <p className="truncate px-3 text-[0.95rem] text-mute">{person}</p>
      <form action={signOut.bind(null, home)}><button className="min-h-11 w-full rounded-lg px-3 text-start hover:bg-ivory/8">Sign out</button></form>
      <Link href="/" className="flex min-h-11 items-center rounded-lg px-3 hover:bg-ivory/8">View website</Link>
    </div>
  );
  const brand = (
    <Link href={home} className="flex items-center gap-3 px-3 py-2">
      <Mark className="h-8 w-auto" />
      <span className="font-display text-[1.12rem] leading-tight">MAYURA WORKS<span className="block font-sans text-[0.98rem] text-mute">{title}</span></span>
    </Link>
  );
  return (
    <div className="dash min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#main" className="skip-link">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh flex-col justify-between gap-6 overflow-y-auto border-e border-line bg-ink-2/80 p-4 lg:flex">
        <div className="space-y-6">{brand}<nav aria-label="Dashboard">{nav}</nav></div>
        {foot}
      </aside>
      <details ref={menu} className="sticky top-0 z-30 border-b border-line bg-ink-2 lg:hidden">
        <summary className="flex list-none items-center justify-between px-3 py-1 [&::-webkit-details-marker]:hidden"><Mark className="h-8 w-auto" /><span className="min-h-11 px-3 py-2.5 font-[560]">Menu</span></summary>
        <nav aria-label="Dashboard, mobile" className="max-h-[80dvh] space-y-4 overflow-y-auto px-3 pb-5">{nav}{foot}</nav>
      </details>
      <main id="main" className="mx-auto w-full max-w-[84rem] px-4 py-8 sm:px-8 lg:py-10">{children}</main>
    </div>
  );
}
