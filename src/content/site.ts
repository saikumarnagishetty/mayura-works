/**
 * Default website copy. The founders can override any of these keys from
 * /admin/content; the database value wins when it exists.
 */
export const siteDefaults = {
  hero_intro: "We build intelligent digital experiences that help businesses grow.",
  about_lines: ["Three creators.", "One vision.", "Endless possibilities."],
  about_story:
    "MAYURA WORKS is three people who do the thinking and the making. One idea passes through three pairs of hands: how it should feel, how it should work, and how it should earn. Nothing is handed to a stranger halfway.",
  about_pillars: [
    { title: "Creativity", text: "Design, film and words that give a business a face people remember." },
    { title: "Technology", text: "Websites, apps, AI and software built to be fast, safe and easy to run." },
    { title: "Business strategy", text: "Every project starts with a number you want to move, and is judged by it." },
  ],
  enquiry_intro:
    "Tell us what you are planning. One of the three founders reads every enquiry and replies by email.",
  contact_email: "wemayuraworks@gmail.com",
  social_instagram: "",
  social_linkedin: "",
  social_youtube: "",
  social_facebook: "",
  social_whatsapp: "",
  /** The AI call agent: "yes" or "no", and extra facts it may tell callers. Set in /admin/calls. */
  agent_on: "yes",
  agent_notes: "",
};

export type SiteContent = typeof siteDefaults;

export const brand = {
  name: "MAYURA WORKS",
  tagline: "Three Minds. Infinite Possibilities.",
  secondary: "From imagination to digital reality.",
  email: "wemayuraworks@gmail.com",
};

export type Founder = {
  slug: string;
  name: string;
  role: string;
  bio: string;
  photo_url: string | null;
  links: { label: string; url: string }[];
};

/** Shown until the founders edit their profiles in /admin/content. */
export const founderDefaults: Founder[] = [
  { slug: "saikumar", name: "Saikumar Nagishetty", role: "Co-Founder", bio: "", photo_url: "/founders/saikumar.jpg", links: [] },
  { slug: "ranjit", name: "Ranjit", role: "Co-Founder", bio: "", photo_url: "/founders/ranjit.jpg", links: [] },
  { slug: "ganesh", name: "Ganesh Ravi Chandhu", role: "Co-Founder", bio: "", photo_url: "/founders/ganesh.jpg", links: [] },
];

export const processStages = [
  { name: "Discovery", text: "We listen first: your customers, your numbers, and what has already been tried.", output: "A written brief you approve" },
  { name: "Strategy", text: "We choose the few things worth doing and agree how success will be measured.", output: "Scope, timeline and a fixed quote" },
  { name: "Design", text: "You see real screens early, on a phone, with your own content in place.", output: "Clickable designs" },
  { name: "Development", text: "We build in short stages and share a private link after each one.", output: "Working builds to try" },
  { name: "Testing", text: "Slow networks, small screens, wrong inputs. We try to break it before anyone else does.", output: "A signed-off checklist" },
  { name: "Launch", text: "We go live at a quiet hour, watch closely, and hand over every login.", output: "Your project, live" },
  { name: "Continuous Support", text: "Updates, fixes and new ideas continue for as long as you want us there.", output: "A named person to call" },
];

export const budgetRanges = [
  "Under ₹25,000",
  "₹25,000 to ₹50,000",
  "₹50,000 to ₹1,00,000",
  "₹1,00,000 to ₹3,00,000",
  "Above ₹3,00,000",
  "Not sure yet",
] as const;
