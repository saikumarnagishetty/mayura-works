import Link from "next/link";
import { saveAccount } from "@/app/auth/actions";
import type { Viewer } from "@/lib/auth";
import { Field, Form } from "./form";
import { Page, Panel } from "./ui";

export function Account({ viewer }: { viewer: Viewer }) {
  return (
    <Page title="Your account">
      <Panel className="max-w-xl">
        <p className="mb-5 text-mute">You sign in as {viewer.email}</p>
        <Form action={saveAccount}>
          <Field name="full_name" label="Your name" defaultValue={viewer.full_name} autoComplete="name" />
          <Field name="phone" label="Phone" type="tel" defaultValue={viewer.phone} autoComplete="tel" />
        </Form>
        <p className="mt-6 border-t border-line pt-4"><Link href="/auth/password" className="text-link inline-block py-1.5">Change your password</Link></p>
      </Panel>
    </Page>
  );
}
