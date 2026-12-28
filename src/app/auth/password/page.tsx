import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/dash/AuthFrame";
import { Field, Form } from "@/components/dash/form";
import { getViewer } from "@/lib/auth";
import { setPassword } from "../actions";

export const metadata: Metadata = { title: "Choose a password" };

export default async function Password() {
  const viewer = await getViewer();
  if (!viewer) redirect("/auth/forgot");
  return (
    <AuthFrame title="Choose a password" intro={`For ${viewer.email}`}>
      <Form action={setPassword} submit="Save password" className="space-y-5">
        <input type="hidden" name="username" autoComplete="username" value={viewer.email} readOnly />
        <Field name="password" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters. A short sentence works well." required />
        <Field name="again" label="Type it again" type="password" autoComplete="new-password" required />
      </Form>
    </AuthFrame>
  );
}
