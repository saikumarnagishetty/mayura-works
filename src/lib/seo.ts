import { services } from "@/content/services";
import { brand, founderDefaults, type SiteContent } from "@/content/site";
import { siteUrl } from "./env";

export const socialLinks = (c: SiteContent) =>
  (
    [
      ["Instagram", c.social_instagram],
      ["LinkedIn", c.social_linkedin],
      ["YouTube", c.social_youtube],
      ["Facebook", c.social_facebook],
      ["WhatsApp", c.social_whatsapp],
    ] as const
  )
    .filter(([, url]) => /^https:\/\//.test(url))
    .map(([label, url]) => ({ label, url }));

export function organizationJsonLd(c: SiteContent) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "ProfessionalService"],
        "@id": `${siteUrl}/#organization`,
        name: brand.name,
        url: siteUrl,
        email: c.contact_email,
        slogan: brand.tagline,
        description: c.hero_intro,
        logo: `${siteUrl}/icon.svg`,
        image: `${siteUrl}/og.jpg`,
        areaServed: "IN",
        founder: founderDefaults.map((f) => ({ "@type": "Person", name: f.name, jobTitle: f.role })),
        sameAs: socialLinks(c).map((s) => s.url),
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Services",
          itemListElement: services.map((s) => ({
            "@type": "Offer",
            itemOffered: { "@type": "Service", name: s.name, url: `${siteUrl}/services/${s.slug}` },
          })),
        },
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: brand.name,
        publisher: { "@id": `${siteUrl}/#organization` },
        inLanguage: "en-IN",
      },
    ],
  };
}

/** JSON for a script tag. Escaping "<" stops any content from closing the tag early. */
export const jsonLd = (data: unknown) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });
