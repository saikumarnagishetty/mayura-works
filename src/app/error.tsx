"use client";

import { useEffect } from "react";
import { brand } from "@/content/site";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="wrap grid min-h-svh content-center py-20">
      <h1 className="display display-lg max-w-[14ch]">This page stopped working</h1>
      <p className="lede mt-6 max-w-[42ch]">Load it again. If it keeps happening, email <a className="text-link" href={`mailto:${brand.email}`}>{brand.email}</a>{error.digest ? ` and mention code ${error.digest}` : ""}.</p>
      <div className="mt-9 flex flex-wrap gap-4">
        <button type="button" className="btn btn-gold" onClick={reset}>Load again</button>
        {/* a full page load on purpose: it clears whatever state caused the error */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="btn btn-line" href="/">Go to the home page</a>
      </div>
    </main>
  );
}
