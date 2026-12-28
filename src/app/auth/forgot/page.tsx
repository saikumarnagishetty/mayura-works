import type { Metadata } from "next";
import Link from "next/link";
import { AuthFrame } from "@/components/dash/AuthFrame";
import { Field, Form } from "@/components/dash/form";
import { requestReset } from "../actions";

export const metadata: Metadata = { title: "Reset your password" };

export default async function Forgot({ searchParams }: { searchParams: Promise<{ side?: string }> }) {
  const side = (await searchParams).side === "admin" ? "/admin" : "/client";
  return (
    <AuthFrame title="Reset your password" intro="We will email you a link to choose a new one." foot={<Link className="text-link inline-block py-1.5" href={`${side}/login`}>Back to sign in</Link>}>
      <Form action={requestReset} submit="Email me a link" className="space-y-5">
        <Field name="email" label="Email address" type="email" autoComplete="username" required />
      </Form>
    </AuthFrame>
  );
}
