import Link from "next/link";
import { signIn } from "@/app/auth/actions";
import { hasDatabase } from "@/lib/env";
import { AuthFrame } from "./AuthFrame";
import { Field, Form } from "./form";

export function SignIn({ side, next }: { side: "/admin" | "/client"; next?: string }) {
  const admin = side === "/admin";
  return (
    <AuthFrame
      title={admin ? "Founder login" : "Client portal"}
      intro={admin ? "For the founders and team of MAYURA WORKS." : "See your project, files and invoices."}
      foot={
        <ul className="space-y-1">
          <li><Link className="text-link inline-block py-1.5" href={`/auth/forgot?side=${side.slice(1)}`}>Forgot your password?</Link></li>
          <li>{admin ? <Link className="text-link inline-block py-1.5" href="/client/login">Are you a client? Open the client portal</Link> : <>No login yet? Your invitation comes by email when your project starts. <Link className="text-link inline-block py-1.5" href="/#enquiry">Start a project</Link></>}</li>
        </ul>
      }
    >
      {!hasDatabase && <p role="alert" className="mb-5 rounded-lg border border-gold/50 px-4 py-3">The database is not connected yet, so nobody can sign in. The steps are in docs/SETUP.md.</p>}
      <Form action={signIn} hidden={{ side, next }} submit="Sign in" className="space-y-5">
        <Field name="email" label="Email address" type="email" autoComplete="username" required />
        <Field name="password" label="Password" type="password" autoComplete="current-password" required />
      </Form>
    </AuthFrame>
  );
}
