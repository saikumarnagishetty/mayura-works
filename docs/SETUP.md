# Setup

Do these once, in order. All the services have a free plan; check their current limits before launch.

## 1. Supabase (database, logins, files)

1. Create a project at [supabase.com](https://supabase.com). Choose the Mumbai region for visitors in India.
2. Open **SQL Editor**. Paste and run the whole of each file, in this order:
   1. `supabase/migrations/20261228000100_schema.sql`
   2. `supabase/migrations/20261228000200_security.sql`
   3. `supabase/migrations/20261228000300_calls.sql`
3. Open the **Authentication** settings and turn off new user sign-ups. Founders and clients are only ever invited.
4. In the same settings, set the **Site URL** to your website address.
5. Set the minimum password length to 10.

## 2. Settings file

Copy `.env.example` to `.env.local` and fill it in.

| Name | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project settings, API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The same page: the publishable (anon) key |
| `SUPABASE_SERVICE_ROLE_KEY` | The same page: the secret (service role) key |
| `NEXT_PUBLIC_SITE_URL` | Your website address, such as `https://example.com` |
| `SMTP_USER`, `SMTP_PASS` | Step 3 |
| `ENQUIRY_NOTIFY_TO` | Where new enquiries are emailed |
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com). It runs the AI call agent |
| `RATE_LIMIT_SALT` | Any long random text |

The service role key can read everything. Keep it out of GitHub, chats and screenshots. `.env.local` is already ignored by Git.

## 3. Enquiry emails

1. Turn on 2-Step Verification for wemayuraworks@gmail.com.
2. In the Google Account, search for **App passwords** and create one called "Website".
3. Put the 16 letters in `SMTP_PASS`.

If an email ever fails, the enquiry is still saved, and the dashboard shows that the email did not go out.

To test without sending anything, set `MAIL_OUTBOX` to a folder. Emails are then saved there as files.

## 4. First founder login

```powershell
npm install
```

```powershell
npm run founder:create -- "Full Name" name@example.com
```

This prints a private link that works once. Open it to choose a password. Then sign in at `/admin` and invite the other founders from **People**.

## 5. Put it online with Vercel

1. Push the project to GitHub.
2. In [Vercel](https://vercel.com), choose **Add New > Project** and import the repository. The default settings are right.
3. Add every name from your `.env.local` under **Environment Variables**, with `NEXT_PUBLIC_SITE_URL` set to the real address.
4. Deploy, then connect your domain under **Domains**.
5. If the address changes, update `NEXT_PUBLIC_SITE_URL` and the Supabase **Site URL**, then deploy again.

Vercel's free plan is for personal, non-commercial use, so an agency site needs a paid plan. Any host that runs Next.js with Node.js also works: `npm run build`, then `npm start`.

## 6. Before you share the address

- Send yourself a test enquiry. Check that the email arrives and the lead appears in **Pipeline**.
- Call the AI agent once, leave a test number, and check it appears in **AI calls**. Every call uses your Gemini quota. The limits are 6 calls an hour for one visitor and 150 a day in total, set in `src/app/actions/call.ts`.
- Add your photos, bios and links in **Website content**.
- Invite a test client, and check they see only their own project.
- Read the privacy policy and terms, and change what does not fit.

# Using the dashboard

| Page | What you do there |
| --- | --- |
| Enquiries | Read what came from the website |
| AI calls | Read what callers told the AI agent, ring them back, switch the agent off, or teach it more |
| Pipeline | Drag a lead between the nine stages, or use the list on the card |
| Clients | Keep contact details, and invite a client to the portal |
| Projects | Milestones, tasks, files, messages, revisions and internal notes |
| Invoices | Make a draft, send it, record payments, download the PDF |
| Revenue | Adds up only the payments you record |
| Portfolio | Publish work. Tick "concept" for anything that was not for a client |
| Website content | Home page text, social links, founder photos and bios |
| People | Invite founders and team members, or change a role |

**Roles.** Founders see everything. Team members see enquiries, AI calls, leads, clients, projects, tasks and meetings, but not money, website content or people. Clients see only their own projects and invoices.

**Internal files and notes, and draft invoices,** are never shown to clients.

# If something goes wrong

| Problem | Fix |
| --- | --- |
| "The local database is already running" | Close the other window that is running the project |
| Port 3000 is in use | `$env:PORT=3001; npm run local` |
| The peacock is a still picture | Turn off reduced motion and battery saver, and check that the browser uses hardware acceleration |
| The call button is missing | Add `GEMINI_API_KEY` and build again, and check that calls are on in **AI calls** |
| An invitation link has expired | Invite the same address again |
| Start the local database again from nothing | Close the project, then delete the `.local` folder |
