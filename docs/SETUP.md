# Setup

Do these once, in order. Everything runs on one Cloudflare account: the website, database, logins and files. The free plan is enough to start; check its current limits before launch.

## 1. Settings file

Copy `.env.example` to `.env.local` and fill it in.

| Name | What it is |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Your online address: `https://mayura-works.YOUR-NAME.workers.dev`, or your own domain |
| `SMTP_USER`, `SMTP_PASS` | Step 2 |
| `ENQUIRY_NOTIFY_TO` | Where new enquiries are emailed |
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com). It runs the AI call agent |
| `RATE_LIMIT_SALT` | Any long random text |

Keep `.env.local` out of GitHub, chats and screenshots. Git already ignores it.

## 2. Enquiry emails

1. Turn on 2-Step Verification for wemayuraworks@gmail.com.
2. In the Google Account, search for **App passwords** and create one called "Website".
3. Put the 16 letters in `SMTP_PASS`.

If an email ever fails, the enquiry is still saved, and the dashboard shows that the email did not go out.

To test without sending anything, set `MAIL_OUTBOX` to a folder. Emails are then saved there as files.

## 3. Put it online

1. Create a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up), then open **Workers & Pages** once so it gives you a `workers.dev` address. Put that address in `NEXT_PUBLIC_SITE_URL`.
2. Install the packages and sign in from this folder:

   ```powershell
   npm install
   ```

   ```powershell
   npx wrangler login
   ```

3. Send it online. Run this again after every change:

   ```powershell
   npm run cloudflare:deploy
   ```

   The first time, it also makes the database (`mayura-works`) and two stores, and writes their ids into `wrangler.jsonc`. The ids are not secret. Keep them: they connect the website to your data.
4. For your own domain, open the Worker in Cloudflare, then **Settings > Domains & Routes**. If the address changes, update `NEXT_PUBLIC_SITE_URL` and deploy again.

## 4. First founder login

```powershell
npm run founder:create -- "Full Name" name@example.com
```

This prints a private link that works once, for a day. Open it to choose a password. Then sign in at `/admin` and invite the other founders from **People**.

The online website and the one on this computer have separate databases. Add `--local` to make a login for this computer.

## 5. Good to know

- **Free plan.** 100,000 requests a day, 10 ms of processing for each one, and 1 GB of files. Public pages are kept ready-made, so they need very little. If signing in, a dashboard page or an invoice PDF shows error 1102, it needed more time than that, and the paid Workers plan removes the limit.
- **Backups.** Cloudflare can restore the database to an earlier minute (**D1 > mayura-works > Time Travel**). To keep your own copy: `npx wrangler d1 export DB --remote --output backup.sql`. It holds client data, so keep it private.
- **Trying the Cloudflare version here first.** `npm run cloudflare:try` opens it at `http://localhost:8787` with its own empty database.
- **Who can see what** is written in `src/lib/db/rules.ts` and proven by `npm test`. `npm run test:d1` proves it again on Cloudflare's own database engine.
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
| Port 3000 is in use | `$env:PORT=3001; npm run local` |
| The peacock is a still picture | Turn off reduced motion and battery saver, and check that the browser uses hardware acceleration |
| The call button is missing | Add `GEMINI_API_KEY` and build again, and check that calls are on in **AI calls** |
| An invitation link has expired | Invite the same address again |
| Start the local database again from nothing | Close the project, then delete the `.local` folder |
