import type { Metadata } from "next";
import { Legal } from "@/components/site/Legal";
import { getSite } from "@/lib/site";

export const metadata: Metadata = { title: "Terms", description: "The terms for using the MAYURA WORKS website and client portal.", alternates: { canonical: "/terms" } };

export default async function Terms() {
  const { content } = await getSite();
  return (
    <Legal
      content={content} title="Terms" updated="28 December 2026"
      intro="These terms cover this website and the client portal. Each project also has its own written agreement, and where the two differ, the project agreement applies."
      sections={[
        { title: "Using this website", body: ["You may browse, share links to and contact us through this website. Please do not try to break it, copy it wholesale, or send automated enquiries."] },
        { title: "Concept projects", body: ["Work marked “Concept project” is a demonstration we designed ourselves. It uses sample data and does not represent a client, a result or an endorsement."] },
        { title: "Enquiries and quotes", body: ["Sending an enquiry does not commit you or us to anything. Work starts once both sides have agreed a scope, a price and a timeline in writing."] },
        { title: "Client portal", body: [
          "Portal access is by invitation. Keep your password private and tell us quickly if you think someone else has used your account.",
          "Upload only material you have the right to share. We use it only for your project.",
        ] },
        { title: "Payments", body: ["Amounts, due dates and taxes are shown on each invoice in Indian rupees. The project agreement explains deposits, revisions and cancellations."] },
        { title: "Ownership", body: ["The MAYURA WORKS name, peacock artwork, 3D models and website design belong to us. Ownership of project deliverables passes to the client as set out in the project agreement."] },
        { title: "Responsibility", body: ["We work carefully to keep this website accurate and available, but we cannot promise it will never be interrupted. Nothing here limits rights you have under Indian consumer law."] },
        { title: "Law", body: ["These terms are governed by the laws of India."] },
      ]}
    />
  );
}
