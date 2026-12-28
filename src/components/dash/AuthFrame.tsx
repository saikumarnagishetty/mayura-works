import Image from "next/image";
import Link from "next/link";
import { Wordmark } from "@/components/Mark";

/** Sign-in and password pages: one bay of the hall, and one quiet panel. */
export function AuthFrame({ title, intro, children, foot }: { title: string; intro?: string; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <main className="relative grid min-h-dvh content-center overflow-clip px-4 py-24">
      <Image src="/textures/bay.webp" alt="" fill priority sizes="100vw" quality={75} className="-z-10 object-cover" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-deep/45" />
      <Link href="/" aria-label="MAYURA WORKS, home" className="absolute top-6 left-5 md:left-10"><Wordmark /></Link>
      <div className="mx-auto w-full max-w-[27rem] rounded-2xl border border-line bg-ink-2/96 p-7 sm:p-9">
        <h1 className="display display-md">{title}</h1>
        {intro && <p className="mt-3 text-mute">{intro}</p>}
        <div className="mt-7">{children}</div>
        {foot && <div className="mt-7 border-t border-line pt-5 text-[1.02rem]">{foot}</div>}
      </div>
    </main>
  );
}
