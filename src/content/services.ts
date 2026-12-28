export type Service = {
  slug: string;
  name: string;
  /** One line, used in lists, on the feather and as the meta description opener. */
  line: string;
  description: string[];
  benefits: { title: string; text: string }[];
  useCases: string[];
  deliverables: string[];
  /** Feather accent, always from the brand palette. */
  hue: string;
};

export const services: Service[] = [
  {
    slug: "website-development",
    name: "Website Development",
    line: "Fast, search-ready websites that turn visitors into enquiries.",
    description: [
      "We design and build websites around one question: what should a visitor do next? Every page is written, laid out and measured to move people towards that action.",
      "You get a site that loads quickly on mobile data, is easy to update yourself, and is ready for search engines from the first day.",
    ],
    benefits: [
      { title: "Loads fast on mobile data", text: "Pages are kept light, so customers on an average phone are not left waiting." },
      { title: "Built to be found", text: "Clean structure, local search basics and correct metadata are part of the build." },
      { title: "You stay in control", text: "Change text, photos and offers yourself without calling a developer." },
    ],
    useCases: [
      "A clinic that wants appointment requests from its website",
      "A manufacturer replacing a printed catalogue with a searchable one",
      "A local store that needs its first proper online presence",
    ],
    deliverables: ["Sitemap and page plan", "Custom design for mobile and desktop", "Developed and tested website", "Content editing access", "Analytics setup", "Handover session and guide"],
    hue: "#1649A5",
  },
  {
    slug: "ai-automation",
    name: "AI Automation",
    line: "Repeated office work, handled quietly in the background.",
    description: [
      "Most teams lose hours to copying details between WhatsApp, spreadsheets and email. We map that work, then automate the parts a machine can do reliably.",
      "Each automation has clear rules, a record of what it did, and a person who gets asked when something looks unusual.",
    ],
    benefits: [
      { title: "Hours back every week", text: "Data entry, reminders and follow-ups run without anyone remembering to do them." },
      { title: "Fewer slips", text: "Details are captured once and reused, instead of being typed again in three places." },
      { title: "Always reviewable", text: "Every automated step is logged, and you decide which ones need approval." },
    ],
    useCases: [
      "Reading invoices from email and filing them into a sheet",
      "Sending payment reminders before and after a due date",
      "Sorting incoming enquiries by urgency and assigning them",
    ],
    deliverables: ["Process map of current work", "Automation plan with priorities", "Working automations connected to your tools", "Activity log", "Exception handling rules", "Team training"],
    hue: "#008F72",
  },
  {
    slug: "ai-voice-agents",
    name: "AI Voice Agents and Receptionists",
    line: "Every call answered, in the language your customer speaks.",
    description: [
      "A voice agent picks up when your team cannot. It answers common questions, takes bookings and passes on anything that needs a person, with a written summary.",
      "We script it around your business, test it with real call situations, and make sure callers are always told they are speaking with an AI assistant.",
    ],
    benefits: [
      { title: "No missed calls", text: "Lunch hours, evenings and busy counters stop costing you customers." },
      { title: "Local languages", text: "Conversations can be designed for Telugu, Hindi and English callers." },
      { title: "Clean handover", text: "Your team gets the caller's name, number and reason in one message." },
    ],
    useCases: ["Appointment booking for clinics and salons", "Order status calls for shops and distributors", "First response for property and admission enquiries"],
    deliverables: ["Call flow and script", "Configured voice agent", "Calendar or CRM connection", "Call summaries to your team", "Test call report", "Monthly tuning option"],
    hue: "#005F73",
  },
  {
    slug: "mobile-app-development",
    name: "Mobile App Development",
    line: "Android and iOS apps people keep on their phones.",
    description: [
      "We build apps when an app is the right answer: repeat use, offline work, notifications or the camera. If a website would serve you better, we will say so.",
      "One shared codebase covers Android and iPhone, which keeps the build and later changes affordable.",
    ],
    benefits: [
      { title: "One build, two platforms", text: "Shared code means features arrive on Android and iOS together." },
      { title: "Works with weak signal", text: "Important screens keep working offline and sync when the network returns." },
      { title: "Store-ready", text: "Listings, screenshots and release steps for both stores are handled with you." },
    ],
    useCases: ["A loyalty app for a restaurant or retail chain", "A field app for sales or delivery staff", "A member app for a gym, institute or community"],
    deliverables: ["Clickable prototype", "Android and iOS app", "Admin panel where needed", "Push notifications", "Store listing assets", "Release support"],
    hue: "#1649A5",
  },
  {
    slug: "cinematic-video-editing",
    name: "Cinematic Video Editing",
    line: "Footage shaped into a story worth finishing.",
    description: [
      "Editing decides whether people stay. We cut for rhythm first, then build the sound, colour and titles that make a small shoot feel considered.",
      "Send us raw footage or an idea. We deliver finished versions sized for each place you plan to post them.",
    ],
    benefits: [
      { title: "Stronger openings", text: "The first seconds are cut to earn the rest of the watch." },
      { title: "One shoot, many videos", text: "A single session becomes reels, a longer film and short ads." },
      { title: "A recognisable look", text: "Colour, type and sound stay consistent from video to video." },
    ],
    useCases: ["Brand films for a launch or anniversary", "Reels and Shorts from longer interviews", "Product and event highlight films"],
    deliverables: ["Edit plan or storyboard", "Colour grade", "Sound design and mix", "Titles and captions", "Versions for each platform", "Project files on request"],
    hue: "#D4AF37",
  },
  {
    slug: "social-media-management",
    name: "Social Media Management",
    line: "A steady, recognisable presence without the daily scramble.",
    description: [
      "We plan, make and publish your content each month, and reply in your voice. You approve the calendar once instead of thinking about posts every morning.",
      "Each month closes with a plain report: what was posted, what worked and what changes next.",
    ],
    benefits: [
      { title: "Consistency", text: "Posts go out on schedule, even in your busiest weeks." },
      { title: "Your voice, kept", text: "Tone and visual rules are written down so every post sounds like you." },
      { title: "Decisions from data", text: "Next month's plan follows what your audience responded to." },
    ],
    useCases: ["A salon that wants weekly reels and offers", "An institute announcing admissions and results", "A founder building a personal profile"],
    deliverables: ["Monthly content calendar", "Designed posts and reels", "Captions and hashtags", "Scheduling and publishing", "Comment and message handling", "Monthly report"],
    hue: "#008F72",
  },
  {
    slug: "digital-marketing-meta-ads",
    name: "Digital Marketing and Meta Ads",
    line: "Ad budgets pointed at people likely to buy.",
    description: [
      "We plan campaigns on Facebook and Instagram around a clear cost per enquiry. Creative, audience and landing page are worked on together, because one weak link wastes the rest.",
      "You own the ad account and see the same numbers we do.",
    ],
    benefits: [
      { title: "Clear cost per lead", text: "Spending is judged on enquiries and sales, not on likes." },
      { title: "Tested creative", text: "Several versions run small before the budget goes to the strongest." },
      { title: "Full transparency", text: "Accounts, data and audiences stay in your name." },
    ],
    useCases: ["Filling weekday slots for a clinic or salon", "Promoting a new store in a 10 km radius", "Collecting enquiries for a course or property"],
    deliverables: ["Campaign strategy", "Ad creative and copy", "Pixel and conversion setup", "Audience structure", "Weekly optimisation", "Results dashboard"],
    hue: "#005F73",
  },
  {
    slug: "branding-graphic-design",
    name: "Branding and Graphic Design",
    line: "An identity people recognise before they read the name.",
    description: [
      "A brand is a set of decisions made once and kept. We define the name's voice, the mark, colours and type, then show how they behave on real things: a signboard, a bill, a phone screen.",
      "You receive files and rules simple enough for any printer or designer to follow.",
    ],
    benefits: [
      { title: "Instant recognition", text: "Everything from the shop front to the invoice looks like one business." },
      { title: "Less rework", text: "Clear rules mean new designs stop starting from zero." },
      { title: "Ready for print and screen", text: "Every file format you will be asked for is included." },
    ],
    useCases: ["A new business preparing to open", "An established shop refreshing a dated look", "Packaging for a product range"],
    deliverables: ["Brand strategy note", "Logo system", "Colour and type system", "Stationery and social templates", "Signage or packaging design", "Brand guide"],
    hue: "#D4AF37",
  },
  {
    slug: "seo-business-growth",
    name: "SEO and Business Growth",
    line: "Be there when nearby customers search for what you sell.",
    description: [
      "Search growth is patient work: fixing what blocks your site, answering the questions buyers ask, and keeping your business listing complete and active.",
      "We do not promise a ranking position. We agree on the measures that matter, then report them every month.",
    ],
    benefits: [
      { title: "Customers with intent", text: "Search visitors arrive already looking for your service." },
      { title: "Value that builds", text: "A useful page keeps bringing enquiries long after it is published." },
      { title: "Local visibility", text: "Your map listing, reviews and local pages work together." },
    ],
    useCases: ["A dental clinic competing in one part of the city", "A shop that wants more direction requests", "A service company expanding to new towns"],
    deliverables: ["Technical audit and fixes", "Keyword and page plan", "Written and optimised pages", "Business listing setup", "Review request system", "Monthly growth report"],
    hue: "#1649A5",
  },
  {
    slug: "custom-software-development",
    name: "Custom Software Development",
    line: "Software that fits how your business already works.",
    description: [
      "When spreadsheets stretch too far and ready-made software almost fits, we build the system you need: billing, stock, bookings, staff, reports.",
      "We release in small working stages, so you use the first part early and steer what follows.",
    ],
    benefits: [
      { title: "Fits your process", text: "Screens follow the steps your team already knows." },
      { title: "One source of truth", text: "Sales, stock and payments stop living in separate files." },
      { title: "Yours to keep", text: "You own the code and the data." },
    ],
    useCases: ["Billing and stock for a distributor", "Membership and fee tracking for a gym", "A client portal for a service business"],
    deliverables: ["Requirements document", "System and database design", "Web application", "Role-based access", "Data migration", "Documentation and support plan"],
    hue: "#008F72",
  },
];

export const serviceBySlug = (slug: string) => services.find((s) => s.slug === slug);
