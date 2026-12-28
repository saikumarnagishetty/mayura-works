import type { Metadata } from "next";
import { AuthFrame } from "@/components/dash/AuthFrame";
import { Form } from "@/components/dash/form";
import { acceptLink } from "../actions";

export const metadata: Metadata = { title: "Open your account" };

export default async function Confirm({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const { token_hash, type } = await searchParams;
  const invite = type === "invite";
  return (
    <AuthFrame title={invite ? "Welcome to MAYURA WORKS" : "Choose a new password"} intro={invite ? "Your login is ready. Next, choose a password for it." : "Continue to set a new password for your account."}>
      <Form action={acceptLink} hidden={{ token_hash, type }} submit="Continue">{null}</Form>
    </AuthFrame>
  );
}
