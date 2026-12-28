import type { Metadata } from "next";
import { Legal } from "@/components/site/Legal";
import { getSite } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy", description: "What MAYURA WORKS collects through this website, why, and how to have it removed.", alternates: { canonical: "/privacy" } };

export default async function Privacy() {
  const { content } = await getSite();
  return (
    <Legal
      content={content} title="Privacy policy" updated="28 December 2026"
      intro="We collect only what we need to answer you and to do the work you hire us for. We do not sell personal data, and this website has no advertising or tracking cookies."
      sections={[
        { title: "What we collect", body: [
          "When you send an enquiry, we store what you type into the form:",
          ["Your name, business name, email address and phone number", "The services, budget range and deadline you choose", "Your project description and any files you attach"],
          "If you talk to our AI agent, we keep a written copy of the conversation and any contact details you give it. We do not keep a sound recording.",
          "To stop spam we also keep a scrambled code made from your internet address for up to two days. It cannot be turned back into the address.",
          "Clients with a portal account also have their login email, project files, messages, invoices and payment records stored.",
        ] },
        { title: "Why we use it", body: [["To reply to your enquiry and prepare a quote", "To deliver, bill and support your project", "To keep the website and portal secure"]] },
        { title: "Who can see it", body: [
          "The founders of MAYURA WORKS and team members working on your project. Clients can see only their own projects, files and invoices.",
          "When you talk to the AI agent, your voice goes straight from your browser to Google, whose Gemini service listens and answers. Google handles it under its own terms. Please do not share passwords, bank details or identity numbers on a call.",
          "Your data is held by the services that run this website: Supabase for the database and files, our hosting provider for the website itself, and our email provider for notifications. We share data with anyone else only when the law requires it.",
        ] },
        { title: "Cookies", body: ["The public website sets no cookies. It remembers, until you close the tab, that you have already seen the opening animation. The client portal and founder dashboard use a sign-in cookie, which is needed for them to work."] },
        { title: "How long we keep it", body: ["Enquiries and call transcripts that do not become projects are deleted within 24 months. Project and invoice records are kept for as long as Indian tax law requires."] },
        { title: "Your rights", body: ["You can ask us for a copy of your data, a correction, or its removal, and you can withdraw consent at any time. Write to us from the email address you used, and we will respond within 30 days. Records we must keep for tax are the only exception."] },
      ]}
    />
  );
}
