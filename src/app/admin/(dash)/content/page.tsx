import { saveContent, saveFounder } from "@/app/admin/actions";
import { Area, Field, Form } from "@/components/dash/form";
import { LoadError, Page, Panel } from "@/components/dash/ui";
import { siteDefaults, type Founder, type SiteContent } from "@/content/site";
import { requireFounder } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";

export const metadata = { title: "Website content" };
const social = [["social_instagram", "Instagram"], ["social_linkedin", "LinkedIn"], ["social_youtube", "YouTube"], ["social_facebook", "Facebook"], ["social_whatsapp", "WhatsApp"]] as const;

export default async function Content() {
  await requireFounder();
  const db = await userClient();
  const [c, f] = await Promise.all([db.from("site_content").select("key,value"), db.from("founders").select("*").order("position")]);
  const v = { ...siteDefaults, ...Object.fromEntries((c.data ?? []).filter((r) => r.key in siteDefaults && r.value !== null).map((r) => [r.key, r.value])) } as SiteContent;
  const link = (x: Founder, label: string) => x.links.find((l) => l.label === label)?.url ?? "";
  return (
    <Page title="Website content" actions={<a className="dbtn" href="/" target="_blank">Open the website</a>}>
      <LoadError error={c.error ?? f.error} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Words on the home page">
          <Form action={saveContent} submit="Save and update website">
            <Area name="hero_intro" label="Line under the tagline" rows={2} defaultValue={v.hero_intro} />
            <div className="grid gap-4 sm:grid-cols-3">{v.about_lines.map((l, i) => <Field key={i} name={`line_${i + 1}`} label={`About, line ${i + 1}`} defaultValue={l} />)}</div>
            <Area name="about_story" label="About story" rows={5} defaultValue={v.about_story} />
            {v.about_pillars.map((p, i) => (
              <div key={i} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"><Field name={`pillar_title_${i + 1}`} label={`Strength ${i + 1}`} defaultValue={p.title} /><Area name={`pillar_text_${i + 1}`} label="What it means" rows={2} defaultValue={p.text} /></div>
            ))}
            <Area name="enquiry_intro" label="Text beside the enquiry form" rows={2} defaultValue={v.enquiry_intro} />
            <Field name="contact_email" label="Contact email" type="email" defaultValue={v.contact_email} />
            <fieldset className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2"><legend className="sr-only">Social links</legend>{social.map(([k, l]) => <Field key={k} name={k} label={`${l} link`} type="url" placeholder="https://" defaultValue={v[k]} />)}</fieldset>
          </Form>
        </Panel>
        <div className="space-y-6">
          {((f.data ?? []) as Founder[]).map((x) => (
            <Panel key={x.slug} title={x.name}>
              <Form action={saveFounder} hidden={{ slug: x.slug }} submit="Save and update website">
                <div className="grid gap-4 sm:grid-cols-2"><Field name="name" label="Name" defaultValue={x.name} /><Field name="role" label="Role" defaultValue={x.role} /></div>
                <Area name="bio" label="Biography" defaultValue={x.bio} />
                <Field name="photo" label="Photo" type="file" accept="image/jpeg,image/png,image/webp" hint="A real portrait, taller than wide, up to 4 MB. Until there is one, the website shows initials." />
                {x.photo_url?.startsWith("http") && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="clear_photo" value="yes" className="h-5 w-5 accent-gold" />Remove the current photo</label>}
                <div className="grid gap-4 sm:grid-cols-3"><Field name="linkedin" label="LinkedIn" type="url" placeholder="https://" defaultValue={link(x, "LinkedIn")} /><Field name="instagram" label="Instagram" type="url" placeholder="https://" defaultValue={link(x, "Instagram")} /><Field name="website" label="Website" type="url" placeholder="https://" defaultValue={link(x, "Website")} /></div>
              </Form>
            </Panel>
          ))}
        </div>
      </div>
    </Page>
  );
}
