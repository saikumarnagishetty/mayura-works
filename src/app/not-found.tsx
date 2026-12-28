import Image from "next/image";
import Link from "next/link";
import { Wordmark } from "@/components/Mark";

export default function NotFound() {
  return (
    <main className="wrap relative flex min-h-svh flex-col overflow-clip py-10">
      <Link href="/" aria-label="MAYURA WORKS, home" className="w-fit"><Wordmark /></Link>
      <Image src="/textures/feather-flat.webp" alt="" width={320} height={1920} loading="eager" className="absolute top-[8%] right-[12%] -z-10 h-[88%] w-auto rotate-[24deg] opacity-45 max-md:right-[-6%]" />
      <div className="my-auto">
        <h1 className="display display-xl max-w-[8ch]">This feather has drifted</h1>
        <p className="lede mt-6 max-w-[36ch]">The page you asked for is not here. It may have moved, or the link may have a typing mistake.</p>
        <div className="mt-9 flex flex-wrap gap-4">
          <Link href="/" className="btn btn-gold">Go to the home page</Link>
          <Link href="/services" className="btn btn-line">See all services</Link>
        </div>
      </div>
    </main>
  );
}
