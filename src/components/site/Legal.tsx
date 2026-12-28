import type { SiteContent } from "@/content/site";
import { Footer } from "./Footer";

export type LegalSection = { title: string; body: (string | string[])[] };

/** Plain, readable layout for the privacy policy and the terms. Lists are arrays. */
export function Legal({ title, updated, intro, sections, content }: { title: string; updated: string; intro: string; sections: LegalSection[]; content: SiteContent }) {
  return (
    <div id="top">
      <main id="main" className="wrap pt-40 pb-28">
        <h1 className="display display-lg">{title}</h1>
        <p className="mt-6 text-mute">Last updated on {updated}</p>
        <p className="lede mt-8 max-w-[62ch]">{intro}</p>
        <div className="mt-16 max-w-[68ch] space-y-12">
          {sections.map((s) => (
            <section key={s.title}>
              <h2 className="display display-sm">{s.title}</h2>
              <div className="mt-4 space-y-4 text-ivory/88">
                {s.body.map((b, i) => typeof b === "string"
                  ? <p key={i}>{b}</p>
                  : <ul key={i} className="list-disc space-y-1.5 pl-6 marker:text-gold">{b.map((x) => <li key={x}>{x}</li>)}</ul>)}
              </div>
            </section>
          ))}
          <p>Questions? Write to <a className="text-link" href={`mailto:${content.contact_email}`}>{content.contact_email}</a>.</p>
        </div>
      </main>
      <Footer content={content} />
    </div>
  );
}
