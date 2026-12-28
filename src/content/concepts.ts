/** Idea Lab concepts. These are demonstrations, not client work, and are labelled as such everywhere. */
export type Concept = {
  slug: string;
  name: string;
  problem: string;
  idea: string;
  hue: string;
};

export const concepts: Concept[] = [
  {
    slug: "dental-receptionist",
    name: "AI receptionist for dental clinics",
    problem: "The phone rings while the dentist is with a patient.",
    idea: "A voice assistant answers, understands the problem, offers a free slot and sends the clinic a short summary.",
    hue: "#0b8f9c",
  },
  {
    slug: "beauty-booking",
    name: "Beauty parlour booking automation",
    problem: "Bookings live in chat threads, and two people arrive at 5 pm.",
    idea: "Customers pick a service, a stylist and a free time. Reminders go out on their own.",
    hue: "#a8506b",
  },
  {
    slug: "gym-membership",
    name: "Gym membership management",
    problem: "Nobody notices an expired membership until the month is over.",
    idea: "Check-ins, renewals and dues on one screen, with a nudge before each plan ends.",
    hue: "#1649A5",
  },
  {
    slug: "restaurant-ordering",
    name: "Restaurant ordering system",
    problem: "Orders are repeated three times between the table and the kitchen.",
    idea: "Guests scan, order and add notes. The kitchen sees one clean ticket.",
    hue: "#b8752a",
  },
  {
    slug: "agri-shop",
    name: "Agricultural shop digital solution",
    problem: "Farmers travel to the shop to ask if a seed or fertiliser is in stock.",
    idea: "Stock, prices and crop-stage suggestions by phone, with a reserve button.",
    hue: "#3f8a35",
  },
  {
    slug: "customer-support",
    name: "Automated customer support",
    problem: "The same five questions fill the inbox every day.",
    idea: "Common questions get an instant answer. Anything unusual goes to a person with the full history.",
    hue: "#008F72",
  },
  {
    slug: "lead-generation",
    name: "Small business lead generation",
    problem: "Enquiries arrive, but it is hard to tell who is ready to buy.",
    idea: "Three short questions score each enquiry and put the warmest at the top of the list.",
    hue: "#D4AF37",
  },
];
